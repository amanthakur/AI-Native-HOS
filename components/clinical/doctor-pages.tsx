"use client";

import { useState } from "react";
import { Button, EmptyState, Switch, toast } from "neev";
import { VisitRows } from "@/components/appointments/visit-rows";
import { DayBoard } from "@/components/dashboard/day-board";
import { Leave, NextDays, Schedule } from "@/components/doctors/doctor-profile";
import { todayStatus } from "@/components/doctors/doctors-page";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Person, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useList, useLookup } from "@/hooks/use-data";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { today } from "@/lib/utils/dates";
import { fmtDate, fmtTime, fmtWeekday, num } from "@/lib/utils/format";
import type { Appointment } from "@/types";
import { NoteForm } from "./patient-clinical";
import { FollowUpRows, TaskRows, useMyTasks } from "./task-pages";

const useMe = () => useLookup("doctors")(useSession()?.user.doctorId);
const NoProfile = () => <div className="page"><EmptyState icon="user" headingLevel={2} title="No doctor profile is linked to this account" description="Ask your administrator to link one in User Management." /></div>;

export function DoctorDashboard() {
  const me = useMe();
  const visits = useList("appointments").filter((a) => a.status !== "Cancelled");
  const patients = useList("patients");
  const patient = useLookup("patients");
  const followUps = useList("followUps").filter((f) => f.doctorId === me?.id && f.status === "Pending");
  const { mine } = useMyTasks();
  const [writing, setWriting] = useState<Appointment | null>(null);
  if (!me) return <NoProfile />;
  const now = visits.filter((a) => a.date === today());
  const waiting = now.filter((a) => a.status === "Checked in");
  const upcoming = visits.filter((a) => a.date >= today() && (a.status === "Confirmed" || a.status === "Pending"));
  const done = now.filter((a) => a.status === "Completed");
  const next = waiting[0] ?? now.filter((a) => a.status === "Confirmed").sort((a, b) => a.time.localeCompare(b.time))[0];
  return (
    <Page title={`Good to see you, ${me.name.split(" ").slice(0, 1)[0]} ${me.name.split(" ").at(-1)}`} description={`${fmtWeekday(today())}. ${fmtTime(me.start)} to ${fmtTime(me.end)}.`}>
      <Kpis items={[
        { label: "Visits today", value: num(now.length), note: next ? `Next at ${fmtTime(next.time)}` : "Nothing left today" },
        { label: "Waiting outside", value: num(waiting.length), note: "Checked in" },
        { label: "Completed today", value: num(done.length) },
        { label: "Follow-ups to arrange", value: num(followUps.length), note: `${followUps.filter((f) => f.dueOn < today()).length} overdue`, tone: followUps.some((f) => f.dueOn < today()) ? "bad" : undefined },
      ]} />
      <Section title="My day" action={<GoTo screen="calendar">Open my calendar</GoTo>}><DayBoard doctors={[me]} /></Section>
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Today’s visits" description="Those who checked in come with a note button" action={<GoTo screen="appointments">All my appointments</GoTo>}>
          <VisitRows visits={now.filter((a) => a.status !== "Completed" && a.status !== "No-show")} detail={(a) => a.reason} empty="No visits left today"
            action={(a) => (a.status === "Checked in" && patient(a.patientId) ? <Button size="sm" variant="primary" onClick={() => setWriting(a)}>Write note</Button> : <StatusBadge status={a.status} />)} />
        </Section>
        <Section title="Clinical tasks" action={<GoTo screen="clinical-tasks">All tasks</GoTo>}><TaskRows tasks={mine.filter((t) => !t.done)} limit={5} empty="Nothing to do" /></Section>
        <Section title="Upcoming consultations"><VisitRows visits={upcoming.filter((a) => a.date > today())} detail={(a) => a.reason} empty="Nothing booked after today" limit={5} /></Section>
        <Section title="Follow-ups"><FollowUpRows items={followUps} limit={5} /></Section>
        <Section title="My patients" action={<GoTo screen="patients">See all {patients.length}</GoTo>}>
          <ul className="rows">{patients.slice(0, 5).map((p) => <li key={p.id}><GoTo plain className="min-w-0 flex-1 text-ink no-underline" screen="patient-profile" params={{ id: p.id }}><Person name={p.name} detail={`${p.age}, ${p.gender}`} /></GoTo></li>)}</ul>
        </Section>
        <Section title="My availability" action={<GoTo screen="my-availability">Change</GoTo>}>
          <ul className="rows">
            <li><span className="flex-1">Today</span><StatusBadge status={todayStatus(me)} /></li>
            <li><span className="flex-1">Hours</span><span className="num text-ink-2">{fmtTime(me.start)} to {fmtTime(me.end)}</span></li>
            <li><span className="flex-1">Next leave</span><span className="text-ink-2">{me.leaves.filter((l) => l.to >= today()).map((l) => fmtDate(l.from))[0] ?? "None planned"}</span></li>
          </ul>
        </Section>
      </div>
      {writing && patient(writing.patientId) && <NoteForm patient={patient(writing.patientId)!} doctorId={me.id} visit={writing} onClose={() => setWriting(null)} />}
    </Page>
  );
}

export function AvailabilityPage() {
  const me = useMe();
  if (!me) return <NoProfile />;
  const on = me.status === "Available";
  return (
    <Page title="Availability" description="The front desk and the AI Receptionist book only inside these hours." actions={<Switch label="Taking bookings" checked={on} onCheckedChange={(yes) => { void api.doctors.update(me.id, { status: yes ? "Available" : "Unavailable" }); toast(yes ? "Patients can book you again" : "Nobody can book you now", { description: yes ? undefined : "Visits already booked stay." }); }} />}>
      <NextDays doctor={me} />
      <Schedule doctor={me} />
      <Leave doctor={me} />
    </Page>
  );
}
