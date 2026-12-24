"use client";

import { useState } from "react";
import { Button, DatePicker, Dialog, DialogContent, DialogFooter, Field, SectionMessage, Select, Textarea, toast } from "neev";
import { useCan, useSession } from "@/hooks/use-session";
import { useList, useLookup, useSettings } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { dayState } from "@/lib/scheduling";
import { cancelAppointment, rescheduleAppointment } from "@/lib/services/appointments";
import { addDays, today } from "@/lib/utils/dates";
import { fmtTime, fmtWeekday } from "@/lib/utils/format";
import type { Appointment } from "@/types";
import { SlotPicker } from "./slot-picker";

/** Moves a visit, and offers a way back. */
export async function moveVisit(a: Appointment, doctorId: string, date: string, time: string) {
  await rescheduleAppointment(a.id, doctorId, date, time);
  toast.success(`Moved ${a.patientName}`, {
    description: `Now ${fmtWeekday(date)} at ${fmtTime(time)}`,
    action: { label: "Undo", onClick: () => void api.appointments.update(a.id, { doctorId: a.doctorId, departmentId: a.departmentId, branchId: a.branchId, date: a.date, time: a.time, duration: a.duration, status: a.status }) },
  });
}

export function RescheduleDialog({ appointment, onClose }: { appointment: Appointment; onClose: () => void }) {
  const session = useSession();
  const doctors = useList("doctors").filter((d) => session?.scope !== "own-patients" || d.id === session.user.doctorId);
  const settings = useSettings();
  const [doctorId, setDoctor] = useState(appointment.doctorId);
  const [date, setDate] = useState(appointment.date < today() ? today() : appointment.date);
  const [time, setTime] = useState("");
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const doctor = doctors.find((d) => d.id === doctorId);

  const save = async () => {
    if (!time) return setProblem("Choose a new time slot.");
    setBusy(true);
    try {
      await moveVisit(appointment, doctorId, date, time);
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The visit could not be moved.");
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg" title={`Reschedule ${appointment.patientName}`} description={`Now ${fmtWeekday(appointment.date)} at ${fmtTime(appointment.time)}. The current slot is freed when you save.`}>
        <div className="form">
          {problem && <SectionMessage tone="danger" title={problem} />}
          <div className="form__grid">
            <Field label="Doctor">
              <Select value={doctorId} onChange={(e) => { setDoctor(e.target.value); setTime(""); }}>
                {doctors.filter((d) => d.departmentId === appointment.departmentId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label="New date">
              <DatePicker locale="en-IN" weekStartsOn={1} value={date} min={today()} max={addDays(today(), settings.appointments.advanceDays)} isDisabled={(d) => !!doctor && !dayState(doctor, d).open} onChange={(d) => { if (d) setDate(d); setTime(""); }} />
            </Field>
          </div>
          <SlotPicker doctor={doctor} date={date} value={time} onChange={setTime} onDate={(d, t) => { setDate(d); setTime(t); }} ignoreId={appointment.id} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Keep current time</Button>
          <Button variant="primary" loading={busy} onClick={save}>Reschedule</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const REASONS = ["Patient asked to cancel", "Doctor is not available", "Booked by mistake", "Other"];

export function CancelDialog({ appointment, onClose }: { appointment: Appointment; onClose: () => void }) {
  const doctor = useLookup("doctors")(appointment.doctorId);
  const undo = useCan()("appointments.edit");
  const { cancelHours } = useSettings().appointments;
  const [late] = useState(() => { const hours = (new Date(`${appointment.date}T${appointment.time}`).getTime() - Date.now()) / 36e5; return hours > 0 && hours < cancelHours; });
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState("");
  const save = async () => {
    const before = appointment.status;
    onClose();
    await cancelAppointment(appointment.id, reason === "Other" ? note.trim() || "Other" : reason);
    toast(`Cancelled ${appointment.id}`, { description: `${fmtTime(appointment.time)} with ${doctor?.name} is free again.`, action: !undo ? undefined : { label: "Undo", onClick: () => void api.appointments.update(appointment.id, { status: before, cancelReason: undefined }) } });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm" appearance="danger" title="Cancel this appointment?" description={`${appointment.patientName}, ${fmtWeekday(appointment.date)} at ${fmtTime(appointment.time)} with ${doctor?.name}.`}>
        <div className="form">
          {late && <SectionMessage tone="warning" title="Late cancellation">{`It starts in less than ${cancelHours} hours, the limit in your settings.`}</SectionMessage>}
          <Field label="Reason">
            <Select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</Select>
          </Field>
          {reason === "Other" && <Field label="What happened?"><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} /></Field>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Keep appointment</Button>
          <Button variant="danger" onClick={save}>Cancel appointment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
