import type { ActivityAction, Conversation, Message } from "@/types";
import { phrases } from "@/lib/ai/phrases";
import { isUrgent, respond, type ReceptionistAction } from "@/lib/ai/receptionist";
import { api, system } from "@/lib/api";
import { fmtTime, fmtWeekday } from "@/lib/utils/format";
import { allBookings, hospitalData } from "@/lib/api/scoped";
import { myName } from "@/store/session";
import { deskIsOpen } from "@/lib/hours";
import { isKind } from "@/lib/utils/kind";
import { notify } from "./notify";
import { bookAppointment, cancelAppointment, rescheduleAppointment } from "./appointments";

const get = (id: string) => hospitalData().conversations.find((c) => c.id === id)!;
let counter = 0;
const message = (m: Omit<Message, "id" | "at">): Message => ({ ...m, id: `MSG-${Date.now()}-${++counter}`, at: new Date().toISOString() });
const push = (id: string, messages: Message[], patch: Partial<Conversation> = {}, by: typeof api = api) => by.conversations.update(id, { ...patch, messages: [...get(id).messages, ...messages] });
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A staff reply. It goes nowhere: delivery ticks are played back for the demo. */
export async function sendReply(id: string, text: string) {
  const m = message({ from: "human", author: myName(), text, status: "sent" });
  await push(id, [m], { status: "Open", unread: 0 });
  const mark = (status: Message["status"]) => api.conversations.update(id, { messages: get(id).messages.map((x) => (x.id === m.id ? { ...x, status } : x)) });
  setTimeout(() => void mark("delivered"), 700);
  setTimeout(() => void mark("read"), 2200);
}

export const addNote = (id: string, text: string) => push(id, [message({ from: "note", author: myName(), text })]);
export const takeOver = (id: string) => push(id, [message({ from: "system", text: `${myName()} took over from the AI Receptionist` })], { handler: "human", assignee: myName(), status: "Open", unread: 0 });
export const returnToAi = (id: string) => push(id, [message({ from: "system", text: `${myName()} returned this conversation to the AI Receptionist` })], { handler: "ai", assignee: undefined, handoffReason: undefined, status: "Open", memory: { step: "idle" } });
export const assignTo = (id: string, name: string) => push(id, [message({ from: "system", text: `Assigned to ${name}` })], { handler: "human", assignee: name });
export const setStatus = (id: string, status: Conversation["status"]) => push(id, [message({ from: "system", text: status === "Resolved" ? `${myName()} marked this as resolved` : `${myName()} reopened this conversation` })], { status, unread: 0 });

/** Plays a message from the patient. When the AI Receptionist is in charge, it answers and acts. */
export async function patientSays(id: string, text: string) {
  const c = get(id);
  await push(id, [message({ from: "patient", text })], { status: c.status === "Resolved" ? "Open" : c.status, unread: c.handler === "human" ? c.unread + 1 : 0 }, system);
  const { agents, doctors, departments, branches, settings, appointments: known } = hospitalData();
  // The engine needs every booking to find free slots, and this patient's own by name.
  const appointments = [...allBookings().filter((a) => a.patientId !== c.patientId), ...known.filter((a) => a.patientId === c.patientId)];
  const agent = agents.find((a) => isKind(a.id, "AG-1"));
  if (get(id).handler !== "ai" || !agent?.enabled) return;
  // Emergencies are always answered. Everything else can wait for the desk, if the hospital prefers that.
  if (!settings.ai.afterHours && !deskIsOpen(settings.hours) && !isUrgent(text)) {
    await push(id, [message({ from: "system", text: "Outside working hours. This chat is waiting for the front desk." })], { status: "Pending" }, system);
    return;
  }

  await pause(900);
  let reply = respond(text, get(id).memory ?? { step: "idle" }, { doctors, departments, appointments, branches, settings, patient: { id: c.patientId, phone: c.phone, branchId: c.branchId } });
  // With the Appointment Agent paused, nothing may change the calendar. A person finishes the booking.
  if (reply.action && reply.action.kind !== "handoff" && !agents.find((a) => isKind(a.id, "AG-2"))?.enabled)
    reply = { ...reply, text: phrases(reply.memory.lang ?? "en", settings.ai.tone).person, action: { kind: "handoff", reason: "Appointment Agent is paused" } };
  // Someone may have taken over while it was thinking.
  if (get(id).handler !== "ai") return;

  let done: Awaited<ReturnType<typeof perform>> | undefined;
  try {
    done = reply.action && (await perform(reply.action, get(id)));
  } catch {
    await push(id, [message({ from: "ai", text: phrases(reply.memory.lang ?? "en", settings.ai.tone).taken, status: "read" })], { memory: { step: "idle" } }, system);
    return;
  }
  const body = typeof reply.text === "function" ? reply.text(done?.reference ?? "") : reply.text;
  const handed = reply.action?.kind === "handoff";
  await push(
    id,
    [message({ from: "ai", text: body, status: "read" }), ...(handed ? [message({ from: "system", text: "AI Receptionist handed this conversation to the front desk" })] : [])],
    { memory: reply.memory, ...(handed && { handler: "human", status: "Human handoff", handoffReason: reply.action?.kind === "handoff" ? reply.action.reason : undefined, unread: 1 }), ...(done?.reference && { appointmentId: done.reference }) },
    system,
  );
  // The reply is out. Logging it must not keep the patient waiting.
  void system.agents.update(agent.id, { completed: agent.completed + 1, lastActivityAt: new Date().toISOString() });
  if (done)
    void system.activities.create({
      agentId: agent.id, branchId: c.branchId, at: new Date().toISOString(), title: done.title, channel: "WhatsApp", request: text, interpretation: reply.interpretation,
      actions: done.actions, result: done.result, outcome: "Success", approval: "Not required", conversationId: id, appointmentId: done.reference,
    });
}

