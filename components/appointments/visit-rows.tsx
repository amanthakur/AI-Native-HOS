"use client";

import type { ReactNode } from "react";
import { EmptyState } from "neev";
import { Person } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useLookup } from "@/hooks/use-data";
import { today } from "@/lib/utils/dates";
import { fmtDay, fmtTime } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { Appointment } from "@/types";

const soonest = (a: Appointment, b: Appointment) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`);

/** A short list of visits, soonest first, with the one thing to do next on each. */
export function VisitRows({ visits, limit = 6, action, detail, empty, icon = "calendar" }: { visits: Appointment[]; limit?: number; action?: (a: Appointment) => ReactNode; /** Under the name. The doctor when left out. */ detail?: (a: Appointment) => ReactNode; empty: string; icon?: "calendar" | "check-circle" | "users" }) {
  const open = useUi((s) => s.open);
  const doctor = useLookup("doctors");
  if (!visits.length) return <div className="panel"><EmptyState icon={icon} title={empty} /></div>;
  return (
    <ul className="rows">
      {[...visits].sort(soonest).slice(0, limit).map((a) => (
        <li key={a.id} className="flex-wrap">
          <span className="num w-20 shrink-0 text-ink-2">{fmtTime(a.time)}{a.date !== today() && <small className="quiet block">{fmtDay(a.date)}</small>}</span>
          <button type="button" className="records__open min-w-0 flex-[1_1_9rem]" onClick={() => open({ kind: "view-appointment", id: a.id })}><Person name={a.patientName} detail={detail ? detail(a) : doctor(a.doctorId)?.name} /></button>
          {action ? action(a) : <StatusBadge status={a.status} />}
        </li>
      ))}
    </ul>
  );
}
