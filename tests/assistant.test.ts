import { fmtTime } from "@/lib/utils/format";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { answer, suggestions } from "@/lib/assistant/answer";
import { understand } from "@/lib/assistant/understand";
import { briefing, draftReply } from "@/lib/assistant/briefing";
import { makeContext } from "@/lib/assistant/context";
import type { Memory, Proposal, Reply } from "@/lib/assistant/types";
import { DEMO_ACCOUNTS } from "@/lib/auth/demo";
import { createDataset } from "@/lib/mock-data";
import { ROLES, type BaseRole } from "@/lib/permissions/roles";
import { useDb } from "@/store/db";
import { buildSession, useSessionStore } from "@/store/session";

vi.mock("neev", () => ({ toast: Object.assign(() => 0, { error: () => 0, success: () => 0 }) }));

const as = (role: BaseRole) => {
  const db = useDb.getState();
  const user = db.users.find((u) => u.roleId === role && DEMO_ACCOUNTS.some((a) => a.email === u.email))!;
  const hospitalId = role === "super_admin" ? "" : "HSP-1";
  useSessionStore.setState({ checked: true, userId: user.id, hospitalId, branchId: "all" });
  return makeContext(buildSession(user, hospitalId, "all", db), db);
};
const proposals = (r: Reply): Proposal[] => (r.blocks ?? []).flatMap((b) => (b.kind === "proposal" ? [b.proposal] : []));
const all = (r: Reply) => JSON.stringify(r);

beforeEach(() => useDb.setState({ ...createDataset(), ready: true }));

