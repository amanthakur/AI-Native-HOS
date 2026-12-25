"use client";

import { AreaChart, BarList, LineChart, Meter } from "neev";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Section } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { useList } from "@/hooks/use-data";
import { PLAN_TASKS } from "@/lib/mock-data/platform";
import { platformMonths } from "@/lib/mock-data/platform-history";
import { kindOf } from "@/lib/utils/kind";
import { today } from "@/lib/utils/dates";
import { inr, inrShort, num, pct } from "@/lib/utils/format";
import { useDb } from "@/store/db";
import type { Tenant } from "@/types";

const running = (t: Tenant) => t.status === "Active" || t.status === "Trial";

export function AiUsagePage() {
  const tenants = useList("tenants");
  const live = tenants.filter(running);
  const sum = (k: "aiTasks" | "messages" | "apiCalls") => tenants.reduce((n, t) => n + t[k], 0);
  // Agent health across hospitals: counts and status only, never what was said.
  const agents = useDb((s) => s.agents);
  const kinds = [...new Set(agents.map((a) => kindOf(a.id)))].map((k) => {
    const list = agents.filter((a) => kindOf(a.id) === k);
    return { id: k, name: list[0].name, on: list.filter((a) => a.enabled).length, of: list.length, issues: list.filter((a) => a.enabled && a.issue).length, done: list.reduce((n, a) => n + a.completed, 0), failed: list.reduce((n, a) => n + a.failed, 0) };
  });
  const near = live.filter((t) => t.aiTasks / PLAN_TASKS[t.plan] > 0.8);
  const columns: Col<(typeof kinds)[number]>[] = [
    { id: "name", header: "Agent", sort: (k) => k.name, cell: (k) => k.name },
    { id: "on", header: "Switched on", hide: "sm", align: "end", cell: (k) => `${k.on} of ${k.of}` },
    { id: "done", header: "Tasks today", align: "end", sort: (k) => k.done, cell: (k) => <span className="num">{num(k.done)}</span> },
    { id: "rate", header: "Success", align: "end", sort: (k) => k.done / (k.done + k.failed || 1), cell: (k) => <span className="num">{pct(k.done, k.done + k.failed)}</span> },
    { id: "state", header: "Health", cell: (k) => <StatusBadge status={k.issues ? "Needs attention" : "Active"} /> },
  ];
  return (
    <Page title="AI Usage" description="How much each hospital uses. Messages themselves are never shown here.">
      <Kpis items={[
        { label: "AI tasks this month", value: num(sum("aiTasks")) }, { label: "Messages this month", value: num(sum("messages")) }, { label: "API calls this month", value: num(sum("apiCalls")) },
        { label: "Close to their limit", value: num(near.length), note: near.map((t) => t.name).join(", ") || "Nobody", tone: near.length ? "bad" : undefined },
      ]} />
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Tasks against the plan">
          <ul className="m-0 grid list-none gap-5 p-0">{[...live].sort((a, b) => b.aiTasks / PLAN_TASKS[b.plan] - a.aiTasks / PLAN_TASKS[a.plan]).map((t) => <li key={t.id}><Meter label={t.name} value={t.aiTasks} max={PLAN_TASKS[t.plan]} high={PLAN_TASKS[t.plan] * 0.8} goodWhen="low" valueText={`${num(t.aiTasks)} of ${num(PLAN_TASKS[t.plan])}`} /></li>)}</ul>
        </Section>
        <Section title="API calls"><BarList title="API calls this month" valueLabel="Calls" format={num} items={[...tenants].filter((t) => t.apiCalls).sort((a, b) => b.apiCalls - a.apiCalls).map((t) => ({ label: t.name, value: t.apiCalls }))} /></Section>
      </div>
      <Section title="Agents across hospitals" description="From the two hospitals with records in this demo"><RecordTable label="Agents" rows={kinds} rowId={(k) => k.id} columns={columns} initialSort={{ id: "done", desc: true }} /></Section>
    </Page>
  );
}

export function PlatformAnalyticsPage() {
  const tenants = useList("tenants");
  const active = tenants.filter((t) => t.status === "Active");
  const mrr = active.reduce((n, t) => n + t.mrr, 0);
  const months = platformMonths(today(), mrr, tenants.length, tenants.reduce((n, t) => n + t.aiTasks, 0));
  const [now, before] = [months.at(-1)!, months.at(-2)!];
  const cities = [...tenants.reduce((m, t) => m.set(t.city, (m.get(t.city) ?? 0) + t.mrr), new Map<string, number>())].map(([label, value]) => ({ label, value })).filter((x) => x.value).sort((a, b) => b.value - a.value);
  const kinds = [...tenants.reduce((m, t) => m.set(t.kind, (m.get(t.kind) ?? 0) + 1), new Map<string, number>())].map(([label, value]) => ({ label, value }));
  return (
    <Page title="Platform Analytics" description="Earlier months are sample figures. This month is counted from the hospitals in the demo.">
      <Kpis items={[
        { label: "Recurring revenue", value: inr(now.mrr), note: `${pct(now.mrr - before.mrr, before.mrr)} up on last month`, tone: "good" },
        { label: "Hospitals", value: num(now.hospitals), note: `${now.hospitals - before.hospitals} more than last month` },
        { label: "Trials that became paying", value: pct(active.length, active.length + tenants.filter((t) => t.status === "Trial").length) },
        { label: "Suspended", value: num(tenants.filter((t) => t.status === "Suspended").length), note: <GoTo className="font-medium text-accent no-underline hover:text-ink" screen="subscriptions">Open subscriptions</GoTo> },
      ]} />
      <div className="grid gap-x-10 gap-y-12 xl:grid-cols-2">
        <Section title="Recurring revenue" description="Last 12 months"><LineChart data={months} x="month" title="Recurring revenue" series={[{ key: "mrr", label: "Recurring revenue" }]} hideCaption area height={240} format={inr} formatAxis={inrShort} /></Section>
        <Section title="Hospitals" description="At the end of each month"><AreaChart data={months} x="month" title="Hospitals" series={[{ key: "hospitals", label: "Hospitals" }]} hideCaption height={240} format={num} /></Section>
        <Section title="AI tasks" description="Each month"><LineChart data={months} x="month" title="AI tasks" series={[{ key: "tasks", label: "Tasks" }]} hideCaption area height={240} format={num} /></Section>
        <Section title="Revenue by city" description="Each month"><BarList title="Revenue by city" valueLabel="Revenue" format={inr} items={cities} /></Section>
        <Section title="Kinds of hospital"><BarList title="Kinds of hospital" valueLabel="Hospitals" format={num} items={kinds} /></Section>
      </div>
    </Page>
  );
}
