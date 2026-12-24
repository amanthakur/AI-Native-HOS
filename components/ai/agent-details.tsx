"use client";

import { useSearchParams } from "next/navigation";
import { EmptyState, Icon, SectionMessage, Switch, toast } from "neev";
import { useCan } from "@/hooks/use-session";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useBranchList, useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { fmtStamp, num } from "@/lib/utils/format";
import { ActivityList } from "./activity-list";
import { AgentMark, agentStatus, successRate, toggleAgent } from "./agent-card";

export function AgentDetails() {
  const agent = useLookup("agents")(useSearchParams().get("id") ?? undefined);
  const can = useCan();
  const activities = useBranchList("activities").filter((a) => a.agentId === agent?.id);
  const workflows = useList("workflows").filter((w) => w.agentId === agent?.id);
  if (!agent) return <div className="page"><EmptyState icon="bot" headingLevel={2} title="This agent is not on the list" action={<GoTo screen="agents">See all agents</GoTo>} /></div>;
  const a = agent;
  const list = (items: string[], ok: boolean) => <ul className="m-0 grid list-none gap-2 p-0">{items.map((x) => <li key={x} className="flex gap-2"><Icon name={ok ? "check" : "close"} className={`mt-0.5 shrink-0 ${ok ? "text-success" : "text-ink-3"}`} />{x}</li>)}</ul>;
  return (
    <div className="page">
      <header className="flex flex-wrap items-center gap-4">
        <AgentMark id={a.id} size="xl" />
        <div className="min-w-0 flex-[1_1_15rem]">
          <h1 className="m-0 flex flex-wrap items-center gap-3 text-2xl font-medium tracking-tight">{a.name} <span className="text-base font-normal tracking-normal"><StatusBadge status={agentStatus(a)} /></span></h1>
          <p className="m-0 text-ink-2">{a.description}</p>
        </div>
        <Switch disabled={!can("ai.manage_agents")} label={a.enabled ? "On" : "Paused"} checked={a.enabled} onCheckedChange={(on) => void toggleAgent(a, on)} />
      </header>
      {a.issue && <SectionMessage tone="warning" title="Needs attention">{a.issue}</SectionMessage>}
      <Kpis items={[{ label: "Done today", value: num(a.completed) }, { label: "Success rate", value: `${successRate(a)}%` }, { label: "Failed today", value: num(a.failed), tone: a.failed ? "bad" : undefined }, { label: "Last active", value: fmtStamp(a.lastActivityAt) }]} />
      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="What it may do">{list(a.can, true)}</Section>
        <Section title="What it never does">{list([...a.cannot, "Diagnose, prescribe or decide on treatment"], false)}</Section>
      </div>
      <Section title="Approval">
        <div className="panel"><Switch disabled={!can("ai.manage_agents")} checked={a.requireApproval} label="Ask a person before anything changes" onCheckedChange={(on) => { void api.agents.update(a.id, { requireApproval: on }); toast(on ? `${a.name} now asks first` : `${a.name} acts without asking`, { description: "Saved for this demo." }); }} /></div>
      </Section>
      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Recent activity"><ActivityList items={activities} /></Section>
        <Section title="Workflows that use it">{workflows.length ? <ul className="rows">{workflows.map((w) => <li key={w.id}><span className="grid flex-1">{w.name}<small className="quiet">{w.trigger}</small></span><StatusBadge status={w.enabled ? "Active" : "Paused"} /></li>)}</ul> : <p className="quiet m-0">None yet.</p>}</Section>
      </div>
    </div>
  );
}
