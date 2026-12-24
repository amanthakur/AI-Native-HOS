import type { Appointment, AppointmentStatus, BookingSource, Doctor, ISODate, Patient, Time } from "@/types";
import { addDays, financialYear, nowTime, toMinutes } from "@/lib/utils/dates";
import { dayState } from "@/lib/scheduling";
import { seeded } from "./random";

const REASONS: Record<string, string[]> = {
  "DEP-1": ["Fever since two days", "Diabetes follow-up", "Annual health check", "Medical certificate"],
  "DEP-2": ["Blood pressure review", "Follow-up after ECG", "First visit, referred by GP"],
  "DEP-3": ["Knee pain on stairs", "Plaster review", "Back pain, first visit"],
  "DEP-4": ["Vaccination, second dose", "Growth check", "Cough and cold"],
  "DEP-5": ["Antenatal check, 20 weeks", "Routine check", "Follow-up visit"],
  "DEP-6": ["Skin rash, first visit", "Acne follow-up", "Hair fall"],
  "DEP-7": ["Ear pain", "Sinus follow-up", "Hearing test"],
  "DEP-8": ["Headache follow-up", "First visit, referred by GP", "EEG report review"],
};

/** Days from today, and how many visits on each. Adds up to 50. */
const PLAN: [offset: number, count: number][] = [[1, 9], [0, 22], [2, 3], [3, 3], [4, 2], [5, 2], [-1, 3], [-2, 2], [-3, 2], [-4, 2]];

export function seedAppointments(today: ISODate, now: Date, doctors: Doctor[], patients: Patient[]): Appointment[] {
  const r = seeded(77);
  const year = financialYear(today);
  const clock = toMinutes(nowTime(now));
  const list: Appointment[] = [];
  const used = new Set<string>();

  const add = (patient: Patient, doctor: Doctor, date: ISODate, time: Time, source: BookingSource, status: AppointmentStatus, reason: string, type: Appointment["type"] = "In-person") => {
    used.add(patient.id);
    const n = list.length + 1;
    list.push({
      id: `HOS-${year}-${String(n).padStart(3, "0")}`,
      patientId: patient.id, patientName: patient.name, phone: patient.phone, age: patient.age, gender: patient.gender,
      departmentId: doctor.departmentId, doctorId: doctor.id, branchId: doctor.branchId,
      date, time, duration: doctor.slotMinutes, type, reason, source, status,
      cancelReason: status === "Cancelled" ? r.pick(["Patient is travelling", "Booked elsewhere", "Feeling better"]) : undefined,
      createdAt: new Date(now.getTime() - (n * 37 + 20) * 60_000).toISOString(),
    });
  };

  for (const [offset, count] of PLAN) {
    const date = addDays(today, offset);
    for (let k = 0; k < count; k++) {
      // The booking made in the first sample conversation.
      if (offset === 1 && k === 0) {
        add(patients[0], doctors[2], date, "10:00", "AI Agent", "Confirmed", "First visit, cardiology");
        continue;
      }
      const open = doctors.filter((d) => dayState(d, date).open);
      const doctor = open[(k * 4 + r.int(0, 2)) % open.length];
      const time = pickTime(doctor, date, list, r);
      const candidates = patients.filter((p) => !used.has(p.id) && p.branchId === doctor.branchId && (doctor.departmentId === "DEP-4") === p.age < 16 && (doctor.departmentId !== "DEP-5" || p.gender === "Female"));
      const patient = candidates[0] ?? patients.find((p) => !used.has(p.id))!;
      const past = offset < 0 || (offset === 0 && toMinutes(time) + doctor.slotMinutes < clock);
      const soon = offset === 0 && !past && toMinutes(time) - clock < 45;
      const status: AppointmentStatus = past
        ? (k % 7 === 3 ? "No-show" : k % 9 === 5 ? "Cancelled" : "Completed")
        : soon ? "Checked in"
        : k % 8 === 5 ? "Cancelled" : k % 4 === 2 ? "Pending" : "Confirmed";
      const source = (["AI Agent", "WhatsApp", "Reception", "AI Agent", "Website", "AI Agent", "Reception"] as const)[(k + offset + 8) % 7];
      add(patient, doctor, date, time, source, status, r.pick(REASONS[doctor.departmentId]), r.chance(0.18) ? "Online" : "In-person");
    }
  }
  return list;
}

function pickTime(doctor: Doctor, date: ISODate, list: Appointment[], r: ReturnType<typeof seeded>): Time {
  const taken = new Set(list.filter((a) => a.doctorId === doctor.id && a.date === date).map((a) => a.time));
  const [from, to, restFrom, restTo] = [doctor.start, doctor.end, doctor.breakStart, doctor.breakEnd].map(toMinutes);
  const times: Time[] = [];
  for (let t = from; t + doctor.slotMinutes <= to; t += doctor.slotMinutes) {
    const label = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
    if (!(t < restTo && t + doctor.slotMinutes > restFrom) && !taken.has(label)) times.push(label);
  }
  return r.pick(times);
}
