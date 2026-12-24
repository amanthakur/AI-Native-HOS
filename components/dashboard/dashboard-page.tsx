"use client";

import { useMemo, useState } from "react";
import { ActivityFeed, BarChart, Button, Checkbox, EmptyState, LineChart, RelativeTime, SectionMessage, SegmentedControl, Table, toast } from "neev";
import { Home } from "@/components/home/home";
import { useCan, useGo } from "@/hooks/use-session";
import { GoTo } from "@/components/ui/go-to";
import { isKind } from "@/lib/utils/kind";
import { AppointmentsTable } from "@/components/appointments/appointments-table";
import { Kpis, Page, Person, Section, type Kpi } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import type { ScreenLink } from "@/lib/routes/registry";
import { usePeriod } from "@/components/ui/period";
import { useBranchId, useBranchList, useBusy, useHistory, useList, useSettings } from "@/hooks/use-data";
import { before, sum, useDays, within, type DayTotals, type Range } from "@/hooks/use-totals";
import { api } from "@/lib/api";
import { dayState, freeSlots } from "@/lib/scheduling";
import { addDays, daysBetween, toISO, today } from "@/lib/utils/dates";
import { fmtDate, fmtDay, fmtWeekday, inr, num, pct } from "@/lib/utils/format";
import { resetDemo, useDb } from "@/store/db";
import { useUi } from "@/store/ui";
import { DayBoard } from "./day-board";

const PERIOD_LABEL = { today: "today", week: "this week", month: "this month", custom: "in this range" };
const COMPARE = { week: "the days before", month: "the days before", custom: "the days before" };

export function DashboardPage() {
  const open = useUi((s) => s.open);
  const { period, range, control } = usePeriod();
  const days = useDays();
  const now = within(days, range);
  const last = within(days, before(range));
  const patients = useBranchList("patients");
  const doctors = useBranchList("doctors");
  const busy = useBusy();
  const { name } = useSettings().hospital;
  const can = useCan();
  const available = doctors.filter((d) => dayState(d, today()).open && freeSlots(d, today(), busy).length > 0).length;
  const when = PERIOD_LABEL[period];

  const diff = (key: Parameters<typeof sum>[1], goodUp = true, money = false): Pick<Kpi, "note" | "tone"> => {
    const d = sum(now, key) - sum(last, key);
    // Today is not over, so it is not judged against a whole day.
    if (period === "today") return { note: `${money ? inr(sum(last, key)) : num(sum(last, key))} in all yesterday` };
    if (!d) return { note: `Same as ${COMPARE[period]}` };
    return { note: `${money ? inr(Math.abs(d)) : num(Math.abs(d))} ${d > 0 ? "more" : "fewer"} than ${COMPARE[period]}`.replace("fewer", money ? "less" : "fewer"), tone: d > 0 === goodUp ? "good" : "bad" };
  };
  const booked = sum(now, "booked");
  const trend = (key: Parameters<typeof sum>[1]) => within(days, { from: addDays(today(), -13), to: today() }).map((d) => d[key]);

  if (!doctors.length && !patients.length) return <FirstSteps name={name} />;
  return (
    <Home actions={can("appointments.create") && <Button variant="primary" icon="plus" onClick={() => open({ kind: "new-appointment" })}>Book appointment</Button>}>
      <OldDemoNotice />
      <div className="grid gap-4">
        {control}
        <Kpis items={[
          { label: `Appointments ${when}`, value: num(booked), trend: trend("booked"), ...diff("booked") },
          { label: "Confirmed", value: num(sum(now, "completed")), note: `${pct(sum(now, "completed"), booked)} of bookings`, hint: "Includes visits that are checked in or completed." },
          { label: "Pending", value: num(sum(now, "pending")), note: "Waiting for confirmation" },
          { label: "Cancelled", value: num(sum(now, "cancelled")), trend: trend("cancelled"), ...diff("cancelled", false) },
          { label: "Registered patients", value: num(patients.length), note: `${patients.filter((p) => p.registeredOn >= range.from && p.registeredOn <= range.to).length} new ${when}` },
          { label: "Available doctors", value: `${available} of ${doctors.length}`, note: "With free slots today" },
          ...(can("reports.finance") ? [{ label: `Revenue ${when}`, value: inr(sum(now, "revenue")), trend: trend("revenue"), ...diff("revenue", true, true) }] : []),
          { label: "Booked by AI", value: num(sum(now, "aiBooked")), trend: trend("aiBooked"), note: `${pct(sum(now, "aiBooked"), booked)} of bookings` },
        ]} />
      </div>

      <Section title="Today’s slots" description="Press a free slot to book it." action={<GoTo screen="calendar">Open calendar</GoTo>}>
        <Board />
      </Section>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Trends days={days} to={range.to} from={daysBetween(range.from, range.to) < 13 ? addDays(range.to, -13) : range.from} />
        <ByDepartment days={now} when={when} />
      </div>

      <Branches range={range} when={when} />

      <Visits />

      <div className="grid gap-8 lg:grid-cols-2 xl:grid-cols-3">
        <Tasks />
        <Registrations />
        <Receptionist />
      </div>
      <WeeklyVisits days={days} />
      <p className="m-0"><GoTo screen="analytics">Open hospital analytics</GoTo></p>
    </Home>
  );
}

