import type { Appointment, BookingMemory, Branch, Department, Doctor, ISODate, Settings, Time } from "@/types";
import { freeSlots } from "@/lib/scheduling";
import { addDays, DAYS, dayOf, toMinutes, today } from "@/lib/utils/dates";
import { fmtTime, fmtWeekday, inr } from "@/lib/utils/format";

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

const EMERGENCY = /chest pain|heart attack|can(?:'|’)?t breathe|cannot breathe|not breathing|breathless|difficulty breathing|unconscious|bleeding (?:a lot|heavily)|heavy bleeding|\bstroke\b|seizure|poison/;
const CRISIS = /suicid|kill myself|end my life|want to die|hurt myself/;
const HUMAN = /\b(?:human|real person|someone|receptionist|front desk|call me|speak to|talk to|complain|refund|charged)\b/;
const MEDICAL = /\b(?:tablets?|medicines?|dose|dosage|prescri\w*|diagnos\w*|symptoms?|treatment|side effects?|test results?|my report|pain|fever|cough|rash)\b/;
const BOOK = /\b(?:book|appointment|appoint|see a|visit|consult\w*|slot|schedule)\b/;
const YES = /^(?:yes|y|yeah|yep|ok|okay|sure|confirm|please do|haan|ha|ji)\b/;
const NO = /^(?:no|nope|don(?:'|’)?t|nahi)\b/;

const reset: BookingMemory = { step: "idle" };
const shortName = (d: Doctor) => `Dr. ${d.name.split(" ").at(-1)}`;

export function respond(input: string, memory: BookingMemory, ctx: ReceptionistContext): Reply {
  const text = input.trim().toLowerCase();

  // Safety comes first, whatever the conversation was about.
  if (CRISIS.test(text))
    return handoff("Possible crisis", "I’m really glad you wrote. Please call 112 now if anyone is in danger. You can also call Tele-MANAS on 14416, free, at any hour. I am asking a person here to reply right away.", "The message suggests someone may be at risk. A person must take over at once.");
  if (EMERGENCY.test(text))
    return handoff("Possible emergency", "This may be an emergency. Please call 112, or 108 for an ambulance, or come to our emergency desk now. I can’t give medical advice, so I am alerting our front desk.", "Possible emergency. Gave the emergency numbers and stopped automatic replies.");
  if (HUMAN.test(text)) return handoff("Asked for a person", "Of course. I am passing you to our front desk. They will reply here.", "The patient needs a person.");

  const upcoming = nextVisit(ctx);

  if (memory.step === "cancel" && memory.appointmentId) {
    if (YES.test(text)) return { text: (ref) => `Appointment ${ref} is cancelled. Would you like to book another time?`, memory: reset, action: { kind: "cancel", appointmentId: memory.appointmentId }, interpretation: "The patient confirmed the cancellation." };
    if (NO.test(text)) return say("No problem, your appointment stays as it is. Anything else I can help with?", reset, "The patient kept the appointment.");
  }
  if (/\bcancel\b/.test(text)) {
    if (!upcoming) return say("I can’t find an upcoming appointment for this number. Would you like to book one?", reset, "Asked to cancel, but has no upcoming visit.");
    return say(`You have an appointment with ${doctorName(ctx, upcoming)} on ${fmtWeekday(upcoming.date)} at ${fmtTime(upcoming.time)}. Shall I cancel it? Please reply yes or no.`, { step: "cancel", appointmentId: upcoming.id }, `Wants to cancel ${upcoming.id}. Asked to confirm first.`);
  }
  if (/\b(?:resched\w*|postpone|move|change|shift|prepone)\b/.test(text) && upcoming && !MEDICAL.test(text)) {
    const next: BookingMemory = { step: "date", departmentId: upcoming.departmentId, doctorId: upcoming.doctorId, rescheduleId: upcoming.id };
    if (parseDate(text)) return offer(text, next, ctx, `Move ${upcoming.id}.`);
    return say(`Your visit with ${doctorName(ctx, upcoming)} is on ${fmtWeekday(upcoming.date)} at ${fmtTime(upcoming.time)}. Which day would suit you better?`, next, `Wants to move ${upcoming.id}. Asked for a day.`);
  }

  const department = findDepartment(text, ctx.departments);

  if (memory.step === "slot" && memory.date && memory.doctorId && memory.offered) {
    const time = parseTime(text, memory.offered);
    if (time) return reserve(time, memory, ctx);
    if (parseDate(text) || parsePeriod(text)) return offer(text, memory, ctx, "Asked for other times.");
  }

  // Questions about health are never answered, only turned into a visit.
  if (MEDICAL.test(text) && !BOOK.test(text))
    return say(department ? `I can’t give medical advice, but our ${department.name} doctors can help. Would you prefer an appointment today or tomorrow?` : "I can’t give medical advice, but a doctor can help. Which department would you like, or shall I book General Medicine?", department ? { step: "date", departmentId: department.id } : { step: "department" }, "A health question. The agent does not advise, so it offered a visit.");

  const answer = faq(text, ctx, department, upcoming);
  if (answer) return say(answer, memory.step === "slot" || memory.step === "date" ? memory : reset, "A question about the hospital or an existing booking.");

  if (memory.step === "department" && (department || YES.test(text) || /general/.test(text))) {
    const chosen = department ?? ctx.departments[0];
    return startDate(text, chosen, ctx);
  }
  if (department) return startDate(text, department, ctx);
  if ((memory.step === "date" || memory.step === "slot") && (parseDate(text) || parsePeriod(text))) return offer(text, memory, ctx, "Gave a preferred time.");
  if (BOOK.test(text)) return say("Certainly. Which department would you like? For example Cardiology, Paediatrics or General Medicine.", { step: "department" }, "New booking. Asked for the department.");
  if (/^(?:hi|hello|hey|namaste|namaskar|good (?:morning|afternoon|evening))\b/.test(text)) return say(ctx.settings.ai.greeting, reset, "A greeting.");
  if (/\b(?:thanks|thank you|dhanyavaad|shukriya|great|bye)\b/.test(text) || (memory.step === "idle" && NO.test(text))) return say("You’re welcome. Message us here any time.", reset, "The conversation is finished.");

  const misses = (memory.misses ?? 0) + 1;
  if (misses > ctx.settings.ai.handoffAfter) return handoff("Could not understand the request", "I’m not sure I understood that, so I am passing you to our front desk. They will reply here.", `Did not understand ${misses} messages in a row.`);
  const again = memory.step === "slot" && memory.offered ? `Please pick one of these times: ${listTimes(memory.offered)}.` : memory.step === "date" ? "Which day would you like? For example today, tomorrow or Monday." : memory.step === "department" ? "Which department would you like? For example Cardiology or Paediatrics." : "I can book, move or cancel an appointment, or tell you our timings and fees. What would you like to do?";
  return say(again, { ...memory, misses }, "Not understood. Asked again.");
}

/* ---------- Steps ---------- */

const say = (text: string, memory: BookingMemory, interpretation: string): Reply => ({ text, memory: { misses: 0, ...memory }, interpretation });
const handoff = (reason: string, text: string, interpretation: string): Reply => ({ text, memory: reset, action: { kind: "handoff", reason }, interpretation });

function startDate(text: string, department: Department, ctx: ReceptionistContext): Reply {
  const memory: BookingMemory = { step: "date", departmentId: department.id };
  if (parseDate(text)) return offer(text, memory, ctx, `New booking. Department: ${department.name}.`);
  return say("Certainly. Would you prefer an appointment today or tomorrow?", memory, `New booking. Department: ${department.name}. Asked for a day.`);
}

function offer(text: string, memory: BookingMemory, ctx: ReceptionistContext, why: string): Reply {
  const wanted = parseDate(text) ?? memory.date ?? addDays(today(), 1);
  const period = parsePeriod(text);
  const limit = addDays(today(), ctx.settings.appointments.advanceDays);
  if (wanted > limit) return say(`We book up to ${ctx.settings.appointments.advanceDays} days ahead. Please pick a day before ${fmtWeekday(limit)}.`, { ...memory, step: "date" }, `${why} The day is too far ahead.`);

  const doctors = memory.rescheduleId
    ? ctx.doctors.filter((d) => d.id === memory.doctorId)
    : ctx.doctors.filter((d) => d.departmentId === memory.departmentId).sort((a, b) => Number(b.branchId === ctx.patient.branchId) - Number(a.branchId === ctx.patient.branchId));

  for (let i = 0; i < 14; i++) {
    const date = addDays(wanted, i);
    for (const strict of period ? [true, false] : [false]) {
      for (const doctor of doctors) {
        const times = freeSlots(doctor, date, ctx.appointments, { ignoreId: memory.rescheduleId }).map((s) => s.time).filter((t) => !strict || inPeriod(t, period!));
        if (!times.length) continue;
        const second = times.find((t) => toMinutes(t) >= toMinutes(times[0]) + 60) ?? times[1];
        const offered = second ? [times[0], second] : [times[0]];
        const branch = ctx.branches.find((b) => b.id === doctor.branchId);
        const place = doctor.branchId === ctx.patient.branchId || !branch ? "" : ` at ${branch.name}`;
        const missed = i > 0 ? `There is nothing free on ${fmtWeekday(wanted)}. ` : period && !strict ? `There is nothing free in the ${period}. ` : "";
        const day = i > 0 ? ` on ${fmtWeekday(date)}` : "";
        const question = offered.length > 1 ? "Which slot would you prefer?" : "Shall I book it?";
        return say(`${missed}${shortName(doctor)} is available${place}${day} at ${listTimes(offered)}. ${question}`, { ...memory, step: "slot", doctorId: doctor.id, date, offered }, `${why} Preferred time: ${fmtWeekday(wanted)}${period ? `, ${period}` : ""}.`);
      }
    }
  }
  return handoff("No free slots", "I can’t find a free slot in the next two weeks. I am passing you to our front desk so they can help.", `${why} No free slot in 14 days.`);
}

function reserve(time: Time, memory: BookingMemory, ctx: ReceptionistContext): Reply {
  const [doctorId, date] = [memory.doctorId!, memory.date!];
  const moving = memory.rescheduleId;
  const doctor = ctx.doctors.find((d) => d.id === doctorId)!;
  return {
    memory: reset,
    interpretation: `Picked ${fmtTime(time)} on ${fmtWeekday(date)} with ${doctor.name}.`,
    action: moving ? { kind: "reschedule", appointmentId: moving, doctorId, date, time } : { kind: "book", doctorId, date, time },
    text: (ref) => (moving ? `Done. Appointment ${ref} is now on ${fmtWeekday(date)} at ${fmtTime(time)}.` : `Your appointment request is confirmed. Your booking reference is ${ref}.`),
  };
}

/* ---------- Reading the message ---------- */

type Period = "morning" | "afternoon" | "evening";
export function parsePeriod(text: string): Period | undefined {
  if (/\b(?:morning|subah)\b/.test(text)) return "morning";
  if (/\b(?:afternoon|dopahar)\b/.test(text)) return "afternoon";
  if (/\b(?:evening|shaam)\b/.test(text)) return "evening";
  return undefined;
}
const inPeriod = (t: Time, p: Period) => (p === "morning" ? t < "12:00" : p === "afternoon" ? t >= "12:00" && t < "16:00" : t >= "16:00");

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export function parseDate(text: string): ISODate | undefined {
  if (/day after(?: tomorrow)?|parso/.test(text)) return addDays(today(), 2);
  if (/\b(?:tomorrow|kal)\b/.test(text)) return addDays(today(), 1);
  if (/\b(?:today|aaj)\b/.test(text)) return today();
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
  if (/\b(?:first|earlier|former)\b/.test(text) || (offered.length === 1 && YES.test(text))) return offered[0];
  if (/\b(?:second|later|latter|last)\b/.test(text)) return offered[1];
  return undefined;
}

export function findDepartment(text: string, departments: Department[]) {
  return departments.find((d) => d.status === "Active" && d.keywords.some((k) => new RegExp(k.length <= 4 ? `\\b${k}s?\\b` : `\\b${k}`, "i").test(text)));
}

const listTimes = (times: Time[]) => times.map(fmtTime).join(" and ");
const doctorName = (ctx: ReceptionistContext, a: Appointment) => {
  const d = ctx.doctors.find((x) => x.id === a.doctorId);
  return d ? shortName(d) : "your doctor";
};
const nextVisit = (ctx: ReceptionistContext) =>
  ctx.appointments
    .filter((a) => (a.patientId === ctx.patient.id || a.phone === ctx.patient.phone) && a.date >= today() && (a.status === "Confirmed" || a.status === "Pending"))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];

function faq(text: string, ctx: ReceptionistContext, department: Department | undefined, upcoming: Appointment | undefined) {
  const branch = ctx.branches.find((b) => ctx.patient.branchId === b.id) ?? ctx.branches[0];
  if (/\b(?:fees?|cost|charges?|price|how much|kitni|kitna)\b/.test(text)) {
    const fees = ctx.doctors.filter((d) => d.departmentId === department?.id).map((d) => d.fee);
    if (fees.length) {
      const [low, high] = [Math.min(...fees), Math.max(...fees)];
      return `A ${department!.name} consultation is ${low === high ? inr(low) : `${inr(low)} to ${inr(high)}, depending on the doctor`}. Would you like to book one?`;
    }
    return "Consultations start at ₹600 and depend on the department. Which department are you asking about?";
  }
  if (/\b(?:timings?|hours|open|close|closing)\b/.test(text)) return `${branch.name} is open from ${fmtTime(branch.opensAt)} to ${fmtTime(branch.closesAt)}. The emergency desk is open at all hours.`;
  if (/\b(?:address|where|directions?|location|parking|park)\b/.test(text)) return `${branch.name} is at ${branch.address}. There is patient parking at the main gate.`;
  if (/\bmy (?:appointment|booking|visit)\b/.test(text)) return upcoming ? `You are booked with ${doctorName(ctx, upcoming)} on ${fmtWeekday(upcoming.date)} at ${fmtTime(upcoming.time)}. Your reference is ${upcoming.id}.` : "I can’t find an upcoming appointment for this number. Would you like to book one?";
  return undefined;
}
