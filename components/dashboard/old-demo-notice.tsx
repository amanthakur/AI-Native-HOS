"use client";

import { SectionMessage, toast } from "neev";
import { today } from "@/lib/utils/dates";
import { fmtDate } from "@/lib/utils/format";
import { resetDemo, useDb } from "@/store/db";

/** Dates in the demo are placed around the day it was made. After midnight, offer fresh ones. */
export function OldDemoNotice() {
  const madeOn = useDb((s) => s.seededOn);
  if (madeOn >= today()) return null;
  return (
    <SectionMessage tone="info" title={`This demo was set up on ${fmtDate(madeOn)}`} actions={[{ label: "Reset to today", onClick: () => { resetDemo(); toast.success("Demo reset to today"); } }]}>
      Its bookings are placed around that day. Resetting brings them up to date and removes the records you added.
    </SectionMessage>
  );
}