/** A hospital that was just added has nothing to chart yet, so it gets the order to set things up in. */
function FirstSteps({ name }: { name: string }) {
  const [departments, staff, agents] = [useList("departments"), useList("staff"), useList("agents")];
  const { status } = useSettings().whatsapp;
  const steps: { title: string; detail: string; done: boolean; screen: ScreenLink["screen"]; params?: ScreenLink["params"] }[] = [
    { title: "Add departments", detail: "With their usual fee", done: departments.length > 0, screen: "departments" },
    { title: "Add doctors", detail: "Their hours decide which slots can be booked", done: false, screen: "doctors" },
    { title: "Add staff and invite users", detail: "Give each person a role", done: staff.length > 0, screen: "users" },
    { title: "Set up WhatsApp", detail: "Simulated in this demo", done: status === "Connected", screen: "settings", params: { section: "whatsapp" } },
    { title: "Turn on the AI Receptionist", detail: "Once there are doctors to book", done: agents.some((a) => a.enabled), screen: "receptionist" },
  ];
  return (
    <Page title={name} description="Welcome. Five steps and this hospital can take bookings." narrow>
      <ol className="rows">
        {steps.map((s, i) => <li key={s.title}><span className="num w-6 text-ink-3">{i + 1}</span><span className="grid flex-1"><strong className="font-medium">{s.title}</strong><small className="quiet">{s.detail}</small></span>{s.done ? <StatusBadge status="Done" /> : <GoTo screen={s.screen} params={s.params}>Open</GoTo>}</li>)}
      </ol>
    </Page>
  );
}

/** Dates in the demo are placed around the day it was made. After midnight, offer fresh ones. */
export function OldDemoNotice() {
  const madeOn = useDb((s) => s.seededOn);
  if (madeOn >= today()) return null;
  return (
    <SectionMessage tone="info" title={`This demo was set up on ${fmtDate(madeOn)}`} actions={[{ label: "Reset to today", onClick: () => { resetDemo(); toast.success("Demo reset to today"); } }]}>
      Its bookings are placed around that day. Resetting brings them up to date and removes the records you added.
    </SectionMessage>
  );
}

