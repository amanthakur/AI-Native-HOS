import { addDays, toISO, today } from "@/lib/utils/dates";
import { fmtTime, fmtWeekday, plural } from "@/lib/utils/format";
import type { Appointment, Conversation } from "@/types";

// What a chat needs, worked out from its messages by rules. It sorts the inbox and writes the line above each chat.

/** Every chat is in exactly one of three places. */
export type Lane = "you" | "ai" | "done";
export const laneOf = (c: Conversation): Lane => (c.status === "Resolved" ? "done" : c.handler === "human" || c.status === "Human handoff" ? "you" : "ai");

export type Topic = { label: string; urgent?: boolean; step?: "call" | "book" };
const TOPICS: [RegExp, Topic][] = [
  [/chest pain|can.t breathe|breathing|bleed|unconscious|stroke|emergency/i, { label: "Possible emergency", urgent: true, step: "call" }],
  [/\b(bill|charged?|refund|receipts?|upi|payment|balance|fees?)\b/i, { label: "About a bill or payment" }],
  [/\b(discharge|summary|reports?|records?)\b/i, { label: "About records or reports" }],
  [/\b(tablet|dose|medicine)\b/i, { label: "About a medicine", step: "book" }],
  [/\b(talk to someone|call|admission)\b/i, { label: "Wants to talk", step: "call" }],
  [/\b(later|reschedule|cancel|online instead|change)\b/i, { label: "Wants to change a visit" }],
  [/\b(book|appointment|visit|vaccin\w*|doctor|slot)\b/i, { label: "About a visit", step: "book" }],
  [/\b(address|open|timings?|park|bring|pharmacy|lab)\b/i, { label: "General question" }],
];
/** What it is about: the reason for the handover first, then the patient's own words. */
export function topicOf(c: Conversation): Topic {
  const words = [c.status === "Human handoff" ? c.handoffReason ?? "" : "", ...c.messages.filter((m) => m.from === "patient").map((m) => m.text)];
  for (const text of words) { const hit = TOPICS.find(([r]) => r.test(text)); if (hit) return hit[1]; }
  return { label: c.handoffReason ?? "Message" };
}

const spoken = (c: Conversation) => c.messages.filter((m) => m.from !== "system" && m.from !== "note");
/** "Ok thanks" ends a talk, and nobody has to answer it. Only whole messages made of such words count, so "Ok we are leaving now" does not. */
const WORDS = "ok|okay|great|thanks|thank you|so much|a lot|thik hai|theek hai|done|bye|👍|🙏";
const CLOSER = new RegExp(`^(?:(?:${WORDS})[\\s,.!]*)+$`, "iu");
const THANKS_NAME = /^(?:[Oo]k(?:ay)?,? )?(?:[Tt]hanks|[Tt]hank you),? \p{Lu}\p{Ll}+[.!]*$/u;
const closes = (text: string) => CLOSER.test(text.trim()) || THANKS_NAME.test(text.trim());
/** Since when the patient waits for a person. Undefined when the last word was ours. */
export function waitingSince(c: Conversation): string | undefined {
  if (laneOf(c) !== "you") return undefined;
  const all = spoken(c);
  const answered = all.findLastIndex((m) => m.from !== "patient");
  const open = all.slice(answered + 1);
  // A possible emergency always waits for a person, whatever the last words were.
  return open.length && (topicOf(c).urgent || !open.every((m) => closes(m.text))) ? open[0].at : undefined;
}
export const minutesFrom = (iso: string, now = Date.now()) => Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
export const ago = (min: number) => (min < 1 ? "just now" : min < 60 ? `${min} min` : min < 1440 ? `${Math.floor(min / 60)} hr` : plural(Math.floor(min / 1440), "day"));

const lastAt = (c: Conversation) => c.messages.at(-1)?.at ?? "";
/** Emergencies, then whoever has waited longest, then the rest by time. */
export function inOrder(list: Conversation[]) {
  const rank = (c: Conversation) => { const w = waitingSince(c); return w ? (topicOf(c).urgent ? 0 : 1) : 2; };
  return [...list].sort((a, b) => rank(a) - rank(b) || (rank(a) < 2 ? waitingSince(a)!.localeCompare(waitingSince(b)!) : lastAt(b).localeCompare(lastAt(a))));
}

/** One line: what they want, and where it stands. */
export function gist(c: Conversation, visit: Appointment | undefined, me: string, now = Date.now()): string {
  const first = c.name.split(" ")[0];
  const all = spoken(c);
  const last = all.at(-1);
  const wait = waitingSince(c);
  const head = c.status === "Human handoff" && c.handoffReason ? `${c.handoffReason}.` : `${topicOf(c).label}.`;
  const booked = visit && (visit.status === "Confirmed" || visit.status === "Pending") && visit.date >= today() ? ` ${first} has a visit ${visit.date === today() ? "today" : visit.date === addDays(today(), 1) ? "tomorrow" : `on ${fmtWeekday(visit.date)}`} at ${fmtTime(visit.time)}.` : "";
  if (wait) { const min = minutesFrom(wait, now); return `${head} ${first} ${min < 1 ? "just wrote and waits for a reply" : `has waited ${ago(min)} for a reply`}.${booked}`; }
  if (laneOf(c) === "done") return `${head} This chat is closed.${booked}`;
  if (last?.from === "patient" && laneOf(c) === "you") return `${head} ${first} wrote last and needs no answer.${booked}`;
  if (last?.from === "human") return `${head} ${last.author === me ? "You" : last.author ?? "The front desk"} answered last.${booked}`;
  if (laneOf(c) === "ai") return `${head} The AI Receptionist ${last?.from === "ai" ? "answered and is waiting for " + first : "is answering"}.${booked}`;
  return `${head}${booked}`;
}

export const dayLabel = (iso: string) => { const d = toISO(new Date(iso)); return d === today() ? "Today" : d === addDays(today(), -1) ? "Yesterday" : fmtWeekday(d); };
