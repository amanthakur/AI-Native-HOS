"use client";

import { AgentAvatarGroup } from "neev";
import { GoTo } from "@/components/ui/go-to";
import { useList } from "@/hooks/use-data";
import { useLink } from "@/hooks/use-session";
import { num, plural } from "@/lib/utils/format";
import { faceOf } from "./agent-card";

/** At the foot of the sidebar: who is working beside the team, and how it is going. */
export function AgentsAtWork() {
  const agents = useList("agents");
  const link = useLink();
  if (!agents.length) return null;
  const on = agents.filter((a) => a.enabled);
  const stuck = on.filter((a) => a.issue).length;
  return (
    <GoTo plain className="agents-work" screen={link("command-centre") ? "command-centre" : "receptionist"}>
      <AgentAvatarGroup size="sm" max={6} agents={(on.length ? on : agents).map(faceOf)} />
      <span><strong>{on.length ? `${plural(on.length, "agent")} working` : "Agents are paused"}</strong><small>{num(agents.reduce((n, a) => n + a.completed, 0))} tasks today{stuck > 0 && `, ${stuck} stuck`}</small></span>
    </GoTo>
  );
}
