import type { CSSProperties } from "react";
import type { Pulse } from "@/lib/assistant/briefing";
import { inr, plural } from "@/lib/utils/format";

const [W, H, BASE] = [1000, 120, 78];

/** The day as a heartbeat: each hour is a beat, as tall as it is busy. Solid is over, faint is still to come. */
export function DayLine({ pulse: p }: { pulse: Pulse }) {
  const step = W / p.points.length;
  const top = Math.max(1, ...p.points.map((x) => x.value));
  const say = (n: number) => (p.money ? inr(n) : plural(n, p.unit));
  const beat = (i: number) => {
    const [x, h] = [i * step, (p.points[i].value / top) * (BASE - 12)];
    return h ? `H${x + step * 0.3} l${step * 0.07} ${h * 0.09} l${step * 0.1} ${-h * 1.09} l${step * 0.12} ${h * 1.32} l${step * 0.08} ${-h * 0.32} H${x + step}` : `H${x + step}`;
  };
  const now = p.points.findIndex((x) => x.state === "now");
  // How much of the drawing is behind us. Charts of whole days are all in the past.
  const open = p.points[0]?.state === "next" ? 0 : 1;
  const gone = p.part === undefined || now < 0 ? open : (now + p.part) / p.points.length;
  const d = `M0 ${BASE} ${p.points.map((_, i) => beat(i)).join(" ")}`;
  const every = p.points.length > 12 ? 3 : 2;
  return (
    <figure className="dayline">
      <div className="dayline__plot">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <path data-part="next" d={d} />
        <path data-part="past" d={d} style={{ "--gone": `${gone * W}px` } as CSSProperties} />
      </svg>
      {gone > 0 && gone < 1 && <i style={{ left: `${gone * 100}%`, top: `${(BASE / H) * 100}%` }} />}
      </div>
      <ol aria-label={`${p.title}: ${say(p.points.reduce((n, x) => n + x.value, 0))} in all`}>
        {p.points.map((x, i) => <li key={x.label} title={`${x.label}: ${say(x.value)}`}><span className="nv-sr-only">{x.label}: {say(x.value)}</span>{(p.points.length - 1 - i) % every === 0 && <small aria-hidden="true">{x.label}</small>}</li>)}
      </ol>
      <figcaption>{p.title}</figcaption>
    </figure>
  );
}
