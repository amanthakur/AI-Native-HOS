"use client";

import type { CSSProperties, ReactNode } from "react";
import { GoTo } from "@/components/ui/go-to";
import { useAssistantContext } from "@/hooks/use-assistant";
import { briefing, type Pulse } from "@/lib/assistant/briefing";
import { inr, plural } from "@/lib/utils/format";

/** The dashboard of every role: the day in a sentence, then the figures. Questions and decisions are on the Ask page. */
export function Home({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  const c = useAssistantContext();
  if (!c) return null;
  const b = briefing(c);
  return (
    <div className="page home">
      <section className="brief" aria-label="Briefing" data-plain={b.pulse ? undefined : ""}>
        <div className="brief__text">
          <div className="brief__top"><h1>{b.greeting}</h1>{actions && <div className="brief__actions">{actions}</div>}</div>
          <p className="brief__lead">{b.lead.map((p, i) => (typeof p === "string" ? <span key={i}>{p}</span> : p.to ? <GoTo key={i} plain className="brief__link" screen={p.to.screen} params={p.to.params}>{p.text}</GoTo> : <span key={i}>{p.text}</span>))}</p>
        </div>
        {b.pulse && <PulseChart pulse={b.pulse} />}
      </section>
      {children}
    </div>
  );
}

/** The day as beats: gone, now and still to come. */
function PulseChart({ pulse: p }: { pulse: Pulse }) {
  const top = Math.max(1, ...p.points.map((x) => x.value));
  const say = (n: number) => (p.money ? inr(n) : plural(n, p.unit));
  const total = p.points.reduce((n, x) => n + x.value, 0);
  const every = p.points.length > 12 ? 3 : p.points.length > 8 ? 2 : 1;
  return (
    <figure className="pulse">
      <figcaption>{p.title}</figcaption>
      <ol style={{ "--n": p.points.length } as CSSProperties} aria-label={`${p.title}: ${say(total)} in all`}>
        {p.points.map((x, i) => (
          <li key={x.label} data-state={x.state} data-zero={x.value ? undefined : ""} title={`${x.label}: ${say(x.value)}`} style={{ "--h": x.value / top, "--i": i } as CSSProperties}>
            <span className="nv-sr-only">{x.label}: {say(x.value)}</span>
            <i aria-hidden="true" />
            {(p.points.length - 1 - i) % every === 0 && <small aria-hidden="true">{x.label}</small>}
          </li>
        ))}
      </ol>
    </figure>
  );
}
