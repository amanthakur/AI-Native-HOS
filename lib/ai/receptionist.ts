import type { Appointment, BookingMemory, Branch, Department, Doctor, ISODate, Settings, Time } from "@/types";
import { freeSlots } from "@/lib/scheduling";
import { addDays, DAYS, dayOf, toMinutes, today } from "@/lib/utils/dates";
import { fmtTime, fmtWeekday, inr } from "@/lib/utils/format";
import { looksHindi, phrases, type Lang } from "./phrases";

// A scripted stand-in for the AI Receptionist, so the demo works without a model. It follows the
// same limits a real one must keep: it books, moves and cancels visits, and never advises on health.
// A model-backed agent can replace `respond` as long as it returns the same Reply.

export type ReceptionistContext = {
  doctors: Doctor[];
  departments: Department[];
  appointments: Appointment[];
  branches: Branch[];
  settings: Settings;
  patient: { id?: string; phone: string; branchId: string };
};

export type ReceptionistAction =
  | { kind: "book"; doctorId: string; date: ISODate; time: Time }
  | { kind: "reschedule"; appointmentId: string; doctorId: string; date: ISODate; time: Time }
  | { kind: "cancel"; appointmentId: string }
  | { kind: "handoff"; reason: string };

export type Reply = {
  /** What to send. For a booking, it is built once the reference exists. */
  text: string | ((reference: string) => string);
  memory: BookingMemory;
  action?: ReceptionistAction;
  /** How the message was understood, in plain words, for the activity log. */
  interpretation: string;
};

