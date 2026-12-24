import type { Appointment, Gender, ISODate, Time } from "@/types";
import { api } from "@/lib/api";
import { holdsSlot, slotProblem } from "@/lib/scheduling";
import { today } from "@/lib/utils/dates";
import { fmtTime, fmtWeekday } from "@/lib/utils/format";
import { allBookings, hospitalData } from "@/lib/api/scoped";
import { notify } from "./notify";

export type BookingInput = {
  patientId?: string;
  patientName: string;
  phone: string;
  age: number;
  gender: Gender;
  doctorId: string;
  date: ISODate;
  time: Time;
  type: Appointment["type"];
  reason: string;
  source: Appointment["source"];
  status: Appointment["status"];
};

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function check(doctorId: string, date: ISODate, time: Time, ignoreId?: string) {
  const { doctors } = hospitalData();
  const appointments = allBookings();
  const doctor = doctors.find((d) => d.id === doctorId);
  if (!doctor) throw new Error("Choose a doctor.");
  const problem = slotProblem(doctor, date, time, appointments, ignoreId);
  if (problem) throw new Error(problem);
  return doctor;
}

/** Books a visit, and registers the patient when the name and number are new. The AI Receptionist passes `system`, since it is not the signed-in person. */
export async function bookAppointment(input: BookingInput, by: typeof api = api): Promise<Appointment> {
  const doctor = check(input.doctorId, input.date, input.time);
  const { patients } = hospitalData();
  const patient =
    patients.find((p) => p.id === input.patientId) ??
    patients.find((p) => p.phone === input.phone && sameName(p.name, input.patientName)) ??
    (await by.patients.create({
      name: input.patientName.trim(), phone: input.phone, age: input.age, gender: input.gender, bloodGroup: "Not recorded", address: "", city: "",
      branchId: doctor.branchId, registeredOn: today(), registeredVia: input.source === "WhatsApp" || input.source === "AI Agent" ? "WhatsApp" : input.source === "Website" ? "Website" : "Reception",
      emergencyContact: { name: "", relation: "", phone: "" }, conditions: [], allergies: [], medications: [], documents: [],
    }));
  const saved = await by.appointments.create({
    ...input, patientId: patient.id, departmentId: doctor.departmentId, branchId: doctor.branchId, duration: doctor.slotMinutes, createdAt: new Date().toISOString(),
  });
  notify("newBooking", { title: `New booking: ${saved.patientName}`, body: `${doctor.name}, ${fmtWeekday(saved.date)} at ${fmtTime(saved.time)}.`, tone: "info", link: { screen: "appointments" } });
  return saved;
}

/** Saves an edit. Checks the slot when the doctor or time changed, or when a cancelled visit comes back. */
export async function editAppointment(id: string, input: BookingInput) {
  const before = hospitalData().appointments.find((a) => a.id === id);
  if (!before) return;
  const moved = before.doctorId !== input.doctorId || before.date !== input.date || before.time !== input.time || (!holdsSlot(before) && holdsSlot({ ...before, status: input.status }));
  const doctor = moved ? check(input.doctorId, input.date, input.time, id) : undefined;
  await api.appointments.update(id, {
    ...input, patientId: before.patientId,
    ...(doctor && { departmentId: doctor.departmentId, branchId: doctor.branchId, duration: doctor.slotMinutes }),
  });
}

export async function rescheduleAppointment(id: string, doctorId: string, date: ISODate, time: Time, by: typeof api = api) {
  const doctor = check(doctorId, date, time, id);
  await by.appointments.update(id, { doctorId, date, time, departmentId: doctor.departmentId, branchId: doctor.branchId, duration: doctor.slotMinutes, status: "Confirmed" });
}

export async function cancelAppointment(id: string, cancelReason: string, by: typeof api = api) {
  const a = hospitalData().appointments.find((x) => x.id === id);
  await by.appointments.update(id, { status: "Cancelled", cancelReason });
  if (a) notify("cancelled", { title: `Cancelled: ${a.patientName}`, body: `${fmtWeekday(a.date)} at ${fmtTime(a.time)} is free again.`, tone: "neutral", link: { screen: "appointments" } });
}