async function perform(action: ReceptionistAction, c: Conversation): Promise<{ reference?: string; title: string; result: string; actions: ActivityAction[] }> {
  const { doctors, patients, appointments, settings, agents } = hospitalData();
  const asks = agents.some((a) => (isKind(a.id, "AG-1") || isKind(a.id, "AG-2")) && a.requireApproval);
  if (action.kind === "handoff") {
    notify("handoff", { title: "A patient needs a person", body: `${c.name}: ${action.reason.toLowerCase()}.`, tone: "danger", link: { screen: "conversations", params: { id: c.id } } });
    return { title: `Handed ${c.name} to the front desk`, result: "The conversation is with the front desk.", actions: [{ label: "Stopped automatic replies", ok: true }, { label: "Alerted the front desk", detail: action.reason, ok: true }] };
  }
  if (action.kind === "cancel") {
    await cancelAppointment(action.appointmentId, "Cancelled by the patient on WhatsApp", system);
    return { reference: action.appointmentId, title: `Cancelled ${action.appointmentId} for ${c.name}`, result: "The slot is open for other patients.", actions: [{ label: "Asked the patient to confirm", ok: true }, { label: "Cancelled the visit and freed the slot", ok: true }] };
  }
  const doctor = doctors.find((d) => d.id === action.doctorId)!;
  const when = `${fmtWeekday(action.date)} at ${fmtTime(action.time)}`;
  if (action.kind === "reschedule") {
    await rescheduleAppointment(action.appointmentId, action.doctorId, action.date, action.time, system);
    return { reference: action.appointmentId, title: `Moved ${c.name}’s visit with ${doctor.name}`, result: `Appointment ${action.appointmentId} is now on ${when}.`, actions: [{ label: "Checked free slots", ok: true }, { label: "Moved the appointment", detail: when, ok: true }] };
  }
  const p = patients.find((x) => x.id === c.patientId) ?? appointments.find((x) => x.phone === c.phone);
  const a = await bookAppointment({
    patientId: c.patientId, patientName: c.name, phone: c.phone, age: p?.age ?? 30, gender: p?.gender ?? "Other", doctorId: action.doctorId, date: action.date, time: action.time,
    type: "In-person", reason: "Booked on WhatsApp", source: "AI Agent", status: settings.appointments.autoConfirm && !asks ? "Confirmed" : "Pending",
  }, system);
  return { reference: a.id, title: `Booked ${c.name} with ${doctor.name}`, result: `Appointment ${a.id} created for ${when}.`, actions: [{ label: "Checked free slots", ok: true }, { label: "Reserved the slot", detail: `${doctor.name}, ${when}`, ok: true }, { label: "Sent the booking reference", detail: a.id, ok: true }] };
}