const EMERGENCY = /chest pain|heart attack|can(?:'|’)?t breathe|cannot breathe|not breathing|breathless|difficulty breathing|unconscious|bleeding (?:a lot|heavily)|heavy bleeding|\bstroke\b|seizure|poison|(?:seene|sine|chhati|chati) (?:me|mein|men) (?:bahut )?dard|sa+ns nahi|behosh|bahut khoon|zeher|सीने में दर्द|सांस नहीं|साँस नहीं|बेहोश|ज़हर|जहर/;
const CRISIS = /suicid|kill myself|end my life|want to die|hurt myself|khudkushi|aatmahatya|marna chaht|jaan de|आत्महत्या|मरना चाहत/;
const HUMAN = /\b(?:human|real person|someone|receptionist|front desk|call me|speak to|talk to|complain|refund|charged|shikayat|baat karni|insaan)\b|शिकायत|बात करनी/;
const MEDICAL = /\b(?:tablets?|medicines?|dose|dosage|prescri\w*|diagnos\w*|symptoms?|treatment|side effects?|test results?|my report|pain|fever|cough|rash|dawa|dawai|goli|dard|bukhar|khansi)\b|दवा|दर्द|बुखार|खांसी/;
const BOOK = /\b(?:book|appointment|appoint|see a|visit|consult\w*|slot|schedule|dikhana|milna)\b|अपॉइंटमेंट|दिखाना|मिलना/;
const YES = /^(?:yes|y|yeah|yep|ok|okay|sure|confirm|please do|haan|ha|ji)\b|^(?:हाँ|हां|जी)/;
const NO = /^(?:no|nope|don(?:'|’)?t|nahi)\b|^नहीं/;
const CANCEL = /\b(?:cancel|radd)\b|रद्द|कैंसल/;
const MOVE = /\b(?:resched\w*|postpone|move|change|shift|prepone|badal\w*)\b|बदल/;

/** Messages that must be answered at any hour. */
export const isUrgent = (text: string) => EMERGENCY.test(text.toLowerCase()) || CRISIS.test(text.toLowerCase());

const reset: BookingMemory = { step: "idle" };
const shortName = (d: Doctor) => `Dr. ${d.name.split(" ").at(-1)}`;

/** Reads one message and decides what to say and do. Hindi is answered in Hindi when it is switched on. */
export function respond(input: string, memory: BookingMemory, ctx: ReceptionistContext): Reply {
  const text = input.trim().toLowerCase();
  const { languages, tone } = ctx.settings.ai;
  const lang: Lang = languages.includes("Hindi") && (looksHindi(text) || memory.lang === "hi") ? "hi" : "en";
  const reply = decide(text, memory, { ...ctx, say: phrases(lang, tone) });
  return { ...reply, memory: { ...reply.memory, lang } };
}

type Ctx = ReceptionistContext & { say: ReturnType<typeof phrases> };

function decide(text: string, memory: BookingMemory, ctx: Ctx): Reply {
  const t = ctx.say;
  // Safety comes first, whatever the conversation was about.
  if (CRISIS.test(text)) return handoff("Possible crisis", t.crisis, "The message suggests someone may be at risk. A person must take over at once.");
  if (EMERGENCY.test(text)) return handoff("Possible emergency", t.emergency, "Possible emergency. Gave the emergency numbers and stopped automatic replies.");
  if (HUMAN.test(text)) return handoff("Asked for a person", t.person, "The patient needs a person.");

  const upcoming = nextVisit(ctx);
  const when = (a: Appointment) => t.at(fmtWeekday(a.date), fmtTime(a.time));

  if (memory.step === "cancel" && memory.appointmentId) {
    if (YES.test(text)) return { text: t.cancelled, memory: reset, action: { kind: "cancel", appointmentId: memory.appointmentId }, interpretation: "The patient confirmed the cancellation." };
    if (NO.test(text)) return say(t.kept, reset, "The patient kept the appointment.");
  }
  if (CANCEL.test(text)) {
    if (!upcoming) return say(t.noVisit, reset, "Asked to cancel, but has no upcoming visit.");
    return say(t.askCancel(doctorName(ctx, upcoming), when(upcoming)), { step: "cancel", appointmentId: upcoming.id }, `Wants to cancel ${upcoming.id}. Asked to confirm first.`);
  }
  if (MOVE.test(text) && upcoming && !MEDICAL.test(text)) {
    const next: BookingMemory = { step: "date", departmentId: upcoming.departmentId, doctorId: upcoming.doctorId, rescheduleId: upcoming.id };
    if (parseDate(text)) return offer(text, next, ctx, `Move ${upcoming.id}.`);
    return say(t.askMove(doctorName(ctx, upcoming), when(upcoming)), next, `Wants to move ${upcoming.id}. Asked for a day.`);
  }

  const department = findDepartment(text, ctx.departments);

  if (memory.step === "slot" && memory.date && memory.doctorId && memory.offered) {
    const time = parseTime(text, memory.offered);
    if (time) return reserve(time, memory, ctx);
    if (parseDate(text) || parsePeriod(text)) return offer(text, memory, ctx, "Asked for other times.");
  }

  // Questions about health are never answered, only turned into a visit.
  if (MEDICAL.test(text) && !BOOK.test(text))
    return say(department ? t.medicalFor(department.name) : t.medical, department ? { step: "date", departmentId: department.id } : { step: "department" }, "A health question. The agent does not advise, so it offered a visit.");

  const answer = faq(text, ctx, department, upcoming);
  if (answer) return say(answer, memory.step === "slot" || memory.step === "date" ? memory : reset, "A question about the hospital or an existing booking.");

  if (memory.step === "department" && !department && (YES.test(text) || /general/.test(text))) return startDate(text, ctx.departments[0], ctx);
  if (department) return startDate(text, department, ctx);
  if ((memory.step === "date" || memory.step === "slot") && (parseDate(text) || parsePeriod(text))) return offer(text, memory, ctx, "Gave a preferred time.");
  if (BOOK.test(text)) return say(t.askDepartment, { step: "department" }, "New booking. Asked for the department.");
  if (/^(?:hi|hello|hey|namaste|namaskar|नमस्ते|good (?:morning|afternoon|evening))/.test(text)) return say(ctx.settings.ai.greeting, reset, "A greeting.");
  if (/\b(?:thanks|thank you|dhanyavaad|shukriya|great|bye)\b|धन्यवाद/.test(text) || (memory.step === "idle" && NO.test(text))) return say(t.thanks, reset, "The conversation is finished.");

  const misses = (memory.misses ?? 0) + 1;
  if (misses > ctx.settings.ai.handoffAfter) return handoff("Could not understand the request", t.giveUp, `Did not understand ${misses} messages in a row.`);
  const again = memory.step === "slot" && memory.offered ? t.againTimes(listTimes(memory.offered, t.and)) : memory.step === "date" ? t.againDay : memory.step === "department" ? t.againDepartment : t.again;
  return say(again, { ...memory, misses }, "Not understood. Asked again.");
}

/* ---------- Steps ---------- */

const say = (text: string, memory: BookingMemory, interpretation: string): Reply => ({ text, memory: { misses: 0, ...memory }, interpretation });
const handoff = (reason: string, text: string, interpretation: string): Reply => ({ text, memory: reset, action: { kind: "handoff", reason }, interpretation });

function startDate(text: string, department: Department, ctx: Ctx): Reply {
  const memory: BookingMemory = { step: "date", departmentId: department.id };
  if (parseDate(text)) return offer(text, memory, ctx, `New booking. Department: ${department.name}.`);
  return say(ctx.say.askDay, memory, `New booking. Department: ${department.name}. Asked for a day.`);
}

function offer(text: string, memory: BookingMemory, ctx: Ctx, why: string): Reply {
  const t = ctx.say;
  const wanted = parseDate(text) ?? memory.date ?? addDays(today(), 1);
  const period = parsePeriod(text);
  const { advanceDays } = ctx.settings.appointments;
  const limit = addDays(today(), advanceDays);
  if (wanted > limit) return say(t.tooFar(advanceDays, fmtWeekday(limit)), { ...memory, step: "date" }, `${why} The day is too far ahead.`);

  const near = (d: Doctor) => Number(d.branchId === ctx.patient.branchId);
  const doctors = memory.rescheduleId ? ctx.doctors.filter((d) => d.id === memory.doctorId) : ctx.doctors.filter((d) => d.departmentId === memory.departmentId).sort((a, b) => near(b) - near(a));

  for (let i = 0; i < 14; i++) {
    const date = addDays(wanted, i);
    for (const strict of period ? [true, false] : [false]) {
      for (const doctor of doctors) {
        const times = freeSlots(doctor, date, ctx.appointments, { ignoreId: memory.rescheduleId }).map((s) => s.time).filter((x) => !strict || inPeriod(x, period!));
        if (!times.length) continue;
        const second = times.find((x) => toMinutes(x) >= toMinutes(times[0]) + 60) ?? times[1];
        const offered = second ? [times[0], second] : [times[0]];
        const place = near(doctor) ? "" : (ctx.branches.find((b) => b.id === doctor.branchId)?.name ?? "");
        const missed = i > 0 ? t.nothingOn(fmtWeekday(wanted)) : period && !strict ? t.nothingIn(period) : "";
        return say(missed + t.offer(shortName(doctor), place, i > 0 ? fmtWeekday(date) : "", listTimes(offered, t.and), offered.length > 1), { ...memory, step: "slot", doctorId: doctor.id, date, offered }, `${why} Preferred time: ${fmtWeekday(wanted)}${period ? `, ${period}` : ""}.`);
      }
    }
  }
  return handoff("No free slots", t.noSlots, `${why} No free slot in 14 days.`);
}

function reserve(time: Time, memory: BookingMemory, ctx: Ctx): Reply {
  const t = ctx.say;
  const [doctorId, date] = [memory.doctorId!, memory.date!];
  const moving = memory.rescheduleId;
  const doctor = ctx.doctors.find((d) => d.id === doctorId)!;
  return {
    memory: reset,
    interpretation: `Picked ${fmtTime(time)} on ${fmtWeekday(date)} with ${doctor.name}.`,
    action: moving ? { kind: "reschedule", appointmentId: moving, doctorId, date, time } : { kind: "book", doctorId, date, time },
    text: (ref) => (moving ? t.moved(ref, t.at(fmtWeekday(date), fmtTime(time))) : t.booked(ref)),
  };
}

/* ---------- Reading the message ---------- */

type Period = "morning" | "afternoon" | "evening";
export function parsePeriod(text: string): Period | undefined {
  if (/\b(?:morning|subah)\b|सुबह/.test(text)) return "morning";
  if (/\b(?:afternoon|dopahar)\b|दोपहर/.test(text)) return "afternoon";
  if (/\b(?:evening|shaam)\b|शाम/.test(text)) return "evening";
  return undefined;
}
const inPeriod = (t: Time, p: Period) => (p === "morning" ? t < "12:00" : p === "afternoon" ? t >= "12:00" && t < "16:00" : t >= "16:00");

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export function parseDate(text: string): ISODate | undefined {
  if (/day after(?: tomorrow)?|parso|परसों/.test(text)) return addDays(today(), 2);
  if (/\b(?:tomorrow|kal)\b|कल/.test(text)) return addDays(today(), 1);
  if (/\b(?:today|aaj)\b|आज/.test(text)) return today();
  const weekday = DAYS.findIndex((d) => new RegExp(`\\b${d.slice(0, 3)}(?:${d.slice(3)})?\\b`, "i").test(text));
  if (weekday >= 0) return addDays(today(), (weekday - dayOf(today()) + 7) % 7 || 7);
  const m = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/);
  if (!m) return undefined;
  const year = Number(today().slice(0, 4));
  const at = (y: number) => `${y}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return at(year) >= today() ? at(year) : at(year + 1);
}

/** Matches "10", "10 AM", "10:00", "the first one" to one of the offered times. */
export function parseTime(text: string, offered: Time[]): Time | undefined {
  const m = text.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\b/);
  if (m) {
    const [hour, minute] = [Number(m[1]), m[2]];
    const hit = offered.find((t) => {
      const [h, mm] = [Number(t.slice(0, 2)), t.slice(3)];
      const sameHour = m[3] ? h === (hour % 12) + (m[3] === "pm" ? 12 : 0) : h === hour || h % 12 === hour % 12;
      return sameHour && (minute ? mm === minute : true);
    });
    if (hit) return hit;
    return undefined;
  }
  if (/\b(?:first|earlier|former|pehla|pehle)\b|पहला/.test(text) || (offered.length === 1 && YES.test(text))) return offered[0];
  if (/\b(?:second|later|latter|last|doosra|dusra)\b|दूसरा/.test(text)) return offered[1];
  return undefined;
}

export function findDepartment(text: string, departments: Department[]) {
  // Heart, child and skin, in Hindi.
  const spoken = /दिल|हृदय|\bdil\b/.test(text) ? "heart" : /बच्च|\bbachch?[aei]\w*/.test(text) ? "child" : /त्वचा|\btwacha\b/.test(text) ? "skin" : "";
  text = `${text} ${spoken}`;
  return departments.find((d) => d.status === "Active" && d.keywords.some((k) => new RegExp(k.length <= 4 ? `\\b${k}s?\\b` : `\\b${k}`, "i").test(text)));
}

const listTimes = (times: Time[], and: string) => times.map(fmtTime).join(and);
const doctorName = (ctx: ReceptionistContext, a: Appointment) => {
  const d = ctx.doctors.find((x) => x.id === a.doctorId);
  return d ? shortName(d) : "your doctor";
};
const nextVisit = (ctx: ReceptionistContext) =>
  ctx.appointments
    .filter((a) => (a.patientId === ctx.patient.id || a.phone === ctx.patient.phone) && a.date >= today() && (a.status === "Confirmed" || a.status === "Pending"))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];

function faq(text: string, ctx: Ctx, department: Department | undefined, upcoming: Appointment | undefined) {
  const t = ctx.say;
  const branch = ctx.branches.find((b) => ctx.patient.branchId === b.id) ?? ctx.branches[0];
  if (/\b(?:fees?|cost|charges?|price|how much|kitni|kitna)\b|फीस|कितन/.test(text)) {
    const fees = ctx.doctors.filter((d) => d.departmentId === department?.id).map((d) => d.fee);
    if (!department || !fees.length) return t.feeAsk;
    const [low, high] = [Math.min(...fees), Math.max(...fees)];
    return t.fee(department.name, low === high ? inr(low) : t.feeRange(inr(low), inr(high)));
  }
  if (/\b(?:timings?|hours|open|close|closing|khula)\b|समय/.test(text)) return t.hours(branch.name, fmtTime(branch.opensAt), fmtTime(branch.closesAt));
  if (/\b(?:address|where|directions?|location|parking|park|kahan)\b|पता|कहाँ/.test(text)) return t.address(branch.name, branch.address);
  if (/\b(?:my|mera|meri) (?:appointment|booking|visit)\b/.test(text)) return upcoming ? t.myVisit(doctorName(ctx, upcoming), t.at(fmtWeekday(upcoming.date), fmtTime(upcoming.time)), upcoming.id) : t.noVisit;
  return undefined;
}
