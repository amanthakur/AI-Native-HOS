"use client";

import { ActivityFeed, EmptyState, RelativeTime } from "neev";
import { useUi } from "@/store/ui";
import type { AiActivity } from "@/types";
import { agentIcon } from "./agent-card";
import { StatusBadge } from "@/components/ui/status";

/** What agents did, newest first. Each line opens its full trace. */
export function ActivityList({ items, limit }: { items: AiActivity[]; limit?: number }) {
  const open = useUi((s) => s.open);
  const list = [...items].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  if (!list.length) return <EmptyState icon="clock" title="Nothing yet today" description="Actions show up here as agents work." />;
  return (
    <ActivityFeed
      connected label="AI activity"
      items={list.map((a) => ({
        id: a.id, icon: agentIcon(a.agentId),
        action: <button type="button" className="records__open hover:text-accent" onClick={() => open({ kind: "activity", id: a.id })}>{a.title}</button>,
        time: <span className="inline-flex items-center gap-3"><RelativeTime date={a.at} locale="en-IN" />{a.outcome !== "Success" && <StatusBadge status={a.outcome} />}</span>,
      }))}
    />
  );
}