describe("the assistant", () => {
  it.each(ROLES)("answers every suggestion it gives a $name", ({ id }) => {
    const c = as(id);
    for (const s of suggestions(c)) {
      const r = answer(s, c);
      expect(r.text, s).not.toMatch(/did not understand|does not include/);
      if (!r.memory?.pending) expect(r.read.length, s).toBeGreaterThan(0);
      for (const n of r.next ?? []) expect(answer(n, as(id), r.memory).text, `${s} > ${n}`).not.toMatch(/did not understand|does not include/);
    }
  });
  it.each(ROLES)("writes a briefing for a $name", ({ id }) => {
    const b = briefing(as(id));
    expect(b.greeting).toMatch(/^(Good|Hello)/);
    expect(JSON.stringify(b)).not.toMatch(/undefined|NaN/);
  });
  it("changes nothing until someone approves, then books and can take it back", async () => {
    const before = useDb.getState().appointments.length;
    const r = answer("Book Ananya Kulkarni with Dr. Sharma tomorrow", as("receptionist"));
    const [p] = proposals(r);
    expect(p.facts).toContainEqual(["Doctor", "Dr. Rajesh Sharma, Interventional cardiology"]);
    expect(useDb.getState().appointments).toHaveLength(before);
    expect(await p.run()).toMatch(/HOS-/);
    expect(useDb.getState().appointments).toHaveLength(before + 1);
    await p.undo!();
    expect(useDb.getState().appointments[0].status).toBe("Cancelled");
  });
  it("collects a booking over several messages", () => {
    const c = as("receptionist");
    const one = answer("Book Ananya Kulkarni", c);
    expect(proposals(one)).toHaveLength(0);
    const two = answer("Dermatology", c, one.memory);
    expect(proposals(two)[0].title).toBe("Book Ananya Kulkarni");
  });
  it("asks which one when a first name fits several people", () => {
    const db = useDb.getState();
    const counts = Map.groupBy(db.patients.filter((p) => p.hospitalId === "HSP-1"), (p) => p.name.split(" ")[0]);
    const [name] = [...counts].find(([, l]) => l.length > 1)!;
    expect(answer(`Tell me about ${name}`, as("receptionist")).text).toMatch(/match/);
  });
  it("keeps to the person's own records", () => {
    const outsider = useDb.getState().patients.find((p) => p.id === "PT-1050")!;
    expect(all(answer(`Tell me about ${outsider.name}`, as("doctor")))).not.toContain(outsider.phone);
    expect(all(answer(`Tell me about ${outsider.id}`, as("doctor")))).not.toContain(outsider.name);
    expect(answer("How much revenue came in?", as("receptionist")).text).toMatch(/does not include/);
    expect(answer("Tell me about Ananya Kulkarni", as("super_admin")).text).not.toMatch(/registered/);
  });
  it("leaves medical information out for people who may not see it", () => {
    const p = useDb.getState().patients.find((x) => x.allergies.length && x.hospitalId === "HSP-1")!;
    expect(answer(`Summarise ${p.id}`, as("receptionist")).text).not.toMatch(/allerg/i);
  });
  it.each(["What dose should I give?", "Can you diagnose this?", "is it serious"])("gives no medical advice: %s", (q) => {
    for (const role of ["doctor", "patient"] as const) expect(answer(q, as(role)).text).toMatch(/can’t/);
  });
  it("sends a patient in danger to emergency care", () => {
    expect(answer("I have chest pain", as("patient")).text).toMatch(/112/);
  });
  it("does not offer an accountant the approval of a refund", () => {
    expect(proposals(answer("Any refunds waiting?", as("accountant")))).toHaveLength(0);
    expect(proposals(answer("Any refunds waiting?", as("owner"))).length).toBeGreaterThan(0);
  });
  it("drafts replies without medical content", () => {
    expect(draftReply({ name: "A B", messages: [{ from: "patient", text: "which medicine for fever" }] }, "X")).toMatch(/doctor needs to answer/);
  });
  it("drafts orders only for what is not on order yet", async () => {
    const [p] = proposals(answer("Draft a purchase order for low stock", as("pharmacist")));
    await p.run();
    expect(useDb.getState().purchaseOrders[0].status).toBe("Draft");
  });

  /** Talks like a chat does: each answer remembers who it was about. */
  const talk = (role: BaseRole, ...said: string[]) => {
    const c = as(role);
    let memory: Memory = {};
    let last!: Reply;
    for (const text of said) {
      last = answer(text, c, memory);
      memory = { ...last.memory, about: last.about ?? last.memory?.patientId ?? memory.about };
    }
    return last;
  };
  it("keeps to one patient through a conversation", () => {
    expect(talk("doctor", "Tell me about Ananya Kulkarni", "Is she allergic to anything?").text).toMatch(/Ananya Kulkarni.*Sulfa/);
    expect(talk("doctor", "Tell me about Ananya Kulkarni", "Show her vitals").view).toEqual({ kind: "patient", id: "PT-1001" });
  });
  it.each(["Book Zorro Khan with Dr. Sharma", "book zorro khan with dr sharma", "Write a note for zorro: all well", "Move Zorro Khan to Monday"])("never puts the last patient in place of a name it does not know: %s", (q) => {
    const r = talk("doctor", "Tell me about Ananya Kulkarni", q);
    expect(proposals(r)).toHaveLength(0);
    expect(r.text).toMatch(/can’t find/);
  });
  it("saves a note in the doctor's own words, after they change it", async () => {
    const [p] = proposals(talk("doctor", "Write a note for Ananya Kulkarni", "Chest clear. Continue the same treatment."));
    expect(p.draft?.text).toBe("Chest clear. Continue the same treatment.");
    await p.run("Chest clear.");
    expect(useDb.getState().notes[0]).toMatchObject({ patientId: "PT-1001", text: "Chest clear." });
  });
  it("collects vitals over several messages and turns Fahrenheit into Celsius", async () => {
    const [p] = proposals(talk("nurse", "Prepare me for the next patient", "Record vitals for her", "120/80 pulse 72", "temp 98.6 oxygen 98"));
    const before = useDb.getState().vitals.length;
    await p.run();
    expect(useDb.getState().vitals[0]).toMatchObject({ systolic: 120, diastolic: 80, pulse: 72, temperature: 37, spo2: 98 });
    await p.undo!();
    expect(useDb.getState().vitals).toHaveLength(before);
  });
  it("shows the record, not an opinion, when asked if a medicine is safe", () => {
    const r = talk("doctor", "Tell me about Ananya Kulkarni", "Can I give her ibuprofen, is it safe?");
    expect(r.text).toMatch(/can’t advise/);
    expect(all(r)).toMatch(/Sulfa/);
  });
  it("moves a visit and puts it back", async () => {
    // Which times are free depends on the day the tests run, so one of the offered times is taken.
    const other = talk("receptionist", "Move Priya Iyer to Monday").next![0];
    const reply = talk("receptionist", "Move Priya Iyer to Monday", other);
    const [p] = proposals(reply);
    expect(reply.text).not.toMatch(/not free/);
    expect(talk("receptionist", "Move Priya Iyer to Monday", "3:07 AM instead").text).toMatch(/time you named is not free/);
    const visit = () => useDb.getState().appointments.find((a) => p.id.startsWith(`move-${a.id}-`))!;
    const was = { ...visit() };
    await p.run();
    expect(`${fmtTime(visit().time)} instead`).toBe(other);
    await p.undo!();
    expect(visit()).toMatchObject({ date: was.date, time: was.time, status: was.status });
  });
  it("keeps medical and money questions to the people who may ask them", () => {
    for (const role of ["receptionist", "owner"] as const) for (const q of ["What is she allergic to?", "What is she taking?", "Which patients have asthma?", "Show her vitals"]) expect(all(talk(role, "Tell me about Ananya Kulkarni", q)), `${role}: ${q}`).not.toMatch(/Sulfa|Asthma|Atorvastatin|mmHg/);
    expect(all(talk("owner", "Write a daily report"))).not.toMatch(/Follow-up due/);
    expect(talk("doctor", "Tell me about Ananya Kulkarni", "Cancel her visit").text).toMatch(/does not include/);
    expect(all(talk("super_admin", "Show me the patients of Aarohan"))).toMatch(/can’t see patients/);
  });
  it("says what it understood before anything is sent, and changes nothing", () => {
    const before = JSON.stringify(useDb.getState().appointments);
    const c = as("receptionist");
    expect(understand("book ananya kulkarni with dr sharma monday 11 am", c, {})).toMatchObject({ kind: "do", title: "Book Ananya Kulkarni" });
    expect(understand("what is overdue", c, {})).toMatchObject({ kind: "no" });
    expect(understand("book zorro khan with dr sharma", c, {})).toMatchObject({ kind: "ask", title: "No such name yet" });
    expect(understand("who is waiting", c, {})).toMatchObject({ kind: "look" });
    expect(understand("hi", c, {})).toBeUndefined();
    expect(JSON.stringify(useDb.getState().appointments)).toBe(before);
  });
});
