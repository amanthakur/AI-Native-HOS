"use client";

import { BarList, Button, EmptyState, Icon, StageBars, Table } from "neev";
import { VisitRows } from "@/components/appointments/visit-rows";
import { DoctorsToday, HandoffQueue } from "@/components/reception/reception-pages";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useBranchId, useBranchList, useBusy, useList, useSettings } from "@/hooks/use-data";
import { useCan } from "@/hooks/use-session";
import { isExpiring, stockStatus } from "@/lib/inventory";
import { dayState, freeSlots } from "@/lib/scheduling";
import type { ScreenLink } from "@/lib/routes/registry";
import { addDays, today } from "@/lib/utils/dates";
import { fmtWeekday, num, plural } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { AppointmentStatus } from "@/types";
import { OldDemoNotice, Registrations, Tasks } from "./dashboard-page";

export function OperationsDashboard() {
  const can = useCan();
  const open = useUi((s) => s.open);
  const { name } = useSettings().hospital;
  const all = useBranchList("appointments");
  const doctors = useBranchList("doctors");
  const patients = useBranchList("patients");
  const busy = useBusy();
  const handoffs = useBranchList("conversations").filter((c) => c.status === "Human handoff");
  const now = all.filter((a) => a.date === today());
  const pending = all.filter((a) => a.status === "Pending" && a.date >= today());
  const inToday = doctors.filter((d) => dayState(d, today()).open);
  const count = (s: AppointmentStatus) => now.filter((a) => a.status === s).length;
  const sources = ["Reception", "WhatsApp", "Website", "AI Agent"].map((s) => ({ label: s, value: now.filter((a) => a.source === s).length })).filter((x) => x.value);
  return (
    <Page title="Operations" description={`${name}, ${fmtWeekday(today())}.`} actions={can("appointments.create") && <Button variant="primary" icon="plus" onClick={() => open({ kind: "new-appointment" })}>Book appointment</Button>}>
      <OldDemoNotice />
      <Kpis columns={5} items={[
        { label: "Appointments today", value: num(now.filter((a) => a.status !== "Cancelled").length), note: `${count("Completed")} completed` },
        { label: "Doctors in today", value: `${inToday.length} of ${doctors.length}`, note: `${inToday.filter((d) => freeSlots(d, today(), busy).length).length} with free slots` },
        { label: "New patients this week", value: num(patients.filter((p) => p.registeredOn > addDays(today(), -7)).length) },
        { label: "To confirm", value: num(pending.length) },
        { label: "AI handoffs", value: num(handoffs.length), note: handoffs.length ? "Need a person" : "None", tone: handoffs.length ? "bad" : undefined },
      ]} />
      <Alerts />
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Doctors today" action={<GoTo screen="doctors">All doctors</GoTo>}><DoctorsToday /></Section>
        <div className="grid content-start gap-8">
          <Section title="Reception today" description="Where each of today’s visits stands"><StageBars hideCaption title="Today’s visits" unit="visits" format={num} stages={[{ label: "Expected", value: count("Confirmed") + count("Pending"), color: "var(--nv-chart-3)" }, { label: "Waiting", value: count("Checked in"), color: "var(--nv-chart-2)" }, { label: "Completed", value: count("Completed"), color: "var(--nv-chart-1)" }]} /></Section>
          <Section title="How today’s visits were booked">{sources.length ? <BarList title="Booking source" valueLabel="Visits" format={num} items={sources} /> : <div className="panel"><EmptyState icon="calendar" title="No visits today" /></div>}</Section>
        </div>
        <Section title="AI handoffs" action={<GoTo screen="conversations">Open inbox</GoTo>}><HandoffQueue /></Section>
        <Section title="Pending appointments" action={<GoTo screen="appointments">All appointments</GoTo>}><VisitRows visits={pending} limit={5} empty="Nothing to confirm" icon="check-circle" /></Section>
      </div>
      <BranchActivity />
      <div className="grid gap-8 xl:grid-cols-2"><Tasks /><Registrations /></div>
    </Page>
  );
}

/** What could go wrong today, each with the page that fixes it. */
function Alerts() {
  const staff = useBranchList("staff").filter((s) => s.status === "Active" && s.attendance === "Absent");
  const products = useList("products");
  const agents = useList("agents").filter((a) => a.issue || !a.enabled);
  const out = products.filter((p) => stockStatus(p) === "Out of stock");
  const expiring = products.filter(isExpiring);
  const items: { text: string; detail: string; to: ScreenLink; label: string }[] = [
    ...agents.map((a) => ({ text: `${a.name} ${a.enabled ? "needs attention" : "is paused"}`, detail: a.issue ?? "It does nothing new until someone turns it on.", to: { screen: "agent", params: { id: a.id } } as ScreenLink, label: "Open agent" })),
    ...(staff.length ? [{ text: `${plural(staff.length, "person is", "people are")} absent`, detail: staff.map((s) => `${s.name}, ${s.role.toLowerCase()}`).join(". "), to: { screen: "staff" } as ScreenLink, label: "Open staff" }] : []),
    ...(out.length ? [{ text: `${plural(out.length, "product is", "products are")} out of stock`, detail: out.map((p) => p.name).join(", "), to: { screen: "stock", params: { tab: "alerts" } } as ScreenLink, label: "Open stock" }] : []),
    ...(expiring.length ? [{ text: `${plural(expiring.length, "product expires", "products expire")} soon`, detail: expiring.map((p) => p.name).join(", "), to: { screen: "stock", params: { tab: "alerts" } } as ScreenLink, label: "Open stock" }] : []),
  ];
  return (
    <Section title="Operational alerts">
      {items.length ? <ul className="rows">{items.map((x) => <li key={x.text}><Icon name="alert" className="shrink-0 text-warning" /><span className="grid min-w-0 flex-1">{x.text}<small className="quiet line-clamp-2">{x.detail}</small></span><GoTo screen={x.to.screen} params={x.to.params}>{x.label}</GoTo></li>)}</ul> : <div className="panel"><EmptyState icon="check-circle" title="Nothing needs attention" /></div>}
    </Section>
  );
}

function BranchActivity() {
  const chosen = useBranchId();
  const branches = useList("branches").filter((b) => chosen === "all" || b.id === chosen);
  const [appointments, staff, chats] = [useList("appointments"), useList("staff"), useList("conversations")];
  return (
    <Section title="Branch activity" description="Today">
      <Table label="Branch activity today">
        <thead><tr><th scope="col">Branch</th><th scope="col" data-align="end">Visits</th><th scope="col" data-align="end">Waiting</th><th scope="col" data-align="end" data-hide="sm">Open chats</th><th scope="col" data-align="end" data-hide="sm">Staff in</th><th scope="col">Status</th></tr></thead>
        <tbody>
          {branches.map((b) => {
            const now = appointments.filter((a) => a.branchId === b.id && a.date === today() && a.status !== "Cancelled");
            const team = staff.filter((s) => s.branchId === b.id && s.status === "Active");
            return <tr key={b.id}><td>{b.name}</td><td data-align="end" className="num">{now.length}</td><td data-align="end" className="num">{now.filter((a) => a.status === "Checked in").length}</td><td data-align="end" data-hide="sm" className="num">{chats.filter((c) => c.branchId === b.id && c.status !== "Resolved").length}</td><td data-align="end" data-hide="sm" className="num">{team.filter((s) => s.attendance === "Present" || s.attendance === "Late").length} of {team.length}</td><td><StatusBadge status={b.status} /></td></tr>;
          })}
        </tbody>
      </Table>
    </Section>
  );
}
