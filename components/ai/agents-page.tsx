"use client";

import { useState } from "react";
import { SectionMessage, SegmentedControl, EmptyState } from "neev";
import { Page } from "@/components/ui/layout";
import { useList } from "@/hooks/use-data";
import { AgentCard, agentStatus } from "./agent-card";

export function AgentsPage() {
  const agents = useList("agents");
  const [show, setShow] = useState("all");
  const list = agents.filter((a) => show === "all" || agentStatus(a) === show);
  return (
    <Page title="AI Agents" description="Seven agents for the routine work. Each one has a short list of things it may do.">
      <SectionMessage tone="info" title="What no agent does">Agents never diagnose, prescribe, read test results or decide on treatment. Questions about health go to a person.</SectionMessage>
      <div className="grid gap-4">
        <SegmentedControl label="Show" value={show} onValueChange={setShow} options={[{ value: "all", label: "All" }, { value: "Active", label: "Active" }, { value: "Needs attention", label: "Needs attention" }, { value: "Paused", label: "Paused" }]} />
        {list.length ? <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">{list.map((a) => <li key={a.id}><AgentCard agent={a} /></li>)}</ul> : <div className="panel"><EmptyState icon="bot" title={`No agent is ${show.toLowerCase()}`} /></div>}
      </div>
    </Page>
  );
}
