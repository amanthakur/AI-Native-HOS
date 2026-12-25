"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Avatar, Icon } from "neev";
import { useAsk, useAssistantContext } from "@/hooks/use-assistant";
import type { Beat, Pulse } from "@/lib/assistant/briefing";
import { fmtTime, inr, plural } from "@/lib/utils/format";
import { useUi } from "@/store/ui";

const [W, H, BASE] = [1000, 132, 104];
const RISE = BASE - 34;

/** Rest on the busiest useful moment: now, or the next hour with someone in it. */
function firstPick(points: Beat[]) {
  const now = points.findIndex((p) => p.state === "now");
  const next = points.findIndex((p, i) => i >= Math.max(0, now) && p.value > 0);
  return next >= 0 ? next : Math.max(0, points.findLastIndex((p) => p.value > 0));
}

/** The day as a heartbeat that can be moved through. Each beat holds the people of that hour, and opens a chat about them. */
export function Day({ pulse: p }: { pulse: Pulse }) {
  const [pick, setPick] = useState(() => firstPick(p.points));
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const step = W / p.points.length;
  const top = Math.max(1, ...p.points.map((x) => x.value));
  const tall = (x: Beat) => (x.value / top) * RISE;
  const say = (n: number) => (p.money ? inr(n) : plural(n, p.unit));
  const now = p.points.findIndex((x) => x.state === "now");
  const gone = p.part === undefined || now < 0 ? (p.points[0]?.state === "next" ? 0 : 1) : (now + p.part) / p.points.length;
  const d = `M0 ${BASE} ${p.points.map((x, i) => {
    const [from, h] = [i * step, tall(x)];
    const dip = 6 + 12 * (h / RISE);
    return h ? `H${from + step * 0.32} q${step * 0.05} ${-h * 0.06} ${step * 0.07} ${h * 0.12} L${from + step * 0.5} ${BASE - h} L${from + step * 0.6} ${BASE + dip} l${step * 0.06} ${-dip} H${from + step}` : `H${from + step}`;
  }).join(" ")}`;
  const later = (i: number) => { clearTimeout(timer.current); timer.current = setTimeout(() => setPick(i), 70); };
  const every = p.points.length > 12 ? 3 : 1;
  return (
    <div className="day" style={{ "--gone": `${gone * W}px`, "--n": p.points.length } as CSSProperties}>
      <div className="day__plot" role="group" aria-label={`${p.title}. ${say(p.points.reduce((n, x) => n + x.value, 0))} in all`} onPointerLeave={() => clearTimeout(timer.current)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"><path data-part="next" d={d} /><path data-part="past" d={d} /></svg>
        {gone > 0 && gone < 1 && <i className="day__now" style={{ left: `${gone * 100}%`, top: `${(BASE / H) * 100}%` }} />}
        <div className="day__beats">
          {p.points.map((x, i) => (
            <button key={x.label} type="button" aria-pressed={i === pick} aria-label={`${x.label}, ${say(x.value)}`} data-state={x.state} onClick={() => setPick(i)} onPointerEnter={(e) => e.pointerType === "mouse" && later(i)}>
              {x.value > 0 && x.people && <b aria-hidden="true" style={{ top: `${((BASE - tall(x)) / H) * 100}%` }}>{x.value}</b>}
              <small aria-hidden="true" data-some={(p.points.length - 1 - i) % every ? "" : undefined} data-odd={i % 2 ? "" : undefined}>{x.label}</small>
            </button>
          ))}
        </div>
      </div>
      <Peek beat={p.points[pick]} say={say} />
    </div>
  );
}

/** Who or what the chosen beat holds. */
function Peek({ beat: x, say }: { beat: Beat; say: (n: number) => string }) {
  const ask = useAsk();
  const c = useAssistantContext();
  const open = useUi((s) => s.open);
  if (!c) return null;
  return (
    <div className="day__peek" key={x.label}>
      <p><strong>{x.label}</strong><span>{x.value ? say(x.value) : x.people ? "Nobody booked" : "Nothing"}</span></p>
      {x.people?.map((v) => (
        <button key={v.visitId} type="button" className="day__who" onClick={() => (c.can("patients.view") ? ask(c.can("patients.view_medical_history") ? "Prepare me for this patient" : "Tell me about this patient", { about: v.patientId, names: [v.name] }) : open({ kind: "view-appointment", id: v.visitId }))}>
          <Avatar name={v.name} size="sm" decorative /><span>{v.name}<small>{fmtTime(v.time)}, {v.status === "Checked in" ? "waiting" : v.status.toLowerCase()}</small></span>
        </button>
      ))}
      {x.ask && <button type="button" className="day__who" onClick={() => ask(x.ask!)}><Icon name="chat" /><span>Ask about it</span></button>}
    </div>
  );
}
