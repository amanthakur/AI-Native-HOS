"use client";

import { Button, Drawer, SectionMessage, toast, type IconSource } from "neev";
import { useCan, useGo, useLink } from "@/hooks/use-session";
import { Facts, Person, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useList, useLookup, useSettings } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { fmtDateTime, fmtTime, fmtWeekday, inr } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { Appointment, AppointmentStatus } from "@/types";

const NEXT: Partial<Record<AppointmentStatus, [label: string, to: AppointmentStatus, icon: IconSource][]>> = {
  Pending: [["Confirm", "Confirmed", "check"]],
  Confirmed: [["Check in", "Checked in", "check"], ["Mark no-show", "No-show", "close"]],
  "Checked in": [["Complete visit", "Completed", "check"]],
  Cancelled: [],
};

export function AppointmentDrawer({ appointment: a, onClose }: { appointment: Appointment; onClose: () => void }) {
  const goTo = useGo();
  const link = useLink();
  const can = useCan();
  const open = useUi((s) => s.open);
  const doctor = useLookup("doctors")(a.doctorId);
  const department = useLookup("departments")(a.departmentId);
  const branch = useLookup("branches")(a.branchId);
  const chat = useList("conversations").find((c) => c.appointmentId === a.id || c.patientId === a.patientId);
  const settings = useSettings();
  const reminder = settings.whatsapp.reminders ? `${settings.appointments.reminderHours} hours before${settings.whatsapp.status === "Connected" ? "" : ", once WhatsApp is set up"}` : "Off in settings";
  const active = a.status === "Pending" || a.status === "Confirmed";
  const go = (...to: Parameters<typeof goTo>) => { onClose(); goTo(...to); };
  const next = NEXT[a.status]?.filter(([, to]) => can("appointments.edit") || (to === "Checked in" && can("patients.check_in")));

  const setStatus = async (status: AppointmentStatus) => {
    const before = a.status;
    await api.appointments.update(a.id, status === "Checked in" ? { status, checkedInAt: new Date().toISOString() } : { status });
    toast.success(`${a.patientName}: ${status.toLowerCase()}`, { action: { label: "Undo", onClick: () => void api.appointments.update(a.id, { status: before }) } });
  };

  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={a.id}
      description={`${fmtWeekday(a.date)} at ${fmtTime(a.time)}, ${a.duration} minutes`}
      footer={
        <div className="flex flex-wrap gap-2">
          {next?.map(([label, to, icon], i) => <Button key={to} variant={i === 0 ? "primary" : "secondary"} icon={icon} onClick={() => setStatus(to)}>{label}</Button>)}
          {active && can("appointments.reschedule") && <Button onClick={() => open({ kind: "reschedule-appointment", id: a.id })}>Reschedule</Button>}
          {can("appointments.edit") && <Button variant="ghost" onClick={() => open({ kind: "edit-appointment", id: a.id })}>Edit</Button>}
          {active && can("appointments.cancel") && <Button variant="ghost" className="text-danger" onClick={() => open({ kind: "cancel-appointment", id: a.id })}>Cancel visit</Button>}
        </div>
      }
    >
      <div className="grid gap-6">
        <div className="flex items-center justify-between gap-3">
          <Person name={a.patientName} detail={`${a.age}, ${a.gender} · ${a.phone}`} />
          <StatusBadge status={a.status} />
        </div>
        {a.cancelReason && a.status === "Cancelled" && <SectionMessage tone="info" title="Why it was cancelled">{a.cancelReason}</SectionMessage>}
        <Facts items={[
          ["Doctor", doctor?.name], ["Department", department?.name], ["Branch", branch?.name], ["Type", a.type], ["Consultation fee", doctor && inr(doctor.fee)],
          ["Booked through", a.source], ["Booked on", fmtDateTime(a.createdAt)], ["Reason for visit", a.reason], ...(active ? [["Reminder", reminder] as [string, string]] : []),
        ]} />
        <Section title="Related">
          <div className="flex flex-wrap gap-2">
            {link("patient-profile") && <Button size="sm" icon="user" onClick={() => go("patient-profile", { id: a.patientId })}>Patient profile</Button>}
            {chat && link("conversations") && <Button size="sm" icon="chat" onClick={() => go("conversations", { id: chat.id })}>Conversation</Button>}
          </div>
        </Section>
      </div>
    </Drawer>
  );
}
