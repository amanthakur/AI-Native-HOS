"use client";

import { useState } from "react";
import { Button, DatePicker, EmptyState, RelativeTime, Tag, toast } from "neev";
import { VisitRows } from "@/components/appointments/visit-rows";
import { DayBoard } from "@/components/dashboard/day-board";
import { DoctorCard, todayStatus } from "@/components/doctors/doctors-page";
import { toOptions } from "@/components/ui/form";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Person, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect } from "@/components/ui/toolbar";
import { useBranchList, useBusy, useList } from "@/hooks/use-data";
import { useCan, useGo } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { dayState, freeSlots } from "@/lib/scheduling";
import { checkIn } from "@/lib/services/clinical";
import { addDays, today } from "@/lib/utils/dates";
import { fmtTime, fmtWeekday, num, plural } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { Appointment } from "@/types";

export function CheckInButton({ visit }: { visit: Appointment }) {
  const undo = useCan()("appointments.edit");
  return <Button size="sm" onClick={async () => { await checkIn(visit); toast.success(`${visit.patientName} is checked in`, undo ? { action: { label: "Undo", onClick: () => void api.appointments.update(visit.id, { status: "Confirmed", checkedInAt: undefined }) } } : undefined); }}>Check in</Button>;
}

/** Patients in the waiting room, longest wait first. */
export function WaitingList({ visits }: { visits: Appointment[] }) {
  const open = useUi((s) => s.open);
  const list = visits.filter((a) => a.status === "Checked in").sort((a, b) => (a.checkedInAt ?? "").localeCompare(b.checkedInAt ?? ""));
  if (!list.length) return <div className="panel"><EmptyState icon="users" title="The waiting room is empty" /></div>;
  return <ul className="rows">{list.map((a) => <li key={a.id}><button type="button" className="records__open min-w-0 flex-1" onClick={() => open({ kind: "view-appointment", id: a.id })}><Person name={a.patientName} detail={`Visit at ${fmtTime(a.time)}`} /></button><span className="quiet">{a.checkedInAt ? <>Arrived <RelativeTime date={a.checkedInAt} locale="en-IN" /></> : "Arrived"}</span></li>)}</ul>;
}

/** Chats the AI Receptionist handed over. */
export function HandoffQueue({ limit = 5 }: { limit?: number }) {
  const go = useGo();
  const list = useBranchList("conversations").filter((c) => c.status === "Human handoff");
  if (!list.length) return <div className="panel"><EmptyState icon="chat" title="Nobody is waiting for a person" /></div>;
  return (
    <ul className="rows">
      {list.slice(0, limit).map((c) => (
        <li key={c.id} className="flex-wrap">
          <span className="min-w-0 flex-[1_1_9rem]"><Person name={c.name} detail={c.assignee ? `With ${c.assignee}` : "Not assigned"} /></span>
          <Tag tone={/chest|emergency|crisis/i.test(c.handoffReason ?? "") ? "danger" : "warning"}>{c.handoffReason}</Tag>
          <Button size="sm" onClick={() => go("conversations", { id: c.id })}>Open chat</Button>
        </li>
      ))}
    </ul>
  );
}

