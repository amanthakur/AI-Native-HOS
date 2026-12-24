import type { Appointment, Doctor, ISODate, Time } from "@/types";
import { addDays, dayOf, fromMinutes, nowTime, toMinutes, today } from "@/lib/utils/dates";

// The one place that decides which slots exist and which can be booked. The form, the calendar,
// the dashboard board and the AI Receptionist all ask here, so they never disagree.

export type SlotState = "free" | "booked" | "break" | "past";
export type Slot = { time: Time; state: SlotState; appointment?: Appointment };
export type DayState = { open: true } | { open: false; reason: "off" | "leave" | "unavailable"; label: string };

/** Cancelled visits and no-shows give their slot back. */
export const holdsSlot = (a: Appointment) => a.status !== "Cancelled" && a.status !== "No-show";

export function dayState(doctor: Doctor, date: ISODate): DayState {
  const leave = doctor.leaves.find((l) => date >= l.from && date <= l.to);
  if (leave) return { open: false, reason: "leave", label: "On leave" };
  if (doctor.status === "Unavailable") return { open: false, reason: "unavailable", label: "Unavailable" };
  if (!doctor.workingDays.includes(dayOf(date))) return { open: false, reason: "off", label: "Day off" };
  return { open: true };
}

export function slotsFor(doctor: Doctor, date: ISODate, appointments: Appointment[], options: { ignoreId?: string; now?: Date } = {}): Slot[] {
  if (!dayState(doctor, date).open) return [];
  const booked = appointments.filter((a) => a.doctorId === doctor.id && a.date === date && a.id !== options.ignoreId && holdsSlot(a));
  const now = options.now ?? new Date();
  const isToday = date === today();
  const clock = toMinutes(nowTime(now));
  const [from, to, restFrom, restTo] = [doctor.start, doctor.end, doctor.breakStart, doctor.breakEnd].map(toMinutes);
  const slots: Slot[] = [];
  for (let t = from; t + doctor.slotMinutes <= to; t += doctor.slotMinutes) {
    const end = t + doctor.slotMinutes;
    const hit = booked.find((a) => toMinutes(a.time) < end && toMinutes(a.time) + a.duration > t);
    const rest = t < restTo && end > restFrom;
    const past = date < today() || (isToday && t <= clock);
    slots.push({ time: fromMinutes(t), state: hit ? "booked" : rest ? "break" : past ? "past" : "free", appointment: hit });
  }
  return slots;
}

export const freeSlots = (doctor: Doctor, date: ISODate, appointments: Appointment[], options?: { ignoreId?: string; now?: Date }) =>
  slotsFor(doctor, date, appointments, options).filter((s) => s.state === "free");

/** The next free slot from a date on, looking up to `days` ahead. */
export function nextFree(doctor: Doctor, from: ISODate, appointments: Appointment[], days = 14) {
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const [slot] = freeSlots(doctor, date, appointments);
    if (slot) return { date, time: slot.time };
  }
  return undefined;
}

/** Why a slot can't be booked, or undefined when it can. */
export function slotProblem(doctor: Doctor, date: ISODate, time: Time, appointments: Appointment[], ignoreId?: string) {
  const day = dayState(doctor, date);
  if (!day.open) return `${doctor.name} is not available that day (${day.label.toLowerCase()}).`;
  const slot = slotsFor(doctor, date, appointments, { ignoreId }).find((s) => s.time === time);
  if (!slot) return `${doctor.name} has no slot at that time.`;
  if (slot.state === "booked") return "That slot was just taken. Pick another.";
  if (slot.state === "break") return `${doctor.name} is on a break then.`;
  if (slot.state === "past") return "That time has passed.";
  return undefined;
}
