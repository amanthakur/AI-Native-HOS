"use client";

import { useMemo, useState, type ReactNode } from "react";
import { AreaChart, BarChart, BarList, Button, DatePicker, LineChart, SegmentedControl, Table, toast } from "neev";
import { useCan } from "@/hooks/use-session";
import { Kpis, Page, Section, type Kpi } from "@/components/ui/layout";
import { useBranchList, useList } from "@/hooks/use-data";
import { before, sum, useDays, within, type DayTotals, type Range } from "@/hooks/use-totals";
import { sampleUtilization } from "@/lib/mock-data/history";
import { downloadCsv } from "@/lib/utils/csv";
import { addDays, daysBetween, startOfWeek, today } from "@/lib/utils/dates";
import { fmtDay, inr, inrShort, num, pct } from "@/lib/utils/format";

const SPANS = { "7": "7 days", "30": "30 days", "90": "90 days", custom: "Custom" };
type Row = Record<string, string | number>;
const rate = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
const percent = (n: number) => `${n}%`;

/** One point for each day, or for each week once days would crowd the chart. */
function points(days: DayTotals[]) {
  if (days.length <= 45) return days.map((d) => ({ label: fmtDay(d.date), days: [d] }));
  const weeks = new Map<string, DayTotals[]>();
  for (const d of days) weeks.set(startOfWeek(d.date), [...(weeks.get(startOfWeek(d.date)) ?? []), d]);
  return [...weeks].map(([w, list]) => ({ label: fmtDay(w), days: list }));
}

export function AnalyticsPage() {
  const can = useCan();
  const money = can("reports.finance");
  const all = useDays();
  const [span, setSpan] = useState<string>("30");
  const [custom, setCustom] = useState<Range>(() => ({ from: addDays(today(), -59), to: today() }));
  const range = span === "custom" ? custom : { from: addDays(today(), 1 - Number(span)), to: today() };
  const now = within(all, range);
  const last = within(all, before(range));
  const length = daysBetween(range.from, range.to) + 1;
  const comparable = last.length === length;
  const p = points(now);
  const unit = p.length === now.length ? "each day" : "each week";

  const change = (a: number, b: number, goodUp = true): Pick<Kpi, "note" | "tone"> => {
    if (!comparable || !b) return {};
    const d = Math.round(((a - b) / b) * 100);
    return d ? { note: `${Math.abs(d)}% ${d > 0 ? "up" : "down"} on the ${length} days before`, tone: d > 0 === goodUp ? "good" : "bad" } : { note: "No change" };
  };
  const cancelNow = rate(sum(now, "cancelled"), sum(now, "booked"));
  const convNow = rate(sum(now, "aiBooked"), sum(now, "aiEnquiries"));

  const trend = p.map((x) => ({ date: x.label, booked: sum(x.days, "booked"), completed: sum(x.days, "completed") }));
  const income = p.map((x) => ({ date: x.label, revenue: sum(x.days, "revenue") }));
  const cancels = p.map((x) => ({ date: x.label, rate: rate(sum(x.days, "cancelled"), sum(x.days, "booked")) }));
  const conversion = p.map((x) => ({ date: x.label, rate: rate(sum(x.days, "aiBooked"), sum(x.days, "aiEnquiries")) }));
  const chats = p.map((x) => ({ date: x.label, conversations: sum(x.days, "conversations") }));

  return (
    <Page
      title="Analytics & Reports"
      description="Sample totals up to yesterday, plus today’s live demo records."
      actions={can("reports.export") && <Button icon="download" onClick={() => { downloadCsv(`report-${range.from}-to-${range.to}.csv`, now.map((d) => ({ Date: d.date, Booked: d.booked, Completed: d.completed, Cancelled: d.cancelled, "No-show": d.noShow, "Booked by AI": d.aiBooked, Conversations: d.conversations, ...(money && { Revenue: d.revenue }) }))); toast.success("Report exported", { description: `${length} days, as a CSV file` }); }}>Export report</Button>}
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl label="Dates" value={span} onValueChange={setSpan} options={Object.entries(SPANS).map(([value, label]) => ({ value, label }))} />
          {span === "custom" && <div className="flex items-center gap-2"><div className="w-40"><DatePicker locale="en-IN" value={custom.from} min={addDays(today(), -180)} max={custom.to} onChange={(d) => d && setCustom((c) => ({ ...c, from: d }))} /></div><span className="quiet">to</span><div className="w-40"><DatePicker locale="en-IN" value={custom.to} min={custom.from} max={today()} onChange={(d) => d && setCustom((c) => ({ ...c, to: d }))} /></div></div>}
        </div>
        <Kpis items={[
          { label: "Appointments", value: num(sum(now, "booked")), ...change(sum(now, "booked"), sum(last, "booked")) },
          ...(money ? [{ label: "Revenue", value: inr(sum(now, "revenue")), ...change(sum(now, "revenue"), sum(last, "revenue")) }] : [{ label: "Conversations", value: num(sum(now, "conversations")), ...change(sum(now, "conversations"), sum(last, "conversations")) }]),
          { label: "Cancellation rate", value: percent(cancelNow), ...change(cancelNow, rate(sum(last, "cancelled"), sum(last, "booked")), false) },
          { label: "AI booking conversion", value: percent(convNow), hint: "Of the patients who asked the AI about a visit, how many booked.", ...change(convNow, rate(sum(last, "aiBooked"), sum(last, "aiEnquiries"))) },
        ]} />
      </div>
      <div className="grid gap-x-10 gap-y-12 xl:grid-cols-2">
        <Chart title="Appointment trend" description={`Booked and completed, ${unit}`} file="appointments" rows={trend}><LineChart data={trend} x="date" title="Appointments" hideCaption area height={240} format={num} series={[{ key: "booked", label: "Booked" }, { key: "completed", label: "Completed", color: "var(--nv-chart-2)" }]} /></Chart>
        {money && <Chart title="Revenue" description={`Money received, ${unit}`} file="revenue" rows={income}><Amounts data={income} title="Revenue" height={264} format={inr} formatAxis={inrShort} series={[{ key: "revenue", label: "Revenue" }]} /></Chart>}
        <Chart title="Cancellation rate" description={`Share of bookings cancelled, ${unit}`} file="cancellations" rows={cancels}><LineChart data={cancels} x="date" title="Cancellation rate" hideCaption height={240} format={percent} series={[{ key: "rate", label: "Cancelled" }]} /></Chart>
        <Chart title="AI booking conversion" description={`Enquiries the AI turned into bookings, ${unit}`} file="ai-conversion" rows={conversion}><LineChart data={conversion} x="date" title="AI booking conversion" hideCaption area height={240} format={percent} series={[{ key: "rate", label: "Booked" }]} /></Chart>
        <Chart title="WhatsApp conversations" description={`Chats, ${unit}`} file="whatsapp" rows={chats}><Amounts data={chats} title="WhatsApp conversations" height={240} format={num} series={[{ key: "conversations", label: "Conversations" }]} /></Chart>
        <PatientGrowth />
        <DepartmentPerformance now={now} last={last} comparable={comparable} />
        <Utilization days={length} />
      </div>
    </Page>
  );
}

