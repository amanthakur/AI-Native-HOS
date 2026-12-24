"use client";

import { Button } from "neev";
import { useList } from "@/hooks/use-data";
import { dayState, nextFree, slotsFor } from "@/lib/scheduling";
import { fmtTime, fmtWeekday } from "@/lib/utils/format";
import { addDays } from "@/lib/utils/dates";
import type { Doctor, ISODate, Time } from "@/types";

const PARTS: [string, (t: Time) => boolean][] = [["Morning", (t) => t < "12:00"], ["Afternoon", (t) => t >= "12:00" && t < "16:00"], ["Evening", (t) => t >= "16:00"]];
const WHY = { booked: "booked", break: "break", past: "past" } as const;

type Props = { doctor: Doctor | undefined; date: ISODate; value: Time | ""; onChange: (time: Time) => void; onDate: (date: ISODate, time: Time) => void; ignoreId?: string };

/** Every slot of a doctor's day. Taken ones stay visible, so people see why a time is missing. */
export function SlotPicker({ doctor, date, value, onChange, onDate, ignoreId }: Props) {
  const appointments = useList("appointments");
  if (!doctor || !date) return <p className="quiet m-0">Choose a doctor and a date to see the times.</p>;

  const day = dayState(doctor, date);
  const slots = slotsFor(doctor, date, appointments, { ignoreId });
  const free = slots.filter((s) => s.state === "free").length;

  if (!free) {
    const next = nextFree(doctor, addDays(date, 1), appointments);
    return (
      <div className="panel flex flex-wrap items-center justify-between gap-3">
        <p className="m-0">{day.open ? `${doctor.name} has no free slot that day.` : `${doctor.name} is not seeing patients that day (${day.label.toLowerCase()}).`}</p>
        {next && <Button size="sm" onClick={() => onDate(next.date, next.time)}>Next free: {fmtWeekday(next.date)}, {fmtTime(next.time)}</Button>}
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {PARTS.map(([name, inside]) => {
        const list = slots.filter((s) => inside(s.time));
        if (!list.length) return null;
        return (
          <div key={name} className="grid gap-1.5" role="group" aria-label={name}>
            <span className="quiet">{name}</span>
            <div className="times">
              {list.map((s) => (
                <button key={s.time} type="button" aria-pressed={value === s.time} disabled={s.state !== "free"} title={s.state === "free" ? undefined : `Not available: ${WHY[s.state]}`} onClick={() => onChange(s.time)}>
                  {fmtTime(s.time)}
                  {s.state !== "free" && <span className="nv-sr-only">, {WHY[s.state]}</span>}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <p className="quiet m-0">{free} of {slots.length} slots free. Crossed-out times are booked, past or a break.</p>
    </div>
  );
}
