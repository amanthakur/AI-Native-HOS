"use client";

import { Button, Drawer, Icon, toast } from "neev";
import { Facts } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useLookup } from "@/hooks/use-data";
import { useCan, useGo, useLink } from "@/hooks/use-session";
import { decideActivity } from "@/lib/services/operations";
import { fmtDateTime } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { AiActivity } from "@/types";

export async function decide(activity: AiActivity, approved: boolean) {
  await decideActivity(activity, approved);
  toast[approved ? "success" : "info"](approved ? "Approved" : "Rejected", { description: activity.title });
}

/** One thing an agent did, from the request to the result. */
export function ActivityDrawer({ activity: a, onClose }: { activity: AiActivity; onClose: () => void }) {
  const go = useGo();
  const link = useLink();
  const can = useCan();
  const open = useUi((s) => s.open);
  const agent = useLookup("agents")(a.agentId);
  return (
    <Drawer
      open onOpenChange={(o) => !o && onClose()} title={a.title} description={`${agent?.name}, ${fmtDateTime(a.at)}`}
      footer={a.approval === "Pending" && can("ai.approve_actions") ? <div className="flex gap-2"><Button variant="primary" onClick={() => decide(a, true)}>Approve</Button><Button onClick={() => decide(a, false)}>Reject</Button></div> : undefined}
    >
      <div className="grid gap-6">
        <Facts items={[["Result", <StatusBadge key="o" status={a.outcome} />], ["Approval", <StatusBadge key="a" status={a.approval} />], ["Channel", a.channel], ["Decided by", a.decidedBy ?? (a.approval === "Pending" ? "Nobody yet" : "Not needed")]]} />
        <ol className="trace">
          <li><h3>Incoming request</h3><p>{a.channel === "System" ? a.request : `“${a.request}”`}</p></li>
          <li><h3>How the AI understood it</h3><p>{a.interpretation}</p></li>
          <li>
            <h3>Actions performed</h3>
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {a.actions.map((x) => (
                <li key={x.label} className="flex gap-2">
                  <Icon name={x.ok ? "check-circle" : "x-circle"} className={`mt-0.5 shrink-0 ${x.ok ? "text-success" : "text-danger"}`} label={x.ok ? "Done" : "Failed"} />
                  <span className="grid">{x.label}{x.detail && <small className="quiet">{x.detail}</small>}</span>
                </li>
              ))}
            </ul>
          </li>
          <li><h3>Result</h3><p>{a.result}</p></li>
        </ol>
        {(a.conversationId || a.appointmentId) && (
          <div className="flex flex-wrap gap-2">
            {a.conversationId && link("conversations") && <Button size="sm" icon="chat" onClick={() => { onClose(); go("conversations", { id: a.conversationId! }); }}>Conversation</Button>}
            {a.appointmentId && <Button size="sm" icon="calendar" onClick={() => open({ kind: "view-appointment", id: a.appointmentId! })}>{a.appointmentId}</Button>}
          </div>
        )}
      </div>
    </Drawer>
  );
}
