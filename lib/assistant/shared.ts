import { parseDate as readDate, parseTime } from "@/lib/ai/receptionist";
import type { Permission } from "@/lib/permissions/permissions";
import { addDays } from "@/lib/utils/dates";
import { invoiceDue } from "@/lib/billing";
import { fmtDate, fmtTime, fmtWeekday, inr } from "@/lib/utils/format";
import type { Appointment, Patient } from "@/types";
import type { AssistantContext } from "./context";
import type { Memory, Reply, Row } from "./types";

// Reading a message, for every part of the assistant.

export type Intent = { id: string; /** Its test is wide, so it is never the reason to say no. */ wide?: true; needs?: Permission[]; test: RegExp; run: (text: string, c: AssistantContext, memory: Memory) => Reply | undefined };

const UNIT: Record<string, number> = { day: 1, week: 7, fortnight: 14, month: 30 };
const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, six: 6 };
/** "Monday", "28 Dec", "tomorrow", and also "in two weeks" or "next month". */
export function parseDate(text: string, today?: string) {
  const said = text.toLowerCase();
  const m = said.match(/\b(?:in|after)\s+(\d{1,2}|a|an|one|two|three|four|six)\s+(day|week|fortnight|month)s?\b/) ?? (/\bnext\s+(week|month)\b/.test(said) ? ["", "a", said.match(/\bnext\s+(week|month)\b/)![1]] : null);
  if (m && today) return addDays(today, (COUNT[m[1]] ?? Number(m[1])) * UNIT[m[2]]);
  return readDate(said);
}
/** A time in a sentence: "at 10", "10:30", "4 pm". Not the 28 in "28 Dec". */
const TIME = /\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b|\bat\s+\d{1,2}(?:[:.]\d{2})?\b|\b\d{1,2}[:.]\d{2}\b/;
export const readTime = (text: string, free: string[]) => {
  const said = text.toLowerCase().match(TIME)?.[0];
  return said ? parseTime(said.replace(/^at\s+/, ""), free) : undefined;
};
/** To say it plainly when the time someone named is taken. */
export const taken = (text: string, free: string[]) => (TIME.test(text.toLowerCase()) && !readTime(text, free) ? "The time you named is not free. " : "");
export const byTime = (a: Appointment, b: Appointment) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`);
export const live = (a: Appointment) => a.status !== "Cancelled" && a.status !== "No-show";
export const dayName = (c: AssistantContext, d: string) => (d === c.today ? "today" : d === addDays(c.today, 1) ? "tomorrow" : `on ${fmtWeekday(d)}`);
export const visitRow = (c: AssistantContext) => (a: Appointment): Row => ({ id: a.id, title: a.patientName, detail: `${a.date === c.today ? "" : `${fmtWeekday(a.date)}, `}${fmtTime(a.time)}, ${c.find("doctors", a.doctorId)?.name ?? ""}`, value: a.status, tone: a.status === "Pending" ? "warn" : a.status === "Completed" ? "good" : "neutral", visitId: a.id, face: true });
export const patientRow = (p: Patient): Row => ({ id: p.id, title: p.name, detail: `${p.age}, ${p.gender}. ${p.id}`, to: { screen: "patient-profile", params: { id: p.id } }, face: true });
export const first = (name: string) => name.replace("Dr. ", "").split(" ")[0];

/** Whole words of a name in a message. A first name alone counts only when one person has it. */
export function findPerson<T extends { id: string; name: string }>(text: string, people: T[]): T[] {
  const said = text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ");
  const words = new Set(said.split(/\s+/));
  const byId = people.filter((p) => said.includes(p.id.toLowerCase()));
  if (byId.length) return byId;
  const parts = (p: T) => p.name.toLowerCase().replace("dr. ", "").split(/\s+/);
  const full = people.filter((p) => parts(p).every((w) => words.has(w)));
  if (full.length) return full;
  return people.filter((p) => parts(p).some((w) => w.length > 2 && words.has(w)));
}

const PLAIN = new Set("monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december jan feb mar apr jun jul aug sep oct nov dec bp spo2 upi ecg mri ai whatsapp pt i dr am pm".split(" "));
const COMMON = new Set("a an the her him them his their this that these me my you us our it one two three four today tomorrow yesterday now next last each all every new old blood vitals visit visits appointment follow review check patient patients morning afternoon evening days weeks week month monday tuesday wednesday thursday friday saturday sunday cash card upi urgent routine first dr doctor low payment invoice invoices".split(" "));

/** A name in the message that belongs to nobody on this person's list. */
function strangerIn(text: string, c: AssistantContext) {
  const known = (w: string) => {
    const x = w.toLowerCase().replace(/[’']s?$/, "");
    return PLAIN.has(x) || x.length < 3 || [...c.list("doctors"), ...c.list("departments"), ...c.list("products"), ...c.list("staff")].some((d) => d.name.toLowerCase().split(/[\s,]+/).includes(x)) || c.list("departments").some((d) => d.keywords.some((k) => k.startsWith(x)));
  };
  // The first word of a sentence has a capital anyway.
  const capital = [...text.split(/[:：]/)[0].matchAll(/(?<=[^\s.?!:]\s+)(\p{Lu}[\p{Ll}]+(?:[’']s)?(?:\s+\p{Lu}\p{Ll}+)*)/gu)].map((m) => m[1]).find((n) => !n.split(/\s+/).every(known));
  const plain = text.toLowerCase().match(/\b(?:for|about)\s+(\p{L}{3,})/u)?.[1];
  const found = capital ?? (plain && !COMMON.has(plain) && !known(plain) ? plain : undefined);
  return found?.replace(/[’']s$/, "");
}
/**
 * Who a message is about. A name wins. Without one, it is the patient this chat is already about, shown above the message box.
 * A name nobody has is never replaced by that patient: `unknown` holds it.
 */
export function whoIs(text: string, c: AssistantContext, memory: Memory): { patient?: Patient; many?: Patient[]; unknown?: string } {
  const patients = c.list("patients");
  const hits = findPerson(text.split(/[:：]/)[0], patients);
  if (hits.length === 1) return { patient: hits[0] };
  const about = c.find("patients", memory.about);
  if (hits.length) return about && hits.includes(about) ? { patient: about } : { many: hits };
  const unknown = strangerIn(text, c);
  return unknown ? { unknown } : { patient: about };
}
export const PRONOUN = /\b(her|him|his|she|he|this patient|the patient)\b/i;

/** When a message needs one patient and does not say which. */
export function askWho(who: ReturnType<typeof whoIs>, question: string, again: (p: Patient) => string): Reply {
  if (who.many) return { text: `**${who.many.length} people** match. Which one?`, read: ["Searched your patients"], blocks: [{ kind: "rows", rows: who.many.slice(0, 6).map(patientRow) }], next: who.many.slice(0, 3).map(again) };
  if (who.unknown) return { text: `I can’t find **${who.unknown}** among the patients you may see. Check the spelling, or give me the patient ID.`, read: ["Searched your patients"] };
  return { text: question, read: [] };
}

/** A few sentences from the record, before a visit. Facts only: nothing here is an opinion about the patient's health. */
export function patientBrief(p: Patient, c: AssistantContext) {
  const visits = c.list("appointments").filter((a) => a.patientId === p.id);
  const past = visits.filter((a) => a.status === "Completed").sort(byTime).at(-1);
  const next = visits.filter((a) => a.date >= c.today && (a.status === "Confirmed" || a.status === "Pending" || a.status === "Checked in")).sort(byTime)[0];
  const out = [`**${p.name}**, ${p.age}, ${p.gender.toLowerCase()}, registered ${fmtDate(p.registeredOn)}.`];
  out.push(next ? `Next visit ${dayName(c, next.date)} at ${fmtTime(next.time)} with ${c.find("doctors", next.doctorId)?.name}: ${next.reason.toLowerCase()}.` : "No visit is booked.");
  if (past) out.push(`Last seen ${fmtDate(past.date)}.`);
  if (c.can("patients.view_medical_history")) {
    out.push(p.allergies.length ? `Recorded allergies: **${p.allergies.join(", ")}**.` : "No allergies are recorded.");
    if (p.conditions.length) out.push(`On record: ${p.conditions.join(", ").toLowerCase()}.`);
    if (p.medications.length) out.push(`Listed medicines: ${p.medications.map((m) => m.name).join(", ")}.`);
  }
  if (c.can("billing.view")) {
    const due = c.list("invoices").filter((i) => i.patientId === p.id).reduce((n, i) => n + invoiceDue(i), 0);
    if (due) out.push(`${inr(due)} is unpaid.`);
  }
  return out.join(" ");
}