function Chart({ title, description, file, rows, children }: { title: string; description: string; file: string; rows: Row[]; children: ReactNode }) {
  return (
    <Section title={title} description={description} action={<Button size="icon-sm" variant="ghost" icon="download" aria-label={`Export ${title.toLowerCase()} as CSV`} onClick={() => { downloadCsv(`${file}-${today()}.csv`, rows); toast.success(`Exported ${title.toLowerCase()}`); }} />}>
      {children}
    </Section>
  );
}

/** Bars while each one has room for its date, a line after that. */
function Amounts(props: { data: Row[]; title: string; height: number; series: { key: string; label: string }[]; format: (n: number) => string; formatAxis?: (n: number) => string }) {
  return props.data.length <= 14 ? <BarChart x="date" hideCaption {...props} /> : <LineChart x="date" hideCaption area {...props} />;
}

function PatientGrowth() {
  const patients = useBranchList("patients");
  const rows = useMemo(() => {
    const [y, m] = today().split("-").map(Number);
    return Array.from({ length: 12 }, (_, i) => {
      const month = new Date(y, m - 12 + i, 1);
      const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
      return { month: month.toLocaleDateString("en-IN", { month: "short" }), patients: patients.filter((p) => p.registeredOn.slice(0, 7) <= key).length };
    });
  }, [patients]);
  return <Chart title="Patient growth" description="Registered patients at the end of each month, last 12 months" file="patients" rows={rows}><AreaChart data={rows} x="month" title="Registered patients" hideCaption height={240} format={num} series={[{ key: "patients", label: "Patients" }]} /></Chart>;
}

function DepartmentPerformance({ now, last, comparable }: { now: DayTotals[]; last: DayTotals[]; comparable: boolean }) {
  const departments = useList("departments");
  const visits = (days: DayTotals[], id: string) => days.reduce((n, d) => n + (d.byDepartment[id] ?? 0), 0);
  const total = sum(now, "booked");
  const rows = departments.map((d) => ({ name: d.name, now: visits(now, d.id), last: visits(last, d.id) })).sort((a, b) => b.now - a.now);
  return (
    <Chart title="Department performance" description="Bookings, and the change from the period before" file="departments" rows={rows.map((r) => ({ Department: r.name, Bookings: r.now, Before: r.last }))}>
      <Table label="Department performance">
        <thead><tr><th scope="col">Department</th><th scope="col" data-align="end">Bookings</th><th scope="col" data-align="end">Share</th><th scope="col" data-align="end">Change</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const d = r.now - r.last;
            return <tr key={r.name}><td>{r.name}</td><td data-align="end" className="num">{num(r.now)}</td><td data-align="end" className="num">{pct(r.now, total)}</td><td data-align="end" className={`num ${!comparable || !d ? "text-ink-3" : d > 0 ? "text-success" : "text-danger"}`}>{comparable ? `${d > 0 ? "+" : d < 0 ? "−" : ""}${num(Math.abs(d))}` : "n/a"}</td></tr>;
          })}
        </tbody>
      </Table>
    </Chart>
  );
}

function Utilization({ days }: { days: number }) {
  const doctors = useBranchList("doctors");
  const items = useMemo(() => sampleUtilization(doctors.map((d) => d.id), days).map((u) => ({ label: doctors.find((d) => d.id === u.id)!.name, value: u.value })).sort((a, b) => b.value - a.value).slice(0, 8), [doctors, days]);
  return <Chart title="Doctor utilization" description="Share of each doctor’s slots that were booked, sample figures" file="utilization" rows={items.map((i) => ({ Doctor: i.label, "Slots booked %": i.value }))}><BarList title="Doctor utilization" valueLabel="Slots booked" format={percent} items={items} /></Chart>;
}
