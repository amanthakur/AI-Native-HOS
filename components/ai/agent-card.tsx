"use client";

import { AgentAvatar, Icon, RelativeTime, Switch, toast, type AgentAvatarProps, type IconSource } from "neev";
import { calendarCheck, chatDots, clipboardCheck, receipt, stethoscope } from "neev/icons";
import { GoTo } from "@/components/ui/go-to";
import { useCan } from "@/hooks/use-session";
import { isKind, kindOf } from "@/lib/utils/kind";
import { StatusBadge } from "@/components/ui/status";
import { api } from "@/lib/api";
import { num } from "@/lib/utils/format";
import type { Agent, AgentStatus } from "@/types";

const AGENT_ICON: Record<string, IconSource> = { "AG-1": "spark", "AG-2": calendarCheck, "AG-3": stethoscope, "AG-4": chatDots, "AG-5": clipboardCheck, "AG-6": "box", "AG-7": receipt };
export const agentIcon = (id: string) => AGENT_ICON[kindOf(id)] ?? "spark";
export const agentStatus = (a: Agent): AgentStatus => (!a.enabled ? "Paused" : a.issue ? "Needs attention" : "Active");
export const successRate = (a: Agent) => (a.completed + a.failed ? Math.round((a.completed / (a.completed + a.failed)) * 100) : 0);

export async function toggleAgent(a: Agent, enabled: boolean) {
  await api.agents.update(a.id, { enabled });
  toast(enabled ? `${a.name} is on` : `${a.name} is paused`, { description: enabled ? undefined : isKind(a.id, "AG-1") ? "New messages now wait for the front desk." : "It finishes nothing new until you turn it on." });
}

/** Each kind of agent has its own face, so people tell them apart without reading. */
const FACE: Record<string, Pick<AgentAvatarProps, "shape" | "expression" | "color">> = {
  "AG-1": { shape: "round", expression: "happy", color: "sky" }, "AG-2": { shape: "stepped", expression: "focused", color: "jade" }, "AG-3": { shape: "petal", expression: "calm", color: "indigo" }, "AG-4": { shape: "cloud", expression: "happy", color: "rose" },
  "AG-5": { shape: "leaf", expression: "curious", color: "jade" }, "AG-6": { shape: "gem", expression: "focused", color: "amber" }, "AG-7": { shape: "pebble", expression: "calm", color: "slate" },
};
export const faceOf = (a: Agent) => ({ name: a.name, ...FACE[kindOf(a.id)], ...(!a.enabled && { expression: "sleepy" as const }) });

export function AgentMark({ agent, size = "lg" }: { agent: Agent; size?: AgentAvatarProps["size"] }) {
  return <AgentAvatar {...faceOf(agent)} size={size} decorative />;
}

export function AgentCard({ agent: a }: { agent: Agent }) {
  const can = useCan();
  return (
    <article className="panel grid h-full content-between gap-4">
      <div className="grid gap-3">
        <div className="flex items-center gap-3">
          <AgentMark agent={a} />
          <div className="min-w-0 flex-1">
            <h3 className="m-0 truncate text-base font-medium">{a.name}</h3>
            <StatusBadge status={agentStatus(a)} />
          </div>
          <Switch disabled={!can("ai.manage_agents")} aria-label={`${a.name} on or off`} checked={a.enabled} onCheckedChange={(on) => void toggleAgent(a, on)} />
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
      <GoTo screen="agent" params={{ id: a.id }}>View details<span className="nv-sr-only"> of {a.name}</span></GoTo>
    </article>
  );
}
