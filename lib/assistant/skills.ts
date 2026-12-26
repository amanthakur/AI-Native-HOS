import { invoiceDue, invoicePaid, paymentStatus } from "@/lib/billing";
import { daysToExpiry, stockStatus } from "@/lib/inventory";
import { labelOf, type Permission } from "@/lib/permissions/permissions";
import { dayState, freeSlots, nextFree } from "@/lib/scheduling";
import { api } from "@/lib/api";
import { rescheduleAppointment } from "@/lib/services/appointments";
import { portalMessage, saveNote, saveVitals } from "@/lib/services/clinical";
import { sendReply, takeOver } from "@/lib/services/conversations";
import { receiveOrder, recordPayment } from "@/lib/services/operations";
import { requestSupport, setTenant } from "@/lib/services/people";
import { askForStock, sell } from "@/lib/services/supply";
import { addDays, toISO } from "@/lib/utils/dates";
import { fmtDate, fmtDateTime, fmtTime, fmtWeekday, inr, num, plural } from "@/lib/utils/format";
import { vitalsSchema } from "@/lib/validations";
import type { Appointment, Doctor, Patient, PaymentMethod, Product, Vitals } from "@/types";
import type { AssistantContext } from "./context";
import { draftReply } from "./briefing";
import { report } from "./report";
import { recordsOf } from "@/lib/records";
import { askWho, byTime, dayName, findPerson, first, live, parseDate, patientBrief, patientRow, PRONOUN, readTime, taken, visitRow, whoIs, type Intent } from "./shared";
import type { Block, Memory, Proposal, Reply, Row, Tone } from "./types";

// What the assistant can do in a conversation: questions about one patient, writing things down, moving visits and
// the daily jobs of each role. Every change comes back as a proposal, and runs through the same checked data layer as the buttons.

const propose = (proposal: Proposal): Block => ({ kind: "proposal", proposal });
const refuse = (p: Permission): Reply => ({ text: `Your role does not include that. It needs the permission “${labelOf(p)}”.`, read: [] });
const METHOD = (text: string): PaymentMethod => (/\bupi\b/i.test(text) ? "UPI" : /\bcard\b/i.test(text) ? "Card" : /\bbank|neft|transfer\b/i.test(text) ? "Bank transfer" : "Cash");
const after = (text: string) => text.match(/[:：]\s*([\s\S]+)$/)?.[1]?.trim() ?? "";
const mine = (c: AssistantContext) => [c.session.user.doctorId, c.session.user.staffId];

/** The visit a note or a reading belongs to: checked in today, or due today. */
const todaysVisit = (p: Patient, c: AssistantContext) => c.list("appointments").filter((a) => a.patientId === p.id && a.date === c.today && (a.status === "Checked in" || a.status === "Confirmed")).sort((a, b) => Number(b.status === "Checked in") - Number(a.status === "Checked in"))[0];

const SPOKEN: [RegExp, keyof typeof vitalsSchema.shape][] = [
  [/\b(?:pulse|heart rate|hr)\D{0,6}(\d{2,3})/i, "pulse"], [/\b(?:temp(?:erature)?)\D{0,6}(\d{2,3}(?:\.\d)?)/i, "temperature"], [/\b(?:spo2|sp02|oxygen|sats?)\D{0,6}(\d{2,3})/i, "spo2"], [/\b(?:weight|wt)\D{0,6}(\d{1,3})/i, "weight"],
];
function readVitals(text: string) {
  const out: Partial<Record<keyof typeof vitalsSchema.shape, number>> = {};
  const bp = text.match(/\b(\d{2,3})\s*(?:\/|over)\s*(\d{2,3})\b/i);
  if (bp) [out.systolic, out.diastolic] = [Number(bp[1]), Number(bp[2])];
  for (const [r, key] of SPOKEN) { const m = text.match(r); if (m) out[key] = Number(m[1]); }
  // Typed in Fahrenheit by habit. The record keeps Celsius, and the card shows both before anything is saved.
  const fahrenheit = out.temperature && out.temperature > 60 ? out.temperature : undefined;
  if (fahrenheit) out.temperature = Math.round((fahrenheit - 32) * (50 / 9)) / 10;
  return { out, fahrenheit };
}
const reading = (v: Vitals) => `${v.systolic}/${v.diastolic} mmHg, pulse ${v.pulse}, ${v.temperature.toFixed(1)} °C, oxygen ${v.spo2}%`;

function vitalsBlock(list: Vitals[]): Block {
  const [now, last] = list;
  const was = (x: string | undefined) => (x ? `${x} before` : undefined);
  return { kind: "figures", items: [
    { label: "Blood pressure", value: `${now.systolic}/${now.diastolic}`, note: was(last && `${last.systolic}/${last.diastolic}`) }, { label: "Pulse", value: String(now.pulse), note: was(last && String(last.pulse)) },
    { label: "Temperature", value: `${now.temperature.toFixed(1)} °C`, note: was(last && `${last.temperature.toFixed(1)} °C`) }, { label: "Oxygen", value: `${now.spo2}%`, note: was(last && `${last.spo2}%`) },
  ] };
}

/** What to offer next about a patient, for this role. */
function aboutNext(p: Patient, c: AssistantContext, skip = ""): string[] {
  const n = first(p.name);
  return [
    c.can("patients.write_notes") && `Write a note for ${n}`, c.can("patients.record_vitals") && !c.can("patients.write_notes") && `Record vitals for ${n}`, c.can("patients.view_medical_history") && `What is ${n} taking?`,
    c.can("patients.view_medical_history") && c.list("vitals").some((v) => v.patientId === p.id) && `Show ${n}’s vitals`, c.can("appointments.create") && `Book ${n}`, c.can("patients.view") && !c.can("patients.view_medical_history") && `When was ${n}’s last visit?`,
  ].filter((x): x is string => !!x && !x.includes(skip || "\0")).slice(0, 3);
}
const seen = (p: Patient, reply: Omit<Reply, "about" | "view">): Reply => ({ ...reply, about: p.id, view: { kind: "patient", id: p.id } });

