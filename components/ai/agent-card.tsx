"use client";

import Link from "next/link";
import { Icon, RelativeTime, Switch, Tile, toast, type IconSource } from "neev";
import { calendarCheck, chatDots, clipboardCheck, receipt, stethoscope } from "neev/icons";
import { StatusBadge } from "@/components/ui/status";
import { api } from "@/lib/api";
import { num } from "@/lib/utils/format";
import type { Agent, AgentStatus } from "@/types";

export const AGENT_ICON: Record<string, IconSource> = { "AG-1": "spark", "AG-2": calendarCheck, "AG-3": stethoscope, "AG-4": chatDots, "AG-5": clipboardCheck, "AG-6": "box", "AG-7": receipt };
export const agentStatus = (a: Agent): AgentStatus => (!a.enabled ? "Paused" : a.issue ? "Needs attention" : "Active");
export const successRate = (a: Agent) => (a.completed + a.failed ? Math.round((a.completed / (a.completed + a.failed)) * 100) : 0);

export async function toggleAgent(a: Agent, enabled: boolean) {
  await api.agents.update(a.id, { enabled });
  toast(enabled ? `${a.name} is on` : `${a.name} is paused`, { description: enabled ? undefined : a.id === "AG-1" ? "New messages now wait for the front desk." : "It finishes nothing new until you turn it on." });
}

export function AgentMark({ id, size = "lg" }: { id: string; size?: "md" | "lg" | "xl" }) {
  return <Tile size={size} background="accent"><Icon name={AGENT_ICON[id] ?? "spark"} /></Tile>;
}

export function AgentCard({ agent: a }: { agent: Agent }) {
  return (
    <article className="panel grid h-full content-between gap-4">
      <div className="grid gap-3">
        <div className="flex items-center gap-3">
          <AgentMark id={a.id} />
          <div className="min-w-0 flex-1">
            <h3 className="m-0 truncate text-base font-medium">{a.name}</h3>
            <StatusBadge status={agentStatus(a)} />
          </div>
          <Switch aria-label={`${a.name} on or off`} checked={a.enabled} onCheckedChange={(on) => void toggleAgent(a, on)} />
        </div>
        <p className="m-0 text-ink-2">{a.description}</p>
        {a.issue && a.enabled && <p className="m-0 flex gap-2 text-sm text-warning"><Icon name="alert" className="mt-0.5 shrink-0" />{a.issue}</p>}
      </div>
      <div className="flex items-end justify-between gap-3 border-t border-line pt-3">
        <dl className="m-0 flex flex-wrap gap-x-5 gap-y-2">
          {[["Done today", num(a.completed)], ["Success", `${successRate(a)}%`], ["Last active", <RelativeTime key="t" date={a.lastActivityAt} locale="en-IN" />]].map(([label, value], i) => (
            <div key={i}><dt className="quiet">{label}</dt><dd className="num m-0 font-medium">{value}</dd></div>
          ))}
        </dl>
      </div>
      <Link className="text-sm text-accent no-underline hover:underline" href={`/ai-agents/${a.id.toLowerCase()}`}>View details<span className="nv-sr-only"> of {a.name}</span></Link>
    </article>
  );
}
