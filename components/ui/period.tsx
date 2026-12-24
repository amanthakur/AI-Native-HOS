"use client";

import { useState } from "react";
import { DatePicker, SegmentedControl } from "neev";
import { rangeFor, type Period, type Range } from "@/hooks/use-totals";
import { addDays, today } from "@/lib/utils/dates";

/** Date range for a page of figures. Returns the range and the control that changes it. */
export function usePeriod(initial: Period = "today") {
  const [period, setPeriod] = useState<Period>(initial);
  const [custom, setCustom] = useState<Range>(() => ({ from: addDays(today(), -13), to: today() }));
  const range = rangeFor(period, custom);
  const control = (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl label="Dates" value={period} onValueChange={(v) => setPeriod(v as Period)} options={[{ value: "today", label: "Today" }, { value: "week", label: "This week" }, { value: "month", label: "This month" }, { value: "custom", label: "Custom" }]} />
      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40"><DatePicker locale="en-IN" aria-describedby="range-from" value={custom.from} max={custom.to} min={addDays(today(), -180)} onChange={(d) => d && setCustom((c) => ({ ...c, from: d }))} /></div>
          <span className="quiet" id="range-from">to</span>
          <div className="w-40"><DatePicker locale="en-IN" value={custom.to} min={custom.from} max={today()} onChange={(d) => d && setCustom((c) => ({ ...c, to: d }))} /></div>
        </div>
      )}
    </div>
  );
  return { period, range, control };
}