export function ReceptionDashboard() {
  const can = useCan();
  const open = useUi((s) => s.open);
  const all = useBranchList("appointments");
  const patients = useBranchList("patients");
  const doctors = useBranchList("doctors");
  const busy = useBusy();
  const handoffs = useBranchList("conversations").filter((c) => c.status === "Human handoff").length;
  const now = all.filter((a) => a.date === today());
  const arrived = now.filter((a) => a.status === "Checked in" || a.status === "Completed");
  const pending = all.filter((a) => a.status === "Pending" && a.date >= today());
  const expected = now.filter((a) => a.status === "Confirmed");
  const free = doctors.filter((d) => dayState(d, today()).open && freeSlots(d, today(), busy).length);
  const recent = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  return (
    <Page title="Front desk" description={`${fmtWeekday(today())}. ${plural(free.length, "doctor")} with free slots today.`} actions={<>{can("patients.create") && <Button icon="user" onClick={() => open({ kind: "register-patient" })}>Register patient</Button>}{can("appointments.create") && <Button variant="primary" icon="plus" onClick={() => open({ kind: "new-appointment" })}>Book appointment</Button>}</>}>
      <Kpis columns={6} items={[
        { label: "Appointments today", value: num(now.filter((a) => a.status !== "Cancelled").length) },
        { label: "Waiting", value: num(now.filter((a) => a.status === "Checked in").length), note: "In the waiting room" },
        { label: "Checked in today", value: num(arrived.length), note: `${expected.length} still expected` },
        { label: "To confirm", value: num(pending.length), tone: pending.length ? "bad" : undefined, note: pending.length ? "Call or message them" : "None" },
        { label: "New patients today", value: num(patients.filter((p) => p.registeredOn === today()).length) },
        { label: "AI handoffs", value: num(handoffs), note: handoffs ? "Need a person" : "None" },
      ]} />
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Expected today" action={<GoTo screen="appointments">All appointments</GoTo>}><VisitRows visits={expected} empty="Everyone has arrived" icon="check-circle" action={(a) => can("patients.check_in") && <CheckInButton visit={a} />} /></Section>
        <Section title="Waiting room"><WaitingList visits={now} /></Section>
        <Section title="Waiting for a person" description="Handed over by the AI Receptionist" action={<GoTo screen="conversations">Open inbox</GoTo>}><HandoffQueue /></Section>
        <Section title="To confirm"><VisitRows visits={pending} empty="Nothing to confirm" icon="check-circle" limit={5} action={(a) => can("appointments.edit") && <Button size="sm" onClick={() => { void api.appointments.update(a.id, { status: "Confirmed" }); toast.success(`Confirmed ${a.patientName}`); }}>Confirm</Button>} /></Section>
      </div>
      <Section title="Free slots now" description="Press a free slot to book it." action={<GoTo screen="doctor-availability">All doctors</GoTo>}><DayBoard doctors={free.slice(0, 5)} /></Section>
      <Section title="Just booked"><ul className="rows">{recent.map((a) => <li key={a.id}><button type="button" className="records__open min-w-0 flex-1" onClick={() => open({ kind: "view-appointment", id: a.id })}><Person name={a.patientName} detail={`${fmtWeekday(a.date)} at ${fmtTime(a.time)}, through ${a.source}`} /></button><span className="quiet"><RelativeTime date={a.createdAt} locale="en-IN" /></span></li>)}</ul></Section>
    </Page>
  );
}

export function DoctorAvailabilityPage() {
  const doctors = useBranchList("doctors");
  const departments = useList("departments");
  const [date, setDate] = useState(today);
  const [dep, setDep] = useState("");
  const shown = doctors.filter((d) => !dep || d.departmentId === dep).sort((a, b) => Number(dayState(b, date).open) - Number(dayState(a, date).open));
  return (
    <Page title="Doctor Availability" description="Press a free slot to book it. Only an administrator or the doctor changes working hours.">
      <div className="grid gap-4">
        <div className="toolbar">
          <div className="w-44"><DatePicker locale="en-IN" weekStartsOn={1} aria-label="Date" value={date} min={today()} max={addDays(today(), 60)} onChange={(d) => d && setDate(d)} /></div>
          <Button variant="ghost" disabled={date === today()} onClick={() => setDate(today())}>Today</Button>
          <Button variant="ghost" onClick={() => setDate(addDays(date, 1))}>Next day</Button>
          <FilterSelect label="Department" all="All departments" value={dep} onChange={setDep} options={toOptions(departments)} />
        </div>
        {shown.length ? <DayBoard doctors={shown} date={date} /> : <div className="panel"><EmptyState icon="search" title="No doctor in that department at this branch" /></div>}
      </div>
      <Section title="Next free slot"><ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3">{shown.map((d) => <li key={d.id}><DoctorCard doctor={d} /></li>)}</ul></Section>
    </Page>
  );
}

/** Who is in today, for a dashboard. */
export function DoctorsToday({ limit = 8 }: { limit?: number }) {
  const doctors = useBranchList("doctors");
  const busy = useBusy();
  const branches = useList("branches");
  const rows = [...doctors].sort((a, b) => Number(dayState(b, today()).open) - Number(dayState(a, today()).open)).slice(0, limit);
  return <ul className="rows">{rows.map((d) => <li key={d.id}><span className="min-w-0 flex-1"><Person name={d.name} detail={`${d.specialization}, ${branches.find((b) => b.id === d.branchId)?.city}`} /></span>{dayState(d, today()).open && <span className="quiet num">{freeSlots(d, today(), busy).length} free</span>}<StatusBadge status={todayStatus(d)} /></li>)}</ul>;
}
