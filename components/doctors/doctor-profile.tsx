"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Avatar, Button, EmptyState, Tabs, TabsList, TabsPanel, TabsTrigger, toast, useConfirm } from "neev";
import { useCan, useGo, useSession } from "@/hooks/use-session";
import { AppointmentsTable } from "@/components/appointments/appointments-table";
import { DateField, FormDialog, FormGrid, SchemaForm, TextField } from "@/components/ui/form";
import { Facts, Kpis, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useBusy, useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { dayState, freeSlots, holdsSlot, slotsFor } from "@/lib/scheduling";
import { addDays, today } from "@/lib/utils/dates";
import { fmtDate, fmtTime, fmtWeekday, inr, pct, plural } from "@/lib/utils/format";
import { availabilitySchema, leaveSchema } from "@/lib/validations";
import { useUi } from "@/store/ui";
import type { Doctor } from "@/types";
import { DoctorForm, HoursFields, hoursOf } from "./doctor-form";
import { todayStatus, workdays } from "./doctors-page";

export function DoctorProfile() {
  return <DoctorView doctor={useLookup("doctors")(useSearchParams().get("id") ?? undefined)} />;
}

/** A doctor sees their own profile here, without the parts that belong to administrators. */
export function MyDoctorProfile() {
  return <DoctorView mine doctor={useLookup("doctors")(useSession()?.user.doctorId)} />;
}

function DoctorView({ doctor, mine }: { doctor: Doctor | undefined; mine?: boolean }) {
  const go = useGo();
  const can = useCan();
  const department = useLookup("departments")(doctor?.departmentId);
  const branch = useLookup("branches")(doctor?.branchId);
  const appointments = useBusy();
  const seen = useList("appointments");
  const open = useUi((s) => s.open);
  const [editing, setEditing] = useState(false);

  if (!doctor) return <div className="page"><EmptyState icon="user" headingLevel={2} title="This doctor is not on the list" description="They may have been removed, or the link is wrong." action={<Button variant="primary" onClick={() => go("doctors")}>See all doctors</Button>} /></div>;
  const d = doctor;
  const visits = seen.filter((a) => a.doctorId === d.id);
  const upcoming = visits.filter((a) => a.date >= today() && holdsSlot(a));
  const slots = slotsFor(d, today(), appointments);

  return (
    <div className="page">
      <header className="flex flex-wrap items-center gap-4">
        <Avatar name={d.name.replace("Dr. ", "")} size="xl" decorative />
        <div className="min-w-0 flex-[1_1_15rem]">
          <h1 className="m-0 text-2xl font-medium tracking-tight">{d.name}</h1>
          <p className="m-0 flex flex-wrap items-center gap-x-3 text-ink-2">{d.specialization}, {branch?.name}<StatusBadge status={todayStatus(d)} /></p>
        </div>
        {can("doctors.edit") && <Button icon="edit" onClick={() => setEditing(true)}>Edit</Button>}
        {can("appointments.create") && <Button variant="primary" icon="plus" onClick={() => open({ kind: "new-appointment", defaults: { doctorId: d.id } })}>Book visit</Button>}
      </header>
      <Tabs defaultValue="overview" variant="line">
        <TabsList aria-label="Doctor profile">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="appointments">Appointments</TabsTrigger>
          {can("doctors.manage_schedule") && !mine && <><TabsTrigger value="schedule">Schedule</TabsTrigger><TabsTrigger value="leave">Leave</TabsTrigger></>}
        </TabsList>
        <TabsPanel value="overview" className="grid gap-8 pt-6">
          <Kpis items={[
            { label: "Visits today", value: slots.filter((s) => s.state === "booked").length },
            { label: "Free slots today", value: slots.filter((s) => s.state === "free").length },
            { label: "Upcoming visits", value: upcoming.length },
            { label: "Consultation fee", value: inr(d.fee) },
          ]} />
          <Section title="Details">
            <Facts items={[["Department", department?.name], ["Qualification", d.qualification], ["Experience", plural(d.experience, "year")], ["Languages", d.languages.join(", ")], ["Contact number", d.phone], ["Email", d.email], ["Working days", workdays(d)], ["Consultation hours", `${fmtTime(d.start)} to ${fmtTime(d.end)}`], ["Appointment length", `${d.slotMinutes} minutes`]]} />
          </Section>
          <NextDays doctor={d} />
        </TabsPanel>
        <TabsPanel value="appointments" className="pt-6"><AppointmentsTable rows={visits} newestFirst emptyTitle="No visits yet" /></TabsPanel>
        <TabsPanel value="schedule" className="pt-6">
          <Schedule doctor={d} />
        </TabsPanel>
        <TabsPanel value="leave" className="pt-6"><Leave doctor={d} /></TabsPanel>
      </Tabs>
      {editing && <DoctorForm doctor={d} onClose={() => setEditing(false)} />}
    </div>
  );
}

export function Schedule({ doctor: d }: { doctor: Doctor }) {
  return (
    <Section title="Weekly schedule" description="Booked visits stay where they are when you change the hours.">
      <div className="panel max-w-2xl">
        <SchemaForm key={d.id} stays schema={availabilitySchema} defaults={hoursOf(d)} submitLabel="Save schedule" onSubmit={async (v) => { await api.doctors.update(d.id, { ...v, workingDays: v.workingDays.map(Number), slotMinutes: Number(v.slotMinutes) }); toast.success("Schedule saved"); }}>
          <FormGrid><HoursFields /></FormGrid>
        </SchemaForm>
      </div>
    </Section>
  );
}

export function NextDays({ doctor }: { doctor: Doctor }) {
  const appointments = useBusy();
  return (
    <Section title="Next seven days">
      <ul className="rows">
        {Array.from({ length: 7 }, (_, i) => addDays(today(), i)).map((date) => {
          const day = dayState(doctor, date);
          const all = slotsFor(doctor, date, appointments).filter((s) => s.state !== "break");
          const free = freeSlots(doctor, date, appointments).length;
          const booked = all.filter((s) => s.state === "booked").length;
          return (
            <li key={date}>
              <span className="w-28 shrink-0">{date === today() ? "Today" : fmtWeekday(date)}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-accent-soft" aria-hidden="true"><span className="block h-full bg-[var(--nv-chart-1)]" style={{ width: day.open ? pct(booked, all.length) : 0 }} /></span>
              <span className="num w-36 shrink-0 text-end text-sm text-ink-2">{day.open ? `${booked} booked, ${free} free` : day.label}</span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export function Leave({ doctor }: { doctor: Doctor }) {
  const appointments = useBusy();
  const [adding, setAdding] = useState(false);
  const [confirm, confirmDialog] = useConfirm();
  const save = (leaves: Doctor["leaves"]) => api.doctors.update(doctor.id, { leaves });
  return (
    <Section title="Leave and holidays" description="Slots on these dates cannot be booked, by people or by the AI Receptionist." action={<Button icon="plus" onClick={() => setAdding(true)}>Add leave</Button>}>
      {doctor.leaves.length ? (
        <ul className="rows">
          {[...doctor.leaves].sort((a, b) => a.from.localeCompare(b.from)).map((l) => {
            const hit = appointments.filter((a) => a.doctorId === doctor.id && a.date >= l.from && a.date <= l.to && (a.status === "Confirmed" || a.status === "Pending")).length;
            return (
              <li key={l.id}>
                <span className="grid flex-1"><span>{l.from === l.to ? fmtDate(l.from) : `${fmtDate(l.from)} to ${fmtDate(l.to)}`}</span><small className="quiet">{l.reason}{hit ? `. ${plural(hit, "booked visit needs", "booked visits need")} a new time` : ""}</small></span>
                <Button size="sm" variant="ghost" onClick={async () => { if (await confirm({ title: "Remove this leave?", description: "The dates open for booking again.", confirmLabel: "Remove leave" })) { await save(doctor.leaves.filter((x) => x.id !== l.id)); toast("Leave removed"); } }}>Remove</Button>
              </li>
            );
          })}
        </ul>
      ) : <div className="panel"><EmptyState icon="calendar" title="No leave planned" description="Add leave so nobody books those dates." /></div>}
      <FormDialog open={adding} onClose={() => setAdding(false)} size="md" title="Add leave" schema={leaveSchema} defaults={{ from: today(), to: today(), reason: "" }} submitLabel="Add leave" onSubmit={async (v) => { await save([...doctor.leaves, { ...v, id: `LV-${Date.now()}` }]); toast.success("Leave added", { description: `${doctor.name} cannot be booked on those dates.` }); }}>
        <FormGrid><DateField name="from" label="First day" min={today()} /><DateField name="to" label="Last day" min={today()} /><TextField name="reason" label="Reason" wide /></FormGrid>
      </FormDialog>
      {confirmDialog}
    </Section>
  );
}
