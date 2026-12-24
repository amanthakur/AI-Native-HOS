"use client";

import { ActivityFeed, BarList, DonutChart, LineChart, RelativeTime } from "neev";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useList } from "@/hooks/use-data";
import { PLAN_TASKS } from "@/lib/mock-data/platform";
import { platformMonths } from "@/lib/mock-data/platform-history";
import { today } from "@/lib/utils/dates";
import { fmtDate, inr, inrShort, num, pct, plural } from "@/lib/utils/format";
import type { AuditEntry, TenantStage } from "@/types";

export const AUDIT_ICON = { "Sign-in": "user", Access: "lock", Users: "users", Hospitals: "home", Settings: "settings", Finance: "rupee", Support: "info" } as const satisfies Record<AuditEntry["kind"], string>;
const STAGES: TenantStage[] = ["Applied", "Documents", "Setup", "Training"];

export function PlatformDashboard() {
  const tenants = useList("tenants");
  const log = useList("auditLog");
  const count = (s: string) => tenants.filter((t) => t.status === s).length;
  const active = tenants.filter((t) => t.status === "Active");
  const mrr = active.reduce((n, t) => n + t.mrr, 0);
  const tasks = tenants.reduce((n, t) => n + t.aiTasks, 0);
  const room = tenants.filter((t) => t.status === "Active" || t.status === "Trial").reduce((n, t) => n + PLAN_TASKS[t.plan], 0);
  const months = platformMonths(today(), mrr, tenants.length, tasks);
  const waiting = tenants.filter((t) => t.stage !== "Live");
  return (
    <Page title="Platform" description="Every hospital on Hospital OS. Patient records are not visible here.">
      <Kpis items={[
        { label: "Hospitals", value: num(tenants.length), note: `${count("Onboarding")} being set up` },
        { label: "Active hospitals", value: num(count("Active")), note: count("Suspended") ? `${count("Suspended")} suspended` : undefined },
        { label: "On trial", value: num(count("Trial")) },
        { label: "Platform users", value: num(tenants.reduce((n, t) => n + t.users, 0)), note: "Across all hospitals" },
        { label: "Active subscriptions", value: num(active.length) },
        { label: "Monthly recurring revenue", value: inr(mrr), note: `${inr(Math.round(mrr / Math.max(active.length, 1)))} for each hospital` },
        { label: "AI tasks this month", value: num(tasks), note: `${pct(tasks, room)} of what plans include` },
        { label: "Messages this month", value: num(tenants.reduce((n, t) => n + t.messages, 0)) },
      ]} />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Section title="Recurring revenue" description="Each month, sample figures" action={<GoTo screen="platform-analytics">Open analytics</GoTo>}><LineChart data={months} x="month" title="Monthly recurring revenue" series={[{ key: "mrr", label: "Recurring revenue" }]} hideCaption area height={240} format={inr} formatAxis={inrShort} /></Section>
        <Section title="Subscription status"><DonutChart title="Subscription status" centreLabel="hospitals" format={num} data={(["Active", "Trial", "Onboarding", "Suspended"] as const).map((s) => ({ label: s, value: count(s) }))} /></Section>
      </div>
      <Section title="Onboarding pipeline" description={`${plural(waiting.length, "hospital")} not live yet`} action={<GoTo screen="tenants">All hospitals</GoTo>}>
        <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-4">
          {STAGES.map((s) => {
            const here = waiting.filter((t) => t.stage === s);
            return (
              <li key={s} className="panel grid content-start gap-3">
                <h3 className="m-0 flex justify-between text-base font-medium">{s}<span className="num text-ink-3">{here.length}</span></h3>
                {here.length ? here.map((t) => <GoTo key={t.id} plain className="grid text-ink no-underline hover:underline" screen="tenants" params={{ id: t.id }}>{t.name}<small className="quiet">{t.city}, since {fmtDate(t.joinedOn)}</small></GoTo>) : <span className="quiet">Nobody here</span>}
              </li>
            );
          })}
        </ol>
      </Section>
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Most AI tasks" action={<GoTo screen="ai-usage">AI usage</GoTo>}><BarList title="AI tasks this month" valueLabel="Tasks" format={num} items={[...tenants].sort((a, b) => b.aiTasks - a.aiTasks).slice(0, 6).map((t) => ({ label: t.name, value: t.aiTasks }))} /></Section>
        <Section title="Platform activity" action={<GoTo screen="audit">Audit log</GoTo>}><ActivityFeed label="Platform activity" items={log.slice(0, 6).map((x) => ({ id: x.id, icon: AUDIT_ICON[x.kind], action: `${x.actor}: ${x.action.toLowerCase()}`, time: <RelativeTime date={x.at} locale="en-IN" /> }))} /></Section>
      </div>
      <Section title="Renewing next"><ul className="rows">{[...tenants].filter((t) => t.status === "Active" || t.status === "Trial").sort((a, b) => a.renewsOn.localeCompare(b.renewsOn)).slice(0, 4).map((t) => <li key={t.id}><span className="grid flex-1">{t.name}<small className="quiet">{t.plan} plan</small></span><span className="num text-ink-2">{fmtDate(t.renewsOn)}</span><StatusBadge status={t.status} /></li>)}</ul></Section>
    </Page>
  );
}
