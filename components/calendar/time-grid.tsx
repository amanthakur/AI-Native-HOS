"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { dayState, slotsFor } from "@/lib/scheduling";
import { nowTime, toMinutes, today } from "@/lib/utils/dates";
import { fmtTime } from "@/lib/utils/format";
import type { Appointment, Doctor, ISODate, Time } from "@/types";

const FIRST = 9;
const LAST = 19;
const HOUR = 6.25; // rem
const top = (minutes: number) => `${((minutes - FIRST * 60) / 60) * HOUR}rem`;
const tall = (minutes: number) => `calc(${(minutes / 60) * HOUR}rem - 2px)`;

export type GridColumn = { key: string; title: string; detail: ReactNode; date: ISODate; /** Set for one doctor's column: it shows free slots and time off. */ doctor?: Doctor; visits: Appointment[] };

type Props = {
  columns: GridColumn[];
  all: Appointment[];
  onOpen: (a: Appointment) => void;
  onBook: (doctor: Doctor, date: ISODate, time: Time) => void;
  /** A visit was dropped on a free slot. */
  onMove: (id: string, doctor: Doctor, date: ISODate, time: Time) => void;
};

/** Hours down the side, a column for each doctor or day. Only free slots react, so nobody can pick a taken one. */
export function TimeGrid({ columns, all, onOpen, onBook, onMove }: Props) {
  const [clock, setClock] = useState(() => toMinutes(nowTime()));
  const [over, setOver] = useState<string>();
  useEffect(() => {
    const t = setInterval(() => setClock(toMinutes(nowTime())), 60_000);
    return () => clearInterval(t);
  }, []);
  const hours = Array.from({ length: LAST - FIRST }, (_, i) => FIRST + i);

  return (
    <div className="cal" role="region" aria-label="Calendar" tabIndex={0}>
      <div className="cal__grid" style={{ "--cols": columns.length, "--hours": LAST - FIRST, "--hour": `${HOUR}rem` } as CSSProperties}>
        <div className="cal__corner" />
        {columns.map((c) => <div key={c.key} className="cal__head" data-today={!c.doctor && c.date === today() ? "" : undefined}><strong>{c.title}</strong><span>{c.detail}</span></div>)}
        <div className="cal__times" aria-hidden="true">{hours.map((h) => <span key={h} style={{ top: top(h * 60) }}>{h % 12 || 12} {h < 12 ? "AM" : "PM"}</span>)}</div>
        {columns.map((c) => (
          <div key={c.key} className="cal__col" role="group" aria-label={c.title}>
            {c.doctor && <OffHours doctor={c.doctor} date={c.date} />}
            {c.doctor && slotsFor(c.doctor, c.date, all).filter((s) => s.state === "free").map((s) => {
              const key = `${c.key} ${s.time}`;
              return (
                <button
                  key={s.time} type="button" className="cal__free" data-over={over === key ? "" : undefined}
                  style={{ top: top(toMinutes(s.time)), height: tall(c.doctor!.slotMinutes) }}
                  aria-label={`Book ${c.doctor!.name}, ${fmtTime(s.time)}`}
                  onClick={() => onBook(c.doctor!, c.date, s.time)}
                  onDragOver={(e) => { e.preventDefault(); setOver(key); }}
                  onDragLeave={() => setOver(undefined)}
                  onDrop={(e) => { e.preventDefault(); setOver(undefined); const id = e.dataTransfer.getData("text/plain"); if (id) onMove(id, c.doctor!, c.date, s.time); }}
                >
                  + {fmtTime(s.time)}
                </button>
              );
            })}
            {lanes(c.visits).map(({ visit: a, lane, of }) => (
              <button
                key={a.id} type="button" className="visit" data-status={a.status} draggable={!!c.doctor && (a.status === "Confirmed" || a.status === "Pending")}
                onDragStart={(e) => { e.dataTransfer.setData("text/plain", a.id); e.dataTransfer.effectAllowed = "move"; }}
                style={{ top: top(toMinutes(a.time)), height: tall(a.duration), left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)` }}
                title={`${fmtTime(a.time)}, ${a.patientName}, ${a.status}`}
                onClick={() => onOpen(a)}
              >
                <strong>{a.patientName}{a.duration < 30 && of < 2 ? <span className="font-normal">, {fmtTime(a.time)}</span> : null}</strong>
                {a.duration >= 30 && of < 3 && <span>{fmtTime(a.time)}{of < 2 ? `, ${a.status.toLowerCase()}` : ""}</span>}
              </button>
            ))}
            {c.date === today() && clock > FIRST * 60 && clock < LAST * 60 && <span className="cal__now" style={{ top: top(clock) }} />}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Hatches the parts of a day when the doctor is not in. */
function OffHours({ doctor, date }: { doctor: Doctor; date: ISODate }) {
  const day = dayState(doctor, date);
  const block = (from: number, to: number, label?: string) => (to > from ? <div key={from} className="cal__off" style={{ top: top(from), height: tall(to - from) }}>{label && <span>{label}</span>}</div> : null);
  if (!day.open) return block(FIRST * 60, LAST * 60, day.label);
  return (
    <>
      {block(FIRST * 60, toMinutes(doctor.start))}
      {block(toMinutes(doctor.breakStart), toMinutes(doctor.breakEnd), "Break")}
      {block(toMinutes(doctor.end), LAST * 60)}
    </>
  );
}

/** Puts visits that overlap side by side. */
export function lanes(visits: Appointment[]) {
  const sorted = [...visits].sort((a, b) => a.time.localeCompare(b.time));
  const out: { visit: Appointment; lane: number; of: number }[] = [];
  let group: typeof out = [];
  let ends: number[] = [];
  const close = () => { group.forEach((g) => (g.of = ends.length)); out.push(...group); group = []; ends = []; };
  for (const visit of sorted) {
    const start = toMinutes(visit.time);
    if (ends.length && ends.every((e) => e <= start)) close();
    let lane = ends.findIndex((e) => e <= start);
    if (lane < 0) lane = ends.length;
    ends[lane] = start + visit.duration;
    group.push({ visit, lane, of: 1 });
  }
  close();
  return out;
}
