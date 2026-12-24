import { beforeEach, describe, expect, it, vi } from "vitest";
import { answer, suggestions } from "@/lib/assistant/answer";
import { briefing, draftReply } from "@/lib/assistant/briefing";
import { makeContext } from "@/lib/assistant/context";
import type { Proposal, Reply } from "@/lib/assistant/types";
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
      expect(r.read.length, s).toBeGreaterThan(0);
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
});