/** One answer for each thing people ask about a patient. */
type Topic = { test: RegExp; needs?: Permission; read: string; say: (p: Patient, c: AssistantContext) => { text: string; blocks?: Block[] } };
const TOPICS: Topic[] = [
  { test: /\ballerg\w*/i, needs: "patients.view_medical_history", read: "Read the allergies on record", say: (p) => ({ text: p.allergies.length ? `**${p.name}** has recorded allergies: **${p.allergies.join(", ")}**.` : `No allergies are recorded for **${p.name}**. That can also mean nobody has asked yet.` }) },
  { test: /\b(x-?rays?|scans?|films?|ecg|lab|blood (tests?|reports?|counts?)|documents?|(old|past|previous|earlier|his|her|their|patient['’]?s?) (reports?|records?|files?))\b/i, needs: "patients.view_medical_history", read: "Read the files on record", say: (p, c) => {
    const files = recordsOf({ patient: p, doctors: c.list("doctors") });
    const to = { screen: "patient-profile" as const, params: { id: p.id, tab: "records" } };
    return files.length ? { text: `**${p.name}** has ${plural(files.length, "file")} on record. I list them, I do not read or explain them.`, blocks: [{ kind: "rows", rows: files.slice(0, 5).map((f) => ({ id: f.id, title: f.title, detail: f.detail, value: fmtDate(f.date), to })), more: { label: "Open all records", to } }] } : { text: `No reports or X-rays are on file for **${p.name}**.` };
  } },
  { test: /\b(medicines?|medications?|taking|tablets|drugs|prescriptions?|prescribed|currently on)\b/i, needs: "patients.view_medical_history", read: "Read the medicines on record", say: (p) => ({
    text: p.medications.length ? `**${p.name}** has ${plural(p.medications.length, "medicine")} on record.${p.allergies.length ? ` Recorded allergies: **${p.allergies.join(", ")}**.` : ""}` : `No current medicines are recorded for **${p.name}**.`,
    blocks: p.medications.length ? [{ kind: "rows", rows: p.medications.map((m) => ({ id: m.id, title: m.name, detail: m.dose, value: `Since ${fmtDate(m.since)}` })) }] : undefined }) },
  { test: /\b(vitals?|bp|blood pressure|pulse|temperature|oxygen|spo2|readings?)\b/i, needs: "patients.view_medical_history", read: "Read the recorded vitals", say: (p, c) => {
    const list = c.list("vitals").filter((v) => v.patientId === p.id).sort((a, b) => b.at.localeCompare(a.at));
    return list.length ? { text: `**${p.name}**, as measured ${fmtDateTime(list[0].at)} by ${list[0].by}. I show readings, not what they mean.`, blocks: [vitalsBlock(list)] } : { text: `No vitals are recorded for **${p.name}** yet.` };
  } },
  { test: /\b(notes?|wrote|written|last consultation|last time)\b/i, needs: "patients.view_medical_history", read: "Read the consultation notes", say: (p, c) => {
    const list = c.list("notes").filter((n) => n.patientId === p.id).sort((a, b) => b.at.localeCompare(a.at));
    return { text: list.length ? `${plural(list.length, "note")} for **${p.name}**, newest first.` : `Nobody has written a note for **${p.name}** yet.`, blocks: list.length ? [{ kind: "rows", rows: list.slice(0, 5).map((n) => ({ id: n.id, title: n.text, detail: `${c.find("doctors", n.doctorId)?.name ?? "A doctor"}, ${fmtDate(toISO(new Date(n.at)))}${n.medicines.length ? `. Medicines: ${n.medicines.map((m) => m.name).join(", ")}` : ""}` })) }] : undefined };
  } },
  { test: /\b(conditions?|medical history|diagnosed|on record|illness\w*)\b/i, needs: "patients.view_medical_history", read: "Read the medical history", say: (p) => ({ text: p.conditions.length ? `On record for **${p.name}**: **${p.conditions.join(", ")}**.` : `No conditions are recorded for **${p.name}**.` }) },
  { test: /\b(blood group|blood type)\b/i, needs: "patients.view_medical_history", read: "Read the patient’s details", say: (p) => ({ text: `The blood group on record for **${p.name}** is **${p.bloodGroup}**. Confirm it with a test before anyone relies on it.` }) },
  { test: /\b(owes?|bills?|due|unpaid|paid|balance|invoices?)\b/i, needs: "billing.view", read: "Read the patient’s invoices", say: (p, c) => {
    const list = c.list("invoices").filter((i) => i.patientId === p.id);
    const due = list.reduce((n, i) => n + invoiceDue(i), 0);
    return { text: due ? `**${p.name}** has **${inr(due)}** to pay.` : list.length ? `**${p.name}** has paid everything.` : `**${p.name}** has no invoices.`, blocks: list.length ? [{ kind: "rows", rows: list.map((i) => ({ id: i.id, title: i.items[0]?.description ?? i.id, detail: `${i.id}, due ${fmtDate(i.dueDate)}`, value: inr(invoiceDue(i)), tone: paymentStatus(i) === "Overdue" ? "bad" : "neutral" })) }] : undefined };
  } },
  { test: /\b(emergency contact|family|relative|next of kin)\b/i, read: "Read the contact details", say: (p) => ({ text: p.emergencyContact.name ? `Emergency contact for **${p.name}**: **${p.emergencyContact.name}** (${p.emergencyContact.relation.toLowerCase()}), ${p.emergencyContact.phone}.` : `No emergency contact is recorded for **${p.name}**.` }) },
  { test: /\b(phone|mobile|contact|number|email|address|reach)\b/i, read: "Read the contact details", say: (p) => ({ text: `**${p.name}**: ${p.phone}${p.email ? `, ${p.email}` : ""}.${p.address ? ` ${p.address}, ${p.city}.` : ""}` }) },
  { test: /\b(visits?|appointments?|seen|come|came|coming|booked|next|last)\b/i, read: "Read the patient’s visits", say: (p, c) => {
    const list = c.list("appointments").filter((a) => a.patientId === p.id && live(a)).sort(byTime);
    const next = list.find((a) => a.date >= c.today && a.status !== "Completed");
    const last = list.filter((a) => a.status === "Completed").at(-1);
    return { text: `${next ? `**${p.name}** comes next **${dayName(c, next.date)} at ${fmtTime(next.time)}**.` : `**${p.name}** has no visit booked.`} ${last ? `Last seen ${fmtDate(last.date)}.` : "No finished visit is on the list."}`, blocks: list.length ? [{ kind: "rows", rows: [...list].reverse().slice(0, 5).map((a) => ({ ...visitRow(c)(a), title: `${fmtWeekday(a.date)}, ${fmtTime(a.time)}`, detail: `${c.find("doctors", a.doctorId)?.name}. ${a.reason}` })) }] : undefined };
  } },
];

const nextPatient = (c: AssistantContext) => {
  const list = c.list("appointments").filter((a) => a.date >= c.today && (a.status === "Checked in" || a.status === "Confirmed")).sort((a, b) => Number(b.status === "Checked in") - Number(a.status === "Checked in") || byTime(a, b));
  return list[0];
};

/** Before a visit: who, why, what to be careful about, what happened last time. */
function prepare(p: Patient, c: AssistantContext, visit?: Appointment): Reply {
  const clinical = c.can("patients.view_medical_history");
  const note = clinical ? c.list("notes").filter((n) => n.patientId === p.id).sort((a, b) => b.at.localeCompare(a.at))[0] : undefined;
  const vitals = clinical ? c.list("vitals").filter((v) => v.patientId === p.id).sort((a, b) => b.at.localeCompare(a.at)) : [];
  const follow = c.can("tasks.view") ? c.list("followUps").filter((f) => f.patientId === p.id && f.status === "Pending")[0] : undefined;
  const when = visit && (visit.status === "Checked in" ? "is waiting outside" : `comes ${dayName(c, visit.date)} at ${fmtTime(visit.time)}`);
  const tiles: { label: string; value: string; tone?: Tone; wide?: boolean }[] = [];
  if (visit) tiles.push({ label: "Why", value: visit.reason });
  if (clinical) {
    tiles.push({ label: "Allergies", value: p.allergies.join(", ") || "None recorded", tone: p.allergies.length ? "bad" : undefined }, { label: "On record", value: p.conditions.join(", ") || "No conditions" }, { label: "Medicines", value: p.medications.map((m) => `${m.name}, ${m.dose.toLowerCase()}`).join("; ") || "None recorded" });
    if (vitals.length) tiles.push({ label: `Vitals, ${fmtDate(toISO(new Date(vitals[0].at)))}`, value: reading(vitals[0]), wide: true });
    if (note) tiles.push({ label: `Last note, ${fmtDate(toISO(new Date(note.at)))}`, value: note.text, wide: true });
  }
  if (follow) tiles.push({ label: `Follow-up due ${fmtDate(follow.dueOn)}`, value: follow.reason, wide: true });
  return seen(p, { text: `**${p.name}** ${when ?? "has no visit booked"}.${visit && visit.date !== c.today ? " Nobody else is due today." : ""}${clinical ? "" : ` ${p.age}, ${p.gender.toLowerCase()}.`}`, read: ["Read the visit", ...(clinical ? ["Read allergies, medicines and notes", "Read the latest vitals"] : [])], blocks: tiles.length ? [{ kind: "tiles", items: tiles }] : undefined, next: aboutNext(p, c, "taking") });
}

const noteProposal = (p: Patient, words: string, doctorId: string, c: AssistantContext): Reply => {
  const visit = todaysVisit(p, c);
  const open = visit?.status === "Checked in" ? visit : undefined;
  return seen(p, { text: "Here is the note, in your words. Change anything, then save it.", read: ["Matched the patient", open ? "Found today’s visit" : "Looked for an open visit today"], then: [`Follow up with ${first(p.name)} in 2 weeks`], blocks: [propose({
    id: `note-${p.id}-${c.now.getTime()}`, title: `Save a note for ${p.name}`, facts: [["Patient", `${p.name}, ${p.id}`], ["Visit", open ? `${fmtTime(open.time)} today. Saving completes it` : "Not linked to a visit"]], draft: { label: "Consultation note", text: words }, approveLabel: "Save note",
    run: async (draft) => { const text = (draft ?? words).trim(); if (!text) throw new Error("The note is empty."); await saveNote({ patientId: p.id, text, medicines: [] }, doctorId, open); return `Saved to ${first(p.name)}’s record.${open ? " Today’s visit is completed." : ""}`; },
  })] });
};

function vitalsProposal(p: Patient, said: string, c: AssistantContext): Reply {
  const { out, fahrenheit } = readVitals(said);
  const missing = ([["systolic", "blood pressure"], ["pulse", "pulse"], ["temperature", "temperature"], ["spo2", "oxygen level"]] as const).filter(([k]) => out[k] === undefined).map(([, w]) => w);
  if (missing.length) return { text: `I still need the **${missing.join(", ")}** for ${p.name}.${Object.keys(out).length ? "" : " For example: 120/80, pulse 72, temp 36.8, oxygen 98."}`, read: [], about: p.id, view: { kind: "patient", id: p.id }, memory: { pending: { skill: "vitals", text: said } } };
  const checked = vitalsSchema.safeParse(out);
  if (!checked.success) return { text: `That reading does not look right. ${checked.error.issues[0].message} Send all the readings again.`, read: [], about: p.id, memory: { pending: { skill: "vitals", text: "" } } };
  const v = checked.data;
  const saved = { id: "" };
  return seen(p, { text: "Check the readings, then save them.", read: ["Read the numbers in your message"], blocks: [propose({
    id: `vitals-${p.id}-${c.now.getTime()}`, title: `Record vitals for ${p.name}`, facts: [["Blood pressure", `${v.systolic}/${v.diastolic} mmHg`], ["Pulse", `${v.pulse} a minute`], ["Temperature", `${v.temperature.toFixed(1)} °C${fahrenheit ? ` (${fahrenheit} °F)` : ""}`], ["Oxygen", `${v.spo2}%`], ...(v.weight ? [["Weight", `${v.weight} kg`] as [string, string]] : [])], approveLabel: "Save vitals",
    run: async () => { saved.id = (await saveVitals({ ...v, patientId: p.id, appointmentId: todaysVisit(p, c)?.id })).id; return `Saved to ${first(p.name)}’s record.`; },
    undo: async () => api.vitals.remove(saved.id),
  })] });
}

const findProduct = (text: string, c: AssistantContext) => {
  const words = text.toLowerCase().match(/\p{L}[\p{L}\d]{3,}/gu) ?? [];
  const score = (p: Product) => p.name.toLowerCase().split(/[\s,]+/).filter((w) => w.length > 3 && words.some((x) => x === w || x === `${w}s` || `${x}s` === w)).length;
  return c.list("products").map((p) => ({ p, n: score(p) })).filter((x) => x.n).sort((a, b) => b.n - a.n || b.p.quantity - a.p.quantity).map((x) => x.p);
};
/** How many, without the 650 of "650 mg". */
const quantity = (text: string) => Number(text.replace(/\b\d+\s*(mg|ml|mcg|g|cm|iu)\b/gi, "").match(/\b(\d{1,5})\b(?!-)/)?.[1]) || 1;

const findChat = (text: string, c: AssistantContext) => {
  const open = c.list("conversations").filter((x) => x.status !== "Resolved");
  return findPerson(text, open)[0] ?? open.filter((x) => x.status === "Human handoff").sort((a, b) => Number(/chest|emergency/i.test(b.handoffReason ?? "")) - Number(/chest|emergency/i.test(a.handoffReason ?? "")))[0];
};

/** Everything a message can be about that needs more than one list. Tried before the shorter rules in answer.ts. */
export const SKILLS: Intent[] = [
  {
    id: "note", needs: ["patients.write_notes"], test: /\b(write|add|take|save|dictate|make)\b[^:]*\bnotes?\b|^notes?\b.*:/i,
    run: (text, c, memory) => {
      const who = whoIs(text.split(/[:：]/)[0], c, memory);
      if (!who.patient) return askWho(who, "Who is the note for? Say the patient’s name or ID.", (p) => `Write a note for ${p.id}`);
      const doctorId = c.session.user.doctorId;
      if (!doctorId) return { text: "Notes are saved under a doctor. This account has no doctor profile.", read: [] };
      const words = after(text);
      if (!words) return { text: `What should the note for **${who.patient.name}** say? Write it as you would say it.`, read: [], about: who.patient.id, view: { kind: "patient", id: who.patient.id }, memory: { pending: { skill: "note", text: "" } } };
      return noteProposal(who.patient, words, doctorId, c);
    },
  },
  {
    id: "record-vitals", needs: ["patients.record_vitals"], test: /\b(record|enter|add|save|take)\b.*\b(vitals?|bp|blood pressure|readings?)\b|\b\d{2,3}\s*\/\s*\d{2,3}\b.*\b(pulse|temp|spo2|oxygen|hr)\b|\bbp\s*(is|of|was)?\s*\d/i,
    run: (text, c, memory) => {
      const who = whoIs(text, c, memory);
      if (!who.patient) return askWho(who, "Whose vitals are these? Say the patient’s name or ID.", (p) => `Record vitals for ${p.id}`);
      return vitalsProposal(who.patient, text.replace(who.patient.id, ""), c);
    },
  },
  {
    id: "follow-up", needs: ["patients.write_notes", "tasks.manage"], test: /\bfollow[- ]?up\b.*\b(in|on|next|tomorrow|with|for)\b|\bsee (her|him|them|\p{Lu}\p{L}+) again\b/iu,
    run: (text, c, memory) => {
      const who = whoIs(text, c, memory);
      const date = parseDate(text, c.today);
      if (!who.patient && !who.many && !date) return undefined;
      if (!who.patient) return askWho(who, "Which patient should come back?", (p) => `Follow up with ${p.id}${date ? ` on ${fmtWeekday(date).split(", ")[1]}` : ""}`);
      const p = who.patient;
      if (!date) return seen(p, { text: `When should **${p.name}** come back?`, read: [], next: ["in 1 week", "in 2 weeks", "in a month"].map((w) => `Follow up with ${first(p.name)} ${w}`) });
      const doctorId = c.session.user.doctorId ?? c.list("appointments").filter((a) => a.patientId === p.id).sort(byTime).at(-1)?.doctorId;
      if (!doctorId) return { text: `No doctor has seen **${p.name}** yet, so there is nobody to follow up with.`, read: ["Read the patient’s visits"], about: p.id };
      const reason = after(text) || text.match(/\b(?:to|about)\s+(\p{Ll}[^.]{3,60})$/u)?.[1] || "Follow-up visit";
      const saved = { id: "" };
      return seen(p, { text: "I can add this to the follow-up list. It does not book a slot.", read: ["Read the patient’s visits"], then: [`Book ${p.id}`], blocks: [propose({
        id: `follow-${p.id}-${date}`, title: `Follow up with ${p.name}`, when: { date }, facts: [["Due", fmtWeekday(date)], ["With", c.find("doctors", doctorId)?.name ?? ""], ["Reason", reason]], approveLabel: "Add follow-up",
        run: async () => { saved.id = (await api.followUps.create({ patientId: p.id, doctorId, dueOn: date, reason: reason[0].toUpperCase() + reason.slice(1), status: "Pending" })).id; return `Added. It shows in your follow-ups on ${fmtWeekday(date)}.`; },
        undo: async () => api.followUps.remove(saved.id),
      })] });
    },
  },
  {
    id: "task-done", needs: ["tasks.manage"], test: /\b(mark|finish|finished|complete|completed|tick off|done with)\b.*\b(done|task|finished|complete)?\b/i,
    run: (text, c) => {
      if (/\b(visits?|orders?|appointments?)\b/i.test(text)) return undefined;
      const open = c.list("clinicalTasks").filter((t) => !t.done && mine(c).includes(t.assigneeId));
      const words = new Set(text.toLowerCase().match(/\p{L}{4,}/gu));
      const best = open.map((t) => ({ t, n: t.title.toLowerCase().split(/\W+/).filter((w) => w.length > 3 && words.has(w)).length })).sort((a, b) => b.n - a.n)[0];
      if (!best?.n) return { text: open.length ? "Which task is finished?" : "You have no open tasks.", read: ["Read your clinical tasks"], next: open.slice(0, 4).map((t) => `Mark “${t.title}” done`) };
      const { t } = best;
      return { text: "Shall I tick this off?", read: ["Read your clinical tasks"], blocks: [propose({ id: `done-${t.id}`, title: t.title, facts: [["Patient", c.find("patients", t.patientId)?.name ?? ""], ["Due", fmtDateTime(t.dueAt)]], approveLabel: "Mark as done", run: async () => { await api.clinicalTasks.update(t.id, { done: true }); return "Done and off your list."; }, undo: () => api.clinicalTasks.update(t.id, { done: false }) })], then: ["What are my tasks?"] };
    },
  },
  {
    id: "task-add", needs: ["tasks.manage"], test: /^\s*(remind me|add a? ?(task|reminder)|new task|create a task)\b/i,
    run: (text, c, memory) => {
      const who = whoIs(text, c, memory);
      if (!who.patient) return askWho(who, "Which patient is the task about? Say the name in the same message, like “Remind me to call Ananya Kulkarni tomorrow”.", (p) => `${text} ${p.id}`);
      const p = who.patient;
      const title = (after(text) || text.replace(/^\s*(remind me( to)?|add a? ?(task|reminder)( to)?|new task|create a task( to)?)\s*/i, "")).replace(/\b(today|tomorrow|on \w+day|at \d.*|next week|in .* (days?|weeks?))\b.*$/i, "").replace(p.id, p.name).replace(/\b(her|him|them)\b/i, p.name).trim();
      const assigneeId = c.session.user.doctorId ?? c.session.user.staffId;
      if (!assigneeId || title.length < 4) return { text: "What should I remind you to do?", read: [], about: p.id };
      const date = parseDate(text, c.today) ?? c.today;
      const saved = { id: "" };
      return seen(p, { text: "I can put this on your list.", read: ["Matched the patient"], then: ["What are my tasks?"], blocks: [propose({ id: `task-${c.now.getTime()}`, title: title[0].toUpperCase() + title.slice(1), facts: [["Patient", p.name], ["Due", `${fmtWeekday(date)}, by 6:00 PM`], ["For", "You"]], approveLabel: "Add task", run: async () => { saved.id = (await api.clinicalTasks.create({ title: title[0].toUpperCase() + title.slice(1), patientId: p.id, assigneeId, dueAt: new Date(`${date}T18:00`).toISOString(), priority: /urgent/i.test(text) ? "Urgent" : "Normal", done: false, createdBy: c.session.user.name })).id; return "Added to your tasks."; }, undo: async () => api.clinicalTasks.remove(saved.id) })] });
    },
  },
  {
    id: "move", needs: ["appointments.reschedule", "portal.book"], test: /\b(move|reschedule|postpone|shift (?!handover|report|summary|change)|push back|bring forward|change the time)\b/i,
    run: (text, c, memory) => {
      if (/\bshifts\b|night shift|morning shift/i.test(text)) return undefined;
      const open = c.list("appointments").filter((a) => a.date >= c.today && (a.status === "Confirmed" || a.status === "Pending")).sort(byTime);
      const self = c.session.base === "patient";
      const ref = open.find((a) => text.toUpperCase().includes(a.id));
      const who = self ? { patient: c.list("patients")[0] } : whoIs(text, c, memory);
      if (!ref && !who.patient) return askWho(who, "Whose visit should I move? Say the patient’s name or the booking reference.", (p) => `Move ${p.id}`);
      const hits = ref ? [ref] : open.filter((a) => a.patientId === who.patient!.id);
      if (!hits.length) return { text: `${self ? "You have" : `**${who.patient!.name}** has`} no upcoming visit to move.`, read: ["Read upcoming visits"], about: who.patient?.id, next: self ? ["Book a general check-up"] : c.can("appointments.create") ? [`Book ${who.patient!.id}`] : undefined };
      if (hits.length > 1) return { text: "Which visit should I move?", read: ["Read upcoming visits"], blocks: [{ kind: "rows", rows: hits.map((a) => ({ ...visitRow(c)(a), value: a.id })) }], next: hits.slice(0, 3).map((a) => `Move ${a.id}`) };
      const a = hits[0];
      const doctor = (c.session.base === "doctor" ? undefined : findPerson(text.match(/\b(?:to|with)\s+(dr\.?.+)/i)?.[1] ?? "", c.list("doctors"))[0]) ?? c.find("doctors", a.doctorId);
      if (!doctor) return { text: "I can’t see that doctor’s hours.", read: [] };
      const said = parseDate(text.replace(a.id, ""), c.today);
      const busy = c.busy().filter((b) => b.id !== a.id);
      const free = freeSlots(doctor, said ?? a.date, busy).map((s) => s.time).filter((t) => said || t !== a.time);
      const asked = readTime(text.replace(a.id, ""), free);
      if (said === a.date && !asked) return { text: `${self ? "Your visit" : `**${a.patientName}’s** visit`} is already ${dayName(c, a.date)}, at ${fmtTime(a.time)}. ${free.length ? "Another time that day?" : "No other time is free that day."}`, read: ["Found the visit"], about: self ? undefined : a.patientId, memory: { pending: { skill: "move", text: `${a.id} to ${fmtWeekday(a.date).split(", ")[1]}` } }, next: free.slice(0, 4).map((t) => `${fmtTime(t)} instead`) };
      const slot = asked ? { date: said ?? a.date, time: asked } : said && free.includes(a.time) ? { date: said, time: a.time } : said && free.length ? { date: said, time: free[0] } : nextFree(doctor, said ?? addDays(a.date, 1), busy);
      if (!slot) return { text: `${doctor.name} has no free slot in the two weeks after that.`, read: ["Checked free slots"], next: ["Who is free tomorrow?"] };
      const [was, more] = [{ doctorId: a.doctorId, date: a.date, time: a.time, status: a.status }, freeSlots(doctor, slot.date, busy).map((s) => s.time).filter((t) => t !== slot.time).slice(0, 3)];
      return { text: said && slot.date !== said ? `${doctor.name} is not free ${dayName(c, said)}. The next slot is below.` : `${taken(text.replace(a.id, ""), free)}This slot is free. Nobody is told automatically.`, read: ["Found the visit", `Checked ${doctor.name}’s free slots`], about: self ? undefined : a.patientId, view: self ? undefined : { kind: "day", date: slot.date, doctorId: doctor.id }, blocks: [propose({
        id: `move-${a.id}-${slot.date}-${slot.time}`, title: self ? "Move your visit" : `Move ${a.patientName}’s visit`, when: { date: slot.date, time: slot.time, from: { date: a.date, time: a.time } }, facts: [["From", `${fmtWeekday(a.date)}, ${fmtTime(a.time)}`], ["To", `${fmtWeekday(slot.date)}, ${fmtTime(slot.time)}`], ["Doctor", doctor.name]], approveLabel: "Move visit",
        run: async () => { await rescheduleAppointment(a.id, doctor.id, slot.date, slot.time); return `Moved to **${fmtWeekday(slot.date)} at ${fmtTime(slot.time)}**. The reference stays ${a.id}.`; },
        undo: async () => { await rescheduleAppointment(a.id, was.doctorId, was.date, was.time); await api.appointments.update(a.id, { date: was.date, status: was.status }); },
      })], memory: { pending: { skill: "move", text: `${a.id} to ${fmtWeekday(slot.date).split(", ")[1]}` } }, next: more.map((t) => `${fmtTime(t)} instead`) };
    },
  },
  {
    id: "leave", needs: ["doctors.manage_schedule"], test: /\b(i(’|')?m|i am|i(’|')?ll be|i will be|i need|i want|put me|mark me|block my)\b.*\b(leave|off|away|holiday|day)\b|\btake (a )?(leave|day off)\b/i,
    run: (text, c) => {
      const me = c.find("doctors", c.session.user.doctorId);
      if (!me) return undefined;
      const [a, b] = text.split(/\b(?:to|till|until)\b/i);
      const from = parseDate(a, c.today);
      if (!from) return { text: "Which day will you be away?", read: [], next: ["Put me on leave tomorrow", "Put me on leave on Monday"] };
      const to = b ? (parseDate(b, c.today) ?? from) : from;
      if (to < from) return { text: "The last day is before the first day. Say it once more, like “leave from 28 Dec to 30 Dec”.", read: [] };
      const hit = c.list("appointments").filter((x) => x.date >= from && x.date <= to && live(x) && x.status !== "Completed").sort(byTime);
      const leave = { id: `LV-${c.now.getTime()}`, from, to, reason: "Personal" };
      const rest = () => c.find("doctors", me.id)?.leaves ?? [];
      return { text: hit.length ? `**${plural(hit.length, "visit is", "visits are")}** booked in that time. ${hit.length === 1 ? "It stays" : "They stay"} booked until someone moves ${hit.length === 1 ? "it" : "them"}.` : "Nothing is booked in that time.", read: ["Read your bookings"], view: { kind: "day", date: from, doctorId: me.id }, blocks: [...(hit.length ? [{ kind: "rows" as const, rows: hit.slice(0, 6).map(visitRow(c)) }] : []), propose({
        id: leave.id, title: "Put you on leave", description: "New bookings stop for these days.", when: { date: from }, facts: [["From", fmtWeekday(from)], ["To", fmtWeekday(to)], ["Visits to move", String(hit.length)]], approveLabel: "Save leave",
        run: async () => { await api.doctors.update(me.id, { leaves: [...rest(), leave] }); return `You are on leave ${from === to ? dayName(c, from) : `from ${fmtWeekday(from)} to ${fmtWeekday(to)}`}.`; },
        undo: () => api.doctors.update(me.id, { leaves: rest().filter((l) => l.id !== leave.id) }),
      })], then: hit.slice(0, 2).map((x) => `Move ${x.id}`) };
    },
  },
  {
    id: "cohort", needs: ["patients.view"], test: /\b(which|who|list|all|any|how many|show|find)\b.*\bpatients?\b.*\b(with|allergic|on|taking|have|has)\b|\bwho (is|are) (allergic|taking|on)\b/i,
    run: (text, c) => {
      if (/\b(visits?|appointments?|vitals|follow|tasks?|due|pending|waiting|bills?)\b/i.test(text)) return undefined;
      const all = c.list("patients");
      const words = new Set((text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => !["which", "patients", "patient", "with", "have", "taking", "allergic", "allergy", "allergies", "list", "show", "find", "many", "them", "their", "there", "medicine", "medicines", "anyone", "does", "that", "those", "record", "currently"].includes(w)));
      const why = (p: Patient) => [...p.allergies.map((x) => ["Allergy", x]), ...p.conditions.map((x) => ["On record", x]), ...p.medications.map((m) => ["Takes", m.name])].filter(([kind, x]) => (words.size ? x.toLowerCase().split(/\W+/).some((w) => words.has(w)) : /allerg/i.test(text) && kind === "Allergy")).filter(([kind]) => !/allerg/i.test(text) || kind === "Allergy");
      if (!words.size && !/allerg/i.test(text)) return undefined;
      if (!c.can("patients.view_medical_history")) return refuse("patients.view_medical_history");
      const hits = all.map((p) => ({ p, w: why(p) })).filter((x) => x.w.length);
      return { text: hits.length ? `**${plural(hits.length, "patient")}** of the ${num(all.length)} you may see.` : `None of the ${num(all.length)} patients you may see has that on record.`, read: [`Read ${plural(all.length, "patient record")}`], blocks: hits.length ? [{ kind: "rows", rows: hits.slice(0, 8).map(({ p, w }) => ({ ...patientRow(p), value: w.map((x) => x[1]).join(", ") })) }] : undefined, next: hits.length ? [`Tell me about ${hits[0].p.name}`] : undefined };
    },
  },
  {
    id: "prepare", needs: ["patients.view"], test: /\b(prepare|brief me|get me ready|next patient|who is next|who(’|')s next)\b/i,
    run: (text, c, memory) => {
      if (/\b(report|summary|handover|order)\b/i.test(text)) return undefined;
      const named = whoIs(text, c, memory.picked ? memory : {});
      if (named.many || named.unknown) return askWho(named, "", (p) => `Prepare me for ${p.id}`);
      const visit = named.patient ? todaysVisit(named.patient, c) : nextPatient(c);
      const p = named.patient ?? c.find("patients", visit?.patientId) ?? (/\b(her|him|them)\b/i.test(text) ? c.find("patients", memory.about) : undefined);
      return p ? prepare(p, c, visit) : { text: "Nobody else is confirmed for today.", read: ["Read today’s visits"], next: ["Am I free tomorrow?", "Any follow-ups due?"].slice(c.session.base === "doctor" ? 0 : 1) };
    },
  },
  {
    id: "reply", needs: ["conversations.reply"], test: /\b(reply|respond|write back|draft (a )?(message|reply))\b/i,
    run: (text, c) => {
      const chat = findChat(text, c);
      if (!chat) return { text: "No open chat is waiting for a reply.", read: ["Read the open conversations"] };
      const last = chat.messages.findLast((m) => m.from === "patient")?.text;
      return { text: `${last ? `${first(chat.name)} wrote: “${last}”` : `This is the chat with ${chat.name}.`} Here is a reply to start from.`, read: ["Read the conversation"], blocks: [propose({
        id: `reply-${chat.id}-${chat.messages.length}`, title: `Reply to ${chat.name}`, description: "Demo chat. Nothing leaves this browser.", facts: chat.handoffReason ? [["Why it needs you", chat.handoffReason]] : [], draft: { label: "Your reply", text: after(text) || draftReply(chat, c.settings?.hospital.name ?? "the hospital") }, approveLabel: "Add reply to chat",
        run: async (draft) => { if (!draft?.trim()) throw new Error("The reply is empty."); if (chat.handler === "ai" || chat.assignee !== c.session.user.name) await takeOver(chat.id); await sendReply(chat.id, draft.trim()); return `Added to the demo chat with ${first(chat.name)}. You are looking after it now.`; },
      })], then: ["Which chats need a person?"] };
    },
  },
  {
    id: "message-desk", needs: ["portal.message"], test: /\b(message|tell|write to|ask|contact)\b.*\b(front desk|reception|hospital|desk|clinic)\b/i,
    run: (text, c) => {
      const me = c.list("patients")[0];
      const words = after(text) || text.match(/\b(?:that|to say|about)\s+(.{4,})$/i)?.[1] || "";
      if (!me) return undefined;
      if (!words) return { text: "What should I tell the front desk?", read: [], memory: { pending: { skill: "message-desk", text: "" } } };
      return { text: "Check your message, then send it to the front desk.", read: [], blocks: [propose({ id: `desk-${c.now.getTime()}`, title: "Message the front desk", description: "A person answers during working hours. For an emergency call 112.", facts: [], draft: { label: "Your message", text: words[0].toUpperCase() + words.slice(1) }, approveLabel: "Send message", run: async (draft) => { if (!draft?.trim()) throw new Error("The message is empty."); await portalMessage(me, draft.trim()); return "Sent to the front desk of this demo. The answer will be under Messages."; } })] };
    },
  },
  {
    id: "pay", needs: ["billing.edit"], test: /\b(record|add|log|received|took|collect(ed)?)\b.*(\bpayments?\b|₹|\brs\b|\brupees\b|\b\d{3,}\b)/i,
    run: (text, c) => {
      const open = c.list("invoices").filter((i) => invoiceDue(i) > 0);
      const ref = open.find((i) => text.toUpperCase().includes(i.id));
      const people = findPerson(text, open.map((i) => ({ id: i.patientId, name: i.patientName })));
      const hits = ref ? [ref] : open.filter((i) => people.some((p) => p.id === i.patientId));
      const settled = c.list("invoices").find((i) => text.toUpperCase().includes(i.id)) ?? (hits.length ? undefined : c.list("invoices").find((i) => findPerson(text, [{ id: i.patientId, name: i.patientName }]).length));
      if (!ref && settled) return { text: `${settled.id} for **${settled.patientName}** is already paid.`, read: ["Read the invoice"], next: ["What is overdue?"] };
      if (hits.length !== 1) return { text: hits.length ? "Which invoice was paid?" : "I found no open invoice for that. These are open. Say the patient’s name or the invoice number.", read: [`Read ${plural(open.length, "open invoice")}`], blocks: [{ kind: "rows", rows: (hits.length ? hits : open).slice(0, 5).map((i) => ({ id: i.id, face: true, title: i.patientName, detail: i.id, value: inr(invoiceDue(i)) })) }], next: (hits.length ? hits : open).slice(0, 2).map((i) => `Record payment for ${i.id}`) };
      const i = hits[0];
      const said = Number(text.replace(i.id, "").replace(/INV-[\d-]+/gi, "").match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*)/i)?.[1]?.replace(/,/g, ""));
      const [due, amount] = [invoiceDue(i), said || invoiceDue(i)];
      if (amount > due) return { text: `Only **${inr(due)}** is left to pay on ${i.id}. Say a smaller amount.`, read: ["Read the invoice"] };
      const method = METHOD(text);
      return { text: amount === due ? "This settles the invoice." : `${inr(due - amount)} will still be open.`, read: ["Read the invoice"], blocks: [propose({ id: `pay-${i.id}-${i.payments.length}`, title: `Record ${inr(amount)} from ${i.patientName}`, description: "This writes the payment down. It does not charge anyone.", facts: [["Invoice", i.id], ["Paid by", method], ["Left after this", inr(due - amount)]], irreversible: true, approveLabel: "Record payment", run: async () => { await recordPayment(i, { amount, method }); return `${inr(amount)} is recorded on ${i.id}.`; } })], next: method === "Cash" && !/cash/i.test(text) ? [`Record ${amount} UPI for ${i.id}`, `Record ${amount} card for ${i.id}`] : ["What is overdue?"] };
    },
  },
  {
    id: "invoice", needs: ["billing.view"], test: /\binv-\d|\b(invoices?|bills?)\b.*\b(of|for|from)\b|\bowes?\b/i,
    run: (text, c) => {
      const all = c.list("invoices");
      const ref = all.find((i) => text.toUpperCase().includes(i.id));
      const people = ref ? [] : findPerson(text, all.map((i) => ({ id: i.patientId, name: i.patientName })));
      const hits = ref ? [ref] : all.filter((i) => people.some((p) => p.id === i.patientId));
      if (!hits.length) return /\bowes?\b/i.test(text) ? { text: "I found no invoice under that name.", read: [`Read ${plural(all.length, "invoice")}`], next: ["What is overdue?"] } : undefined;
      const i = hits.find((x) => invoiceDue(x) > 0) ?? hits[0];
      return { text: `${i.id} for **${i.patientName}** is **${paymentStatus(i).toLowerCase()}**. ${invoiceDue(i) ? `${inr(invoiceDue(i))} is left to pay by ${fmtDate(i.dueDate)}.` : `${inr(invoicePaid(i))} was paid.`}`, read: ["Read the invoice"], blocks: [{ kind: "rows", rows: i.items.map((x, n) => ({ id: String(n), title: x.description, detail: `${x.quantity} × ${inr(x.rate)}`, value: inr(x.quantity * x.rate) })) }], next: invoiceDue(i) && c.can("billing.edit") ? [`Record payment for ${i.id}`] : undefined };
    },
  },
  {
    id: "sell", needs: ["inventory.dispense"], test: /\b(sell|dispense|sold)\b/i,
    run: (text, c) => {
      const p = findProduct(text, c)[0];
      if (!p) return { text: "Which medicine? Say it with the quantity, like “Sell 2 paracetamol, UPI”.", read: ["Read the medicine list"] };
      const n = quantity(text);
      if (daysToExpiry(p) < 0 || n > p.quantity) return { text: daysToExpiry(p) < 0 ? `The batch of **${p.name}** has expired. It can’t be sold.` : p.quantity ? `Only **${num(p.quantity)}** left of ${p.name}.` : `**${p.name}** is out of stock.`, read: ["Checked stock and expiry"], next: ["What is low in stock?"] };
      const method = METHOD(text);
      return { text: "Check the prescription at the counter. I only record the sale.", read: ["Checked stock and expiry"], blocks: [propose({ id: `sell-${p.id}-${c.now.getTime()}`, title: `Sell ${num(n)} × ${p.name}`, facts: [["Total", inr(n * p.sellingPrice)], ["Paid by", method], ["Left after this", num(p.quantity - n)], ["Expires", fmtDate(p.expiry)]], irreversible: true, approveLabel: "Record sale", run: async () => { await sell(p.id, n, method); return `Sold. ${num(p.quantity - n)} left in stock.`; } })] };
    },
  },
  {
    id: "request-stock", needs: ["inventory.request"], test: /\b(request|need|order|ask for|send)\b.*\b\d+\b/i,
    run: (text, c) => {
      const p = findProduct(text, c)[0];
      if (!p) return undefined;
      const n = quantity(text);
      const department = c.list("departments").find((d) => text.toLowerCase().includes(d.name.toLowerCase()))?.name ?? c.find("departments", c.session.user.departmentId)?.name ?? "General Medicine";
      return { text: "I can ask the store for this.", read: ["Read the product list"], blocks: [propose({ id: `ask-${p.id}-${c.now.getTime()}`, title: `Request ${num(n)} × ${p.name}`, facts: [["For", department], ["From", "The store"]], approveLabel: "Send request", run: async () => { await askForStock(p, n, department); return "The store can see your request now."; } })] };
    },
  },
  {
    id: "orders", needs: ["inventory.manage_purchase_orders"], test: /\b(receive|received|arrived|delivered)\b.*\b(orders?|po-\d+|delivery)\b|\bopen orders\b|\borders? (are |is )?(open|coming|late|on the way)\b|\bpo-\d+\b/i,
    run: (text, c) => {
      const all = c.list("purchaseOrders");
      const ref = all.find((o) => text.toUpperCase().includes(o.id));
      const list = ref ? [ref] : all.filter((o) => o.status === "Ordered" || o.status === "Draft");
      const read = [`Read ${plural(all.length, "purchase order")}`];
      const missing = text.toUpperCase().match(/PO-\d+/)?.[0];
      if (missing && !ref) return { text: `I can’t find **${missing}** among the orders you may see.`, read, next: ["Which orders are open?"] };
      if (!list.length) return { text: "No order is open.", read };
      const total = (o: (typeof all)[number]) => o.items.reduce((n, i) => n + i.quantity * i.price, 0);
      const act = /receiv|arriv|deliver/i.test(text) || ref ? list.filter((o) => o.status === "Ordered") : [];
      return { text: act.length === 1 ? "Count the boxes first. Receiving puts everything on the order into stock." : `**${plural(list.length, "order")}** open.`, read, blocks: act.length === 1 ? [propose({ id: `receive-${act[0].id}`, title: `Receive ${act[0].id}`, facts: [["Supplier", c.find("suppliers", act[0].supplierId)?.name ?? ""], ["Items", act[0].items.map((i) => `${num(i.quantity)} × ${i.name.split(",")[0]}`).join(", ")], ["Value", inr(total(act[0]))]], irreversible: true, approveLabel: "Put into stock", run: async () => { await receiveOrder(act[0]); return "Received. The new quantities are in stock."; } })] : [{ kind: "rows", rows: list.map((o) => ({ id: o.id, title: `${o.id}, ${c.find("suppliers", o.supplierId)?.name ?? ""}`, detail: `${plural(o.items.length, "item")}, ${inr(total(o))}. Expected ${fmtDate(o.expectedOn)}`, value: o.status, tone: o.status === "Ordered" && o.expectedOn < c.today ? "warn" : "neutral" })), more: { label: "Open purchase orders", to: { screen: "purchase-orders" } } }], next: act.length === 1 ? undefined : list.filter((o) => o.status === "Ordered").slice(0, 2).map((o) => `Receive ${o.id}`) };
    },
  },
  {
    id: "product", wide: true, needs: ["inventory.view"], test: /\b(how (many|much)|left|stock of|do we have|price of|cost of|supplier (of|for)|batch|have any|in stock|is there)\b/i,
    run: (text, c) => {
      const [p, ...others] = findProduct(text, c);
      if (!p) return undefined;
      return { text: `${p.name}: **${num(p.quantity)}** in stock.${stockStatus(p) === "In stock" ? "" : ` That is below the reorder level of ${num(p.reorderLevel)}.`}`, read: ["Read the product"], blocks: [{ kind: "rows", rows: [{ id: p.id, title: p.name, detail: `Reorder at ${num(p.reorderLevel)}`, value: p.quantity ? `${num(p.quantity)} left` : "Out", tone: stockStatus(p) === "In stock" ? "good" : p.quantity ? "warn" : "bad", level: Math.min(1, p.quantity / (p.reorderLevel * 3)) }] }, { kind: "figures", items: [{ label: "In stock", value: num(p.quantity), note: stockStatus(p) }, { label: "Reorder at", value: num(p.reorderLevel) }, { label: "Price", value: inr(p.sellingPrice), note: `Bought at ${inr(p.purchasePrice)}` }, { label: "Expires", value: fmtDate(p.expiry), note: `Batch ${p.batch}` }] }], next: [c.can("inventory.dispense") && p.quantity > 0 && `Sell 1 ${p.name.split(",")[0]}`, others[0] && others[0].name !== p.name && `How many ${others[0].name.split(",")[0]} are left?`, "What is low in stock?"].filter((x): x is string => !!x) };
    },
  },
  {
    id: "report", needs: ["dashboard.view", "platform.view"], test: /\b(write|create|make|prepare|give me|draft)\b.*\b(report|summary|handover|update)\b|\b(daily|day|shift|end of day) (report|summary|handover)\b|\bhow (was|is|did) (the |our )?(day|today|hospital|week|last week)\b|\bsum(marise)? up (the |my )?(day|today)\b/i,
    run: (text, c) => {
      const r = report(c, /week/i.test(text));
      return { text: `${r.lead} The full report is ready beside this chat.`, read: r.read, view: { kind: "document", title: r.title, markdown: r.markdown }, next: r.next };
    },
  },
  {
    id: "hospital", wide: true, needs: ["platform.view"], test: /./,
    run: (text, c) => {
      const all = c.list("tenants");
      const t = all.find((x) => text.toLowerCase().includes(x.name.toLowerCase())) ?? all.find((x) => new RegExp(`\\b${x.name.split(" ")[0]}\\b`, "i").test(text));
      if (/\b(patients?|medical|clinical|diagnos)/i.test(text)) return { text: "Hospital OS staff can’t see patients or medical records, and neither can I. A hospital can allow timed support access to its setup, which is logged.", read: [], next: ["Who is on trial?"] };
      if (!t) return undefined;
      const facts: [string, string][] = [["Plan", `${t.plan}, ${inr(t.mrr)} a month`], ["Status", t.status]];
      const was = t.status;
      if (/\bsuspend\b/i.test(text) && c.can("platform.manage_tenants") && was !== "Suspended") return { text: `Suspending stops sign-in for the ${plural(t.users, "person", "people")} at ${t.name}.`, read: ["Read the hospital account"], blocks: [propose({ id: `suspend-${t.id}`, title: `Suspend ${t.name}`, facts, approveLabel: "Suspend hospital", run: async () => { await setTenant(t, "Suspended"); return `${t.name} is suspended. Its records are kept.`; }, undo: () => api.tenants.update(t.id, { status: was, mrr: t.mrr }) })] };
      if (/\b(activate|reactivate|resume)\b/i.test(text) && c.can("platform.manage_tenants") && was !== "Active") return { text: "Billing starts again when it is active.", read: ["Read the hospital account"], blocks: [propose({ id: `activate-${t.id}`, title: `Activate ${t.name}`, facts, approveLabel: "Activate hospital", run: async () => { await setTenant(t, "Active"); return `${t.name} is active.`; }, undo: () => api.tenants.update(t.id, { status: was, mrr: t.mrr, stage: t.stage }) })] };
      if (/\b(support|access)\b/i.test(text) && c.can("platform.request_support")) { const reason = after(text); return t.id !== "HSP-1" && t.id !== "HSP-2" ? { text: `${t.name} has no workspace in this demo, so nobody there could answer.`, read: [] } : reason ? { text: "The hospital decides. Access covers its setup only, never patients, and ends by itself.", read: [], blocks: [propose({ id: `support-${t.id}`, title: `Ask ${t.name} for support access`, facts: [["Reason", reason], ["For", "2 hours"], ["Covers", "Setup and settings, no patients"]], approveLabel: "Send request", run: async () => { await requestSupport(t.id, reason, 2); return "The hospital can see the request in its settings."; } })] } : { text: `Why do you need access? Say it like “Support access to ${t.name}: check the WhatsApp setup”.`, read: [] }; }
      return { text: `**${t.name}** in ${t.city} is on the ${t.plan} plan and **${t.status.toLowerCase()}**${t.stage === "Live" ? "" : `, at the ${t.stage.toLowerCase()} step`}.`, read: ["Read the hospital account"], blocks: [{ kind: "figures", items: [{ label: "Each month", value: inr(t.mrr) }, { label: "Branches", value: num(t.branches) }, { label: "People", value: num(t.users) }, { label: "AI tasks", value: num(t.aiTasks), note: "This month" }] }, { kind: "rows", rows: [{ id: t.id, title: "Open the account", detail: `${t.contact}, renews ${fmtDate(t.renewsOn)}`, to: { screen: "tenants", params: { id: t.id } } }] }], next: t.status === "Suspended" ? [`Activate ${t.name}`] : ["Who is close to a limit?"] };
    },
  },
  {
    id: "record", wide: true, needs: ["patients.view"], test: /./,
    run: (text, c, memory) => {
      const topic = TOPICS.find((t) => t.test.test(text));
      if (!topic || /\b(follow[- ]?ups|any|waiting|missing|free|today|tomorrow|overdue|all|which|how many|cancel|book|confirm|my|came in|revenue|staff)\b/i.test(text.replace(/\bmy (patient)\b/i, ""))) return undefined;
      const who = whoIs(text, c, memory);
      if (!who.patient) return who.many || who.unknown || PRONOUN.test(text) ? askWho(who, "Which patient do you mean? Say the name, or type **@** to pick one.", (p) => text.replace(new RegExp(`\\b(${p.name}|${first(p.name)})\\b`, "i"), p.id)) : undefined;
      if (topic.needs && !c.can(topic.needs)) return { ...refuse(topic.needs), about: who.patient.id };
      const said = topic.say(who.patient, c);
      const word = topic.test.source.includes("medicines") ? "taking" : topic.test.source.includes("vitals") ? "vitals" : "";
      return seen(who.patient, { ...said, read: [topic.read], next: aboutNext(who.patient, c, word) });
    },
  },
  {
    id: "person", needs: ["patients.view"], test: /\b(summar\w+|tell me (more )?about|who is|find|show me|show|open|record of|history|profile|patient)\b/i,
    run: (text, c, memory) => {
      if (/\b(waiting|today|tomorrow|free|which|all|my patients)\b/i.test(text)) return undefined;
      const who = whoIs(text, c, memory.picked || /\b(her|him|them|this patient|she|he)\b/i.test(text) ? memory : {});
      if (!who.patient) return who.many || (who.unknown && /\b(about|summar\w+|find|who is|history|record)\b/i.test(text)) ? askWho(who, "", (p) => `Tell me about ${p.id}`) : undefined;
      return seen(who.patient, { text: patientBrief(who.patient, c), read: [`Searched ${plural(c.list("patients").length, "patient record")}`, "Read this patient’s visits"], next: aboutNext(who.patient, c) });
    },
  },
  {
    id: "my-patients", needs: ["patients.view"], test: /\b(my|assigned) patients\b|\bhow many patients\b/i,
    run: (_t, c) => {
      const all = c.list("patients");
      const next = (p: Patient) => c.list("appointments").filter((a) => a.patientId === p.id && a.date >= c.today && live(a) && a.status !== "Completed").sort(byTime)[0];
      const rows: Row[] = all.map((p) => ({ p, n: next(p) })).sort((a, b) => (a.n ? `${a.n.date}${a.n.time}` : "z").localeCompare(b.n ? `${b.n.date}${b.n.time}` : "z")).slice(0, 8).map(({ p, n }) => ({ ...patientRow(p), value: n ? `${n.date === c.today ? "Today" : fmtWeekday(n.date)}, ${fmtTime(n.time)}` : "No visit" }));
      return { text: `You may see **${plural(all.length, "patient")}**. Those who come next are first.`, read: ["Read your patient list", "Read their visits"], blocks: [{ kind: "rows", rows, more: { label: "Open all patients", to: { screen: "patients" } } }], next: c.can("patients.view_medical_history") ? ["Prepare me for my next patient"] : undefined };
    },
  },
  {
    id: "my-day", needs: ["appointments.view"], test: /\b(my|show|what does|how does|plan)\b.*\b(day|schedule|calendar|slots?|appointments|visits)\b/i,
    run: (text, c) => {
      const me: Doctor | undefined = c.find("doctors", c.session.user.doctorId) ?? findPerson(text, c.list("doctors"))[0];
      if (!me) return undefined;
      const date = parseDate(text, c.today) ?? c.today;
      const list = c.list("appointments").filter((a) => a.doctorId === me.id && a.date === date && live(a)).sort(byTime);
      const state = dayState(me, date);
      const free = freeSlots(me, date, c.busy());
      const own = me.id === c.session.user.doctorId;
      return { text: !state.open ? `${own ? "You are" : `**${me.name}** is`} not in ${dayName(c, date)}: ${state.label.toLowerCase()}.` : `**${plural(list.length, "visit")}** ${dayName(c, date)} and **${plural(free.length, "free slot")}**${free[0] ? `, the first at ${fmtTime(free[0].time)}` : ""}.`, read: [own ? "Read your calendar" : `Read ${me.name}’s calendar`], view: { kind: "day", date, doctorId: me.id }, blocks: list.length ? [{ kind: "rows", rows: list.slice(0, 8).map((a) => ({ ...visitRow(c)(a), detail: `${fmtTime(a.time)}. ${a.reason}` })) }] : undefined, next: own ? ["Prepare me for my next patient", "Am I free tomorrow?"] : [`Is ${me.name} free tomorrow?`] };
    },
  },
];

/** The answer to something the assistant asked for: the words of a note, the missing readings, a message. */
export function answerPending(text: string, c: AssistantContext, memory: Memory): Reply | undefined {
  const { skill, text: so = "" } = memory.pending ?? {};
  const p = c.find("patients", memory.about);
  if (/^(cancel|stop|never mind|no|leave it)\b/i.test(text)) return { text: "Left it. Nothing was saved.", read: [] };
  if (skill === "note" && p && c.can("patients.write_notes") && c.session.user.doctorId) return noteProposal(p, text, c.session.user.doctorId, c);
  if (skill === "vitals" && p && c.can("patients.record_vitals")) return vitalsProposal(p, `${so} ${text}`, c);
  if (skill === "move" && /^\s*(at |make it )?\d{1,2}([:.]\d{2})?\s*(am|pm)\b/i.test(text) && (c.can("appointments.reschedule") || c.can("portal.book"))) return SKILLS.find((s) => s.id === "move")!.run(`Move ${so} at ${text.replace(/^\s*(at|make it)\s+/i, "")}`, c, { about: memory.about });
  if (skill === "message-desk" && c.can("portal.message")) return SKILLS.find((s) => s.id === "message-desk")!.run(`Tell the front desk: ${text}`, c, memory);
  return undefined;
}

/** Asked for a clinical judgement, the assistant declines and shows what the record holds instead. */
export function factsInstead(text: string, c: AssistantContext, memory: Memory): Reply | undefined {
  if (!c.can("patients.view_medical_history")) return undefined;
  const { patient: p } = whoIs(text, c, memory);
  if (!p) return undefined;
  return seen(p, { text: `I can’t advise on diagnosis, medicines or treatment. That is your decision. This is what the record holds for **${p.name}**.`, read: ["Read allergies, conditions and medicines"], blocks: [{ kind: "tiles", items: [{ label: "Allergies", value: p.allergies.join(", ") || "None recorded", tone: p.allergies.length ? "bad" : undefined }, { label: "On record", value: p.conditions.join(", ") || "No conditions" }, { label: "Medicines", value: p.medications.map((m) => `${m.name}, ${m.dose.toLowerCase()}`).join("; ") || "None recorded" }] }], next: aboutNext(p, c, "taking") });
}