export function Board() {
  const doctors = useBranchList("doctors");
  const [all, setAll] = useState(false);
  const inFirst = useMemo(() => [...doctors].sort((a, b) => Number(dayState(b, today()).open) - Number(dayState(a, today()).open)), [doctors]);
  return (
    <div className="grid justify-items-start gap-2">
      <div className="w-full"><DayBoard doctors={all ? inFirst : inFirst.slice(0, 6)} /></div>
      {doctors.length > 6 && <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${doctors.length} doctors`}</Button>}
    </div>
  );
}

function Trends({ days, from, to }: { days: DayTotals[]; from: string; to: string }) {
  const data = within(days, { from, to }).map((d) => ({ day: fmtDay(d.date), booked: d.booked, cancelled: d.cancelled }));
  return (
    <Section title="Appointment trend" description={`${fmtDay(from)} to ${fmtDay(to)}`}>
      <LineChart data={data} x="day" title="Appointments booked and cancelled each day" series={[{ key: "booked", label: "Booked" }, { key: "cancelled", label: "Cancelled", color: "var(--nv-chart-2)" }]} hideCaption area height={240} format={num} />
    </Section>
  );
}

function ByDepartment({ days, when }: { days: DayTotals[]; when: string }) {
  const departments = useList("departments");
  const data = departments.map((d) => ({ department: d.name, visits: days.reduce((n, x) => n + (x.byDepartment[d.id] ?? 0), 0) })).sort((a, b) => b.visits - a.visits);
  return (
    <Section title="Appointments by department" description={when[0].toUpperCase() + when.slice(1)}>
      <BarChart data={data} x="department" series={[{ key: "visits", label: "Appointments" }]} title="Appointments by department" hideCaption layout="horizontal" height={272} format={num} />
    </Section>
  );
}

/** Each branch side by side. It ignores the branch chosen in the top bar only when that is "all". */
function Branches({ range, when }: { range: Range; when: string }) {
  const history = useHistory();
  const branches = useList("branches");
  const appointments = useList("appointments");
  const invoices = useList("invoices");
  const doctors = useList("doctors");
  const [patients, chosen] = [useList("patients"), useBranchId()];
  const money = useCan()("reports.finance");
  const live = range.to === today();
  const rows = branches.filter((b) => chosen === "all" || b.id === chosen).map((b) => {
    const past = history.filter((d) => d.branchId === b.id && d.date >= range.from && d.date <= range.to);
    const now = live ? appointments.filter((a) => a.branchId === b.id && a.date === today()) : [];
    const paid = live ? invoices.filter((i) => i.branchId === b.id).flatMap((i) => i.payments).filter((p) => toISO(new Date(p.at)) === today()) : [];
    return {
      id: b.id, name: b.name, doctors: doctors.filter((d) => d.branchId === b.id).length, patients: patients.filter((p) => p.branchId === b.id).length,
      booked: past.reduce((n, d) => n + d.booked, 0) + now.length, ai: past.reduce((n, d) => n + d.aiBooked, 0) + now.filter((a) => a.source === "AI Agent").length, revenue: past.reduce((n, d) => n + d.revenue, 0) + paid.reduce((n, p) => n + p.amount, 0),
    };
  });
  return (
    <Section title="Branch performance" description={when[0].toUpperCase() + when.slice(1)}>
      <Table label="Branch performance">
        <thead><tr><th scope="col">Branch</th><th scope="col" data-align="end">Appointments</th><th scope="col" data-align="end">By AI</th>{money && <th scope="col" data-align="end">Revenue</th>}<th scope="col" data-align="end" data-hide="sm">Doctors</th><th scope="col" data-align="end" data-hide="sm">Patients</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td>{r.name}</td><td data-align="end" className="num">{num(r.booked)}</td><td data-align="end" className="num">{pct(r.ai, r.booked)}</td>{money && <td data-align="end" className="num">{inr(r.revenue)}</td>}<td data-align="end" data-hide="sm" className="num">{r.doctors}</td><td data-align="end" data-hide="sm" className="num">{r.patients}</td></tr>)}</tbody>
      </Table>
    </Section>
  );
}

function WeeklyVisits({ days }: { days: DayTotals[] }) {
  const data = within(days, { from: addDays(today(), -6), to: today() }).map((d) => ({ day: d.date === today() ? "Today" : fmtWeekday(d.date), visits: d.booked - d.cancelled - d.noShow }));
  return (
    <Section title="Patient visits this week" description="Seven days to today, without cancellations and no-shows">
      <BarChart data={data} x="day" series={[{ key: "visits", label: "Visits" }]} highlight="Today" title="Patient visits in the last seven days" hideCaption height={200} format={num} />
    </Section>
  );
}

function Visits() {
  const all = useBranchList("appointments");
  const [view, setView] = useState("next");
  const next = all.filter((a) => a.date >= today() && a.status !== "Cancelled" && a.status !== "Completed" && a.status !== "No-show");
  const recent = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
  return (
    <Section
      title="Appointments"
      action={<span className="flex flex-wrap items-center gap-x-4 gap-y-2"><SegmentedControl size="sm" label="Which appointments" value={view} onValueChange={setView} options={[{ value: "next", label: "Next" }, { value: "recent", label: "Recently booked" }]} /><GoTo screen="appointments">See all</GoTo></span>}
    >
      <AppointmentsTable key={view} rows={view === "next" ? next : recent} order={view === "recent" ? "booked" : "soonest"} pageSize={6} emptyTitle="Nothing booked from today" />
    </Section>
  );
}

export function Tasks() {
  const go = useGo();
  const branchId = useBranchId();
  const tasks = useList("tasks").filter((t) => branchId === "all" || !t.branchId || t.branchId === branchId);
  const left = tasks.filter((t) => !t.done).length;
  return (
    <Section title="Pending tasks" description={left ? `${left} to do` : "All done"}>
      <ul className="rows">
        {[...tasks].sort((a, b) => Number(a.done) - Number(b.done)).map((t) => (
          <li key={t.id}>
            <Checkbox aria-label={`Done: ${t.title}`} checked={t.done} onChange={(e) => void api.tasks.update(t.id, { done: e.target.checked })} />
            <button type="button" className="records__open grid min-w-0 flex-1" onClick={() => go(t.link.screen, t.link.params)}>
              <span className={t.done ? "text-ink-3 line-through" : ""}>{t.title}</span>
              <small className="quiet">{t.detail}</small>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Registrations() {
  const patients = useBranchList("patients");
  const recent = [...patients].sort((a, b) => b.registeredOn.localeCompare(a.registeredOn) || b.id.localeCompare(a.id)).slice(0, 5);
  return (
    <Section title="New patients" action={<GoTo screen="patients">See all</GoTo>}>
      <ul className="rows">
        {recent.map((p) => (
          <li key={p.id}>
            <GoTo plain screen="patient-profile" params={{ id: p.id }} className="min-w-0 flex-1 text-ink no-underline"><Person name={p.name} detail={`${p.age}, ${p.gender} · by ${p.registeredVia}`} /></GoTo>
            <span className="quiet num">{p.registeredOn === today() ? "Today" : fmtDay(p.registeredOn)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Receptionist() {
  const open = useUi((s) => s.open);
  const items = useBranchList("activities").filter((a) => isKind(a.agentId, "AG-1") || isKind(a.agentId, "AG-2")).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  return (
    <Section title="AI Receptionist" description="What it did last" action={<GoTo screen="receptionist">Open</GoTo>}>
      {items.length ? (
        <ActivityFeed label="AI Receptionist activity" items={items.map((a) => ({ id: a.id, icon: "spark", action: <button type="button" className="records__open hover:underline" onClick={() => open({ kind: "activity", id: a.id })}>{a.title}</button>, time: <RelativeTime date={a.at} locale="en-IN" /> }))} />
      ) : <EmptyState icon="spark" title="Nothing at this branch yet" />}
    </Section>
  );
}
