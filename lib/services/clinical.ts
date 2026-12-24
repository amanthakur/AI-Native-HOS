import type { Appointment, ConsultationNote, Doctor, Patient, Vitals } from "@/types";
import { api, audit, system } from "@/lib/api";
import { hospitalData } from "@/lib/api/scoped";
import { myName } from "@/store/session";

export async function checkIn(a: Appointment) {
  await api.appointments.update(a.id, { status: "Checked in", checkedInAt: new Date().toISOString() });
}
export const saveVitals = (v: Omit<Vitals, "id" | "at" | "by">) => api.vitals.create({ ...v, at: new Date().toISOString(), by: myName() });

/** Saves the note, plans the follow-up, and closes the visit if it was open. */
export async function saveNote(input: Pick<ConsultationNote, "patientId" | "text" | "medicines"> & { followUpOn?: string; followUpFor?: string }, doctorId: string, visit?: Appointment) {
  const { followUpFor, ...note } = input;
  await api.notes.create({ ...note, doctorId, appointmentId: visit?.id, at: new Date().toISOString() });
  if (input.followUpOn) await api.followUps.create({ patientId: input.patientId, doctorId, dueOn: input.followUpOn, reason: followUpFor || "Follow-up visit", status: "Pending" });
  if (visit && visit.status !== "Completed") await api.appointments.update(visit.id, { status: "Completed" });
}

/** Lets another doctor open one patient's record, or stops it. Logged by ID, without the name. */
export async function shareRecord(p: Patient, d: Doctor, on: boolean) {
  await api.patients.update(p.id, { sharedWith: on ? [...(p.sharedWith ?? []), d.id] : p.sharedWith?.filter((x) => x !== d.id) });
  void audit(on ? `Shared a record with ${d.id}` : `Stopped sharing a record with ${d.id}`, p.id, "Access");
}

/** The nurse who looks after a patient. */
export const assignNurse = (p: Patient, nurseId: string | undefined) => api.patients.update(p.id, { nurseId });

/** A message from the patient portal goes to the same inbox as WhatsApp. A person answers it. */
export async function portalMessage(patient: Patient, text: string) {
  const at = new Date().toISOString();
  const message = { id: `MSG-${Date.now()}`, from: "patient" as const, text, at };
  const chat = hospitalData().conversations.find((c) => c.patientId === patient.id);
  if (chat) return system.conversations.update(chat.id, { messages: [...chat.messages, message], unread: chat.unread + 1, status: chat.status === "Resolved" ? "Pending" : chat.status, handler: "human", handoffReason: chat.handoffReason ?? "Message from the patient portal" });
  await api.conversations.create({ patientId: patient.id, name: patient.name, phone: patient.phone, branchId: patient.branchId, status: "Pending", handler: "human", handoffReason: "Message from the patient portal", unread: 1, messages: [message], memory: { step: "idle" } });
}
