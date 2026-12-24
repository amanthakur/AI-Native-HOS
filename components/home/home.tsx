"use client";

import type { CSSProperties, ReactNode } from "react";
import { AskComposer, Button, Icon, type IconSource } from "neev";
import { heartPulse } from "neev/icons";
import { AssistantMark } from "@/components/assistant/panel";
import { GoTo } from "@/components/ui/go-to";
import { useAsk, useAssistantContext } from "@/hooks/use-assistant";
import { useGo } from "@/hooks/use-session";
import { suggestions } from "@/lib/assistant/answer";
import { briefing, type Decision, type Pulse } from "@/lib/assistant/briefing";
import { fmtDate, inr, plural } from "@/lib/utils/format";

/** The start page of every role: what is going on, what waits for a decision, and one place to ask. The figures come after. */
export function Home({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  const c = useAssistantContext();
  const ask = useAsk();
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
        <div className="brief__ask">
          <AskComposer compact onSend={(t) => ask(t)} label="Ask the assistant" placeholder={c.session.base === "patient" ? "Ask, or say what to book" : "Ask, or say what to do"} />
          <div className="brief__foot">
            <div className="chips">{suggestions(c).map((s) => <button key={s} type="button" className="chip chip--dark" onClick={() => ask(s)}>{s}</button>)}</div>
            <p className="brief__note">{fmtDate(c.today)}, from your records. Demo assistant</p>
          </div>
        </div>
      </section>
      {b.decisions.length > 0 && <Decisions items={b.decisions} />}
      {children}
    </div>
  );
}

const ICON: Record<Decision["icon"], IconSource> = { chat: "chat", spark: "spark", undo: "undo", calendar: "calendar", box: "box", clock: "clock", heart: heartPulse, lock: "lock", rupee: "rupee", home: "home" };

function Decisions({ items }: { items: Decision[] }) {
  const ask = useAsk();
  const go = useGo();
  return (
    <section className="needs" aria-labelledby="needs-you">
      <h2 id="needs-you"><AssistantMark size={22} />Waiting for you</h2>
      <ul>
        {items.map((d) => (
          <li key={d.id} className="need" data-tone={d.tone}>
            <Icon name={ICON[d.icon]} />
            <div className="grid min-w-0 gap-0.5"><strong>{d.title}</strong><span>{d.detail}</span></div>
            <Button size="sm" variant={d.tone === "bad" ? "primary" : "secondary"} onClick={() => (d.ask ? ask(d.ask) : go(d.to!.screen, d.to!.params))}>{d.label}<span className="nv-sr-only">: {d.title}</span></Button>
          </li>
        ))}
      </ul>
    </section>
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
