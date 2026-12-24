"use client";

import { useEffect, useState } from "react";
import { Button, EmptyState, SectionMessage, toast, useConfirm } from "neev";
import { Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useList } from "@/hooks/use-data";
import { useCan } from "@/hooks/use-session";
import { decideSupport, endSupport, grantState } from "@/lib/services/people";
import { fmtDateTime, fmtStamp, plural } from "@/lib/utils/format";

/** The time, refreshed every half minute, so grants run out on screen too. */
export function useClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** The hospital decides who from Hospital OS may look at its setup, and for how long. */
export function SupportSettings() {
  const manage = useCan()("settings.manage");
  const now = useClock();
  const grants = [...useList("supportGrants")].sort((a, b) => b.at.localeCompare(a.at));
  const log = useList("auditLog").filter((x) => x.kind === "Support");
  const [confirm, dialog] = useConfirm();
  return (
    <>
      <SectionMessage tone="info" title="What support staff can see">Settings, connections and agent status, for the hours you allow. Never patients, visits, notes, messages or bills.</SectionMessage>
      <Section title="Requests">
        {grants.length ? (
          <ul className="rows">
            {grants.map((g) => {
              const state = grantState(g, now);
              return (
                <li key={g.id} className="flex-wrap">
                  <span className="grid min-w-0 flex-[1_1_14rem]">{g.reason}<small className="quiet">{g.requestedBy}, {plural(g.hours, "hour")}, asked {fmtStamp(g.at)}{g.expiresAt && state === "Active" ? `. Ends ${fmtDateTime(g.expiresAt)}` : ""}</small></span>
                  <StatusBadge status={state} />
                  {manage && state === "Requested" && <span className="flex gap-2"><Button size="sm" variant="primary" onClick={async () => { if (await confirm({ title: `Allow support access for ${plural(g.hours, "hour")}?`, description: `${g.requestedBy} can look at this hospital’s setup until then. You can end it at any time.`, confirmLabel: "Allow access" })) { await decideSupport(g, true); toast.success("Support access allowed"); } }}>Allow</Button><Button size="sm" onClick={() => void decideSupport(g, false).then(() => toast("Request refused"))}>Refuse</Button></span>}
                  {manage && state === "Active" && <Button size="sm" onClick={() => void endSupport(g).then(() => toast("Support access ended"))}>End now</Button>}
                </li>
              );
            })}
          </ul>
        ) : <div className="panel"><EmptyState icon="lock" title="Nobody has asked for access" /></div>}
      </Section>
      <Section title="Access log">
        {log.length ? <ul className="rows">{log.slice(0, 10).map((x) => <li key={x.id}><span className="grid flex-1">{x.action}<small className="quiet">{x.actor}, {x.role}</small></span><span className="quiet num">{fmtDateTime(x.at)}</span></li>)}</ul> : <p className="quiet m-0">Nothing logged yet.</p>}
      </Section>
      {dialog}
    </>
  );
}
