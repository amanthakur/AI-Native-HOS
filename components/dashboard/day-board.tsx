"use client";

import { Fragment, useEffect, useState } from "react";
import { Button } from "neev";
import { useCan } from "@/hooks/use-session";
import { Keys, Person } from "@/components/ui/layout";
import { useBusy } from "@/hooks/use-data";
import { dayState, slotsFor } from "@/lib/scheduling";
import { nowTime, toMinutes, today } from "@/lib/utils/dates";
import { fmtTime } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { Doctor, ISODate } from "@/types";

const FROM = 9 * 60;
const TO = 19 * 60;
const at = (minutes: number) => `${((minutes - FROM) / (TO - FROM)) * 100}%`;
const wide = (minutes: number) => `${(minutes / (TO - FROM)) * 100}%`;

/** Each doctor's day as a strip of slots. Press a free one to book it, a booked one to open it. */
export function DayBoard({ doctors, date = today() }: { doctors: Doctor[]; date?: ISODate }) {
  const appointments = useBusy();
  const open = useUi((s) => s.open);
  const book = useCan()("appointments.create");
  const [clock, setClock] = useState(() => toMinutes(nowTime()));
  useEffect(() => {
    const t = setInterval(() => setClock(toMinutes(nowTime())), 60_000);
    return () => clearInterval(t);
  }, []);
  const showNow = date === today() && clock > FROM && clock < TO;

  return (
    <div className="board">
      <div className="board__row board__row--head" aria-hidden="true">
        <span />
        <div className="board__hours">{Array.from({ length: 6 }, (_, i) => FROM + i * 120).map((m) => <span key={m} style={{ left: at(m) }}>{(m / 60) % 12 || 12} {m < 720 ? "AM" : "PM"}</span>)}</div>
        <span />
      </div>
      {doctors.map((d) => {
        const day = dayState(d, date);
        const slots = slotsFor(d, date, appointments);
        const free = slots.filter((s) => s.state === "free").length;
        return (
          <div className="board__row" key={d.id} role="group" aria-label={`${d.name}: ${day.open ? `${free} free` : day.label}`}>
            <Person name={d.name} detail={d.specialization} />
            {day.open ? (
              <div className="board__track">
                {slots.map((s) => {
                  const style = { left: at(toMinutes(s.time)), width: wide(d.slotMinutes) };
                  const label = `${d.name}, ${fmtTime(s.time)}`;
                  return (
                    <Fragment key={s.time}>
                      {s.state === "free" && book ? <button type="button" tabIndex={-1} className="slot" style={style} title={`${fmtTime(s.time)}, free`} aria-label={`Book ${label}`} onClick={() => open({ kind: "new-appointment", defaults: { doctorId: d.id, date, time: s.time } })} />
                        : s.appointment?.patientId ? <button type="button" tabIndex={-1} className="slot" data-state="booked" style={style} title={`${fmtTime(s.time)}, ${s.appointment.patientName}`} aria-label={`Open ${label}, ${s.appointment.patientName}`} onClick={() => open({ kind: "view-appointment", id: s.appointment!.id })} />
                        : <span className="slot" data-state={s.state} style={style} />}
                    </Fragment>
                  );
                })}
                {showNow && <span className="board__now" style={{ left: at(clock) }} title="Now" />}
              </div>
            ) : (
              <div className="board__track" data-closed=""><span>{day.label}</span></div>
            )}
            <div className="text-end">{free && book ? <Button size="sm" variant="ghost" className="num" aria-label={`Book ${d.name}, ${free} slots free`} onClick={() => open({ kind: "new-appointment", defaults: { doctorId: d.id, date } })}>{free} free</Button> : <span className="px-3 text-sm text-ink-2">{free ? `${free} free` : day.open ? "Full" : "Closed"}</span>}</div>
          </div>
        );
      })}
      <div className="pt-2"><Keys items={[["Free", "var(--nv-accent-soft)"], ["Booked", "var(--nv-chart-1)"], ["Past", "var(--nv-surface-pressed)"], ["Break", "transparent"]]} /></div>
    </div>
  );
}
