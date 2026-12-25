"use client";

import { Button, EmptyState, Icon, RelativeTime, SectionMessage, Tag } from "neev";
import { useCan, useGo } from "@/hooks/use-session";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Person, Section } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { useBranchList, useList, useLookup } from "@/hooks/use-data";
import { num, pct, plural } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { AiActivity } from "@/types";
import { ActivityList } from "./activity-list";
import { agentIcon, AgentCard, AgentMark, successRate } from "./agent-card";
import { decide } from "./activity-drawer";

export function CommandCentre() {
  const go = useGo();
  const can = useCan();
  const open = useUi((s) => s.open);
  const agents = useList("agents");
  const activities = useBranchList("activities");
  const agent = useLookup("agents");
  const waiting = activities.filter((a) => a.approval === "Pending");
  const handoffs = useBranchList("conversations").filter((c) => c.status === "Human handoff");
  const done = agents.reduce((n, a) => n + a.completed, 0);
  const failed = agents.reduce((n, a) => n + a.failed, 0);
  const total = done + failed + waiting.length;
  const paused = agents.filter((a) => !a.enabled);

  const columns: Col<AiActivity>[] = [
    { id: "title", header: "Decision", cell: (a) => a.title },
    { id: "agent", header: "Agent", hide: "sm", sort: (a) => agent(a.agentId)?.name ?? "", cell: (a) => agent(a.agentId)?.name },
    { id: "outcome", header: "Result", sort: (a) => a.outcome, cell: (a) => <StatusBadge status={a.outcome} /> },
    { id: "approval", header: "Approval", hide: "sm", sort: (a) => a.approval, cell: (a) => (a.approval === "Not required" ? <span className="quiet">Not required</span> : <StatusBadge status={a.approval} />) },
    { id: "by", header: "Decided by", hide: "lg", cell: (a) => a.decidedBy ?? <span className="quiet">{a.approval === "Pending" ? "Waiting" : "The agent"}</span> },
  ];

  return (
    <Page title="AI Command Centre" description="What the agents are doing, and what needs a person.">
      {paused.length > 0 && <SectionMessage tone="info" title={`${plural(paused.length, "agent is", "agents are")} paused`}>{paused.map((a) => a.name).join(", ")}</SectionMessage>}
      <Kpis items={[
        { label: "AI tasks today", value: num(total), note: `${agents.length - paused.length} of ${agents.length} agents on` },
        { label: "Successful", value: num(done), note: `${pct(done, total)} of tasks`, tone: "good" },
        { label: "Waiting for approval", value: num(waiting.length), note: waiting.length ? "A person decides" : "Nothing waiting" },
        { label: "Failed", value: num(failed), note: failed ? `${pct(failed, total)} of tasks` : "None", tone: failed ? "bad" : undefined },
      ]} />

      <Section title="Needs approval" description="Agents prepare these. Nothing happens until you decide.">
        {waiting.length ? (
          <ul className="m-0 grid list-none gap-4 p-0 lg:grid-cols-2 xl:grid-cols-3">
            {waiting.map((a) => (
              <li key={a.id}>
                <article className="panel grid h-full content-between gap-4">
                  <div className="grid gap-2">
                    <span className="quiet flex items-center gap-2"><Icon name={agentIcon(a.agentId)} className="text-accent" />{agent(a.agentId)?.name}, <RelativeTime date={a.at} locale="en-IN" /></span>
                    <h3 className="m-0 text-base font-medium"><button type="button" className="records__open hover:text-accent" onClick={() => open({ kind: "activity", id: a.id })}>{a.title}</button></h3>
                    <p className="m-0 text-ink-2">{a.interpretation}</p>
                    {a.actions.at(-1)?.detail && <p className="m-0">{a.actions.at(-1)!.label}: <span className="font-medium">{a.actions.at(-1)!.detail}</span></p>}
                  </div>
                  {can("ai.approve_actions") ? <div className="flex gap-2"><Button size="sm" variant="primary" onClick={() => void decide(a, true)}>Approve</Button><Button size="sm" onClick={() => void decide(a, false)}>Reject</Button></div> : <p className="quiet m-0">Waiting for someone who can approve AI actions.</p>}
                </article>
              </li>
            ))}
          </ul>
        ) : <div className="panel"><EmptyState icon="check-circle" title="Nothing to approve" description="Purchase orders, leave messages and payment reminders wait here." /></div>}
      </Section>

      <div className="grid gap-x-10 gap-y-8 xl:grid-cols-2">
        <Section title="Human handoff queue" description="Patients who need a person now">
          {handoffs.length ? (
            <ul className="rows">
              {handoffs.map((c) => (
                <li key={c.id} className="flex-wrap">
                  <span className="min-w-0 flex-[1_1_10rem]"><Person name={c.name} detail={c.assignee ? `With ${c.assignee}` : "Not assigned"} /></span>
                  <Tag tone={/chest|emergency|crisis/i.test(c.handoffReason ?? "") ? "danger" : "warning"}>{c.handoffReason}</Tag>
                  <Button size="sm" onClick={() => go("conversations", { id: c.id })}>Open chat</Button>
                </li>
              ))}
            </ul>
          ) : <div className="panel"><EmptyState icon="chat" title="Nobody is waiting" /></div>}
        </Section>
        <Section title="Agent performance" description="Today’s tasks that finished without an error">
          <ul className="grid list-none gap-3 m-0 p-0">
            {[...agents].sort((a, b) => b.completed - a.completed).map((a) => (
              <li key={a.id} className="flex items-center gap-3">
                <AgentMark agent={a} size="sm" /><span className="min-w-0 flex-1 truncate sm:w-44 sm:flex-none">{a.name}</span>
                <span className="hidden h-2 flex-1 overflow-hidden rounded-full bg-sunken sm:block" aria-hidden="true"><span className="block h-full rounded-full bg-[var(--nv-chart-1)]" style={{ width: `${successRate(a)}%` }} /></span>
                <span className="num ml-auto w-24 text-end">{successRate(a)}% <span className="quiet">of {a.completed + a.failed}</span></span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section title="Agents" action={<GoTo screen="agents">Manage agents</GoTo>}>
        <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">{agents.map((a) => <li key={a.id}><AgentCard agent={a} /></li>)}</ul>
      </Section>
      <Section title="Activity"><ActivityList items={activities} limit={8} /></Section>
      <Section title="Recent decisions"><RecordTable label="Recent decisions" rows={activities} rowId={(a) => a.id} columns={columns} pageSize={8} onOpen={(a) => open({ kind: "activity", id: a.id })} /></Section>
    </Page>
  );
}
