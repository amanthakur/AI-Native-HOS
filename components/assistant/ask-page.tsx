"use client";

import { useEffect, useMemo, type CSSProperties } from "react";
import { Button, Icon, Tooltip, useMediaQuery, type IconSource } from "neev";
import { heartPulse } from "neev/icons";
import { OldDemoNotice } from "@/components/dashboard/old-demo-notice";
import { GoTo } from "@/components/ui/go-to";
import { useAsk, useAssistantContext } from "@/hooks/use-assistant";
import { useGo } from "@/hooks/use-session";
import { answer, suggestions } from "@/lib/assistant/answer";
import { briefing, type Decision } from "@/lib/assistant/briefing";
import type { AssistantContext } from "@/lib/assistant/context";
import { useAssistant, useChat } from "@/store/assistant";
import { Composer } from "./composer";
import { Day } from "./day";
import { AssistantMark } from "./mark";
import { Thread } from "./thread";
import { useViewTitle, ViewBody } from "./views";

/** The first page of every role. Ask on the left; what the answer is about opens on the right and stays live. */
export function AskPage() {
  const chat = useChat();
  const { setOpen, start, remove, show } = useAssistant();
  const wide = useMediaQuery("(min-width: 1200px)");
  // The narrow panel would show the same chat twice.
  useEffect(() => setOpen(false), [setOpen]);
  const view = wide ? chat?.view : undefined;
  const viewTitle = useViewTitle(view);
  if (!chat) return <Start />;
  const busy = chat.turns.at(-1)?.done === false;
  return (
    <div className="ask" data-split={view ? "" : undefined}>
      <section className="ask__chat" aria-label="Chat">
        <header className="ask__head" data-busy={busy ? "" : undefined}>
          <AssistantMark size={28} busy={busy} />
          <h1>{chat.title}</h1>
          <Button size="sm" icon="plus" onClick={start}>New chat</Button>
          <Tooltip content="Delete this chat" describes={false}><Button size="icon-sm" variant="ghost" icon="trash" aria-label="Delete this chat" onClick={() => remove(chat.id)} /></Tooltip>
        </header>
        <Thread />
        <div className="ask__foot"><Composer compact autoFocus={wide} /></div>
      </section>
      {view && (
        <aside className="ask__view" aria-label={viewTitle}>
          <header><h2>{view.kind === "patient" ? "Patient record" : viewTitle}</h2><Button size="icon-sm" variant="ghost" icon="close" aria-label={`Close ${viewTitle}`} onClick={() => show(undefined)} /></header>
          <div className="ask__scroll" key={`${chat.id}${JSON.stringify(view).slice(0, 80)}`} tabIndex={0} role="region" aria-label={`${viewTitle}, details`}><ViewBody view={view} /></div>
        </aside>
      )}
    </div>
  );
}

const ICON: Record<Decision["icon"], IconSource> = { chat: "chat", spark: "spark", undo: "undo", calendar: "calendar", box: "box", clock: "clock", heart: heartPulse, lock: "lock", rupee: "rupee", home: "home" };
const light = (h: number) => (h < 5 || h >= 20 ? "night" : h < 11 ? "morning" : h < 16 ? "day" : "evening");

/** Before the first message: the day to move through, one place to write, and the work that is already prepared. */
function Start() {
  const c = useAssistantContext();
  const ask = useAsk();
  if (!c) return null;
  const b = briefing(c);
  const points = b.pulse?.points ?? [];
  const now = points.findIndex((p) => p.state === "now");
  // The light in the room sits over the current hour and takes the colour of the time of day.
  const sun = b.pulse?.part === undefined || now < 0 ? (points.at(-1)?.state === "now" ? 94 : 72) : ((now + b.pulse.part) / points.length) * 100;
  return (
    <div className="start">
      <OldDemoNotice />
      <section className="stage" data-light={light(c.now.getHours())} style={{ "--sun": `${sun}%` } as CSSProperties} aria-label="Today">
        <div className="stage__in stage__words">
          <h1>{b.greeting}</h1>
          <p>{b.lead.map((p, i) => (typeof p === "string" ? <span key={i}>{p}</span> : p.to ? <GoTo key={i} plain className="stage__link" screen={p.to.screen} params={p.to.params}>{p.text}</GoTo> : <span key={i}>{p.text}</span>))}</p>
        </div>
        {b.pulse && <Day pulse={b.pulse} />}
        <div className="stage__in stage__ask">
          <Composer compact start />
          <div className="chips">{suggestions(c).map((s) => <button key={s} type="button" className="chip chip--dark" onClick={() => ask(s)}>{s}</button>)}</div>
        </div>
      </section>
      {b.decisions.length > 0 && <Ready items={b.decisions} c={c} />}
    </div>
  );
}

/** What the assistant has worked out already. A card with a plan is one yes away; the facts are shown before it runs. */
function Ready({ items, c }: { items: Decision[]; c: AssistantContext }) {
  const ask = useAsk();
  const go = useGo();
  const plans = useMemo(() => new Map(items.map((d) => {
    const found = d.ask ? (answer(d.ask, c).blocks ?? []).flatMap((x) => (x.kind === "proposal" ? [x.proposal] : [])) : [];
    return [d.id, found];
  })), [items, c]);
  return (
    <section className="ready" aria-labelledby="needs-you">
      <h2 id="needs-you">Waiting for you</h2>
      <ul>
        {items.map((d) => {
          const plan = plans.get(d.id) ?? [];
          return (
            <li key={d.id}>
              <button type="button" data-tone={d.tone} onClick={() => (d.ask ? ask(d.ask) : go(d.to!.screen, d.to!.params))}>
                <span className="ready__icon"><Icon name={ICON[d.icon]} /></span>
                <strong>{d.title}</strong>
                <small>{d.detail}</small>
                <em>{plan.length ? <><Icon name="check-circle" />Prepared. Review it</> : <>{d.label}<Icon name="arrow-right" /></>}</em>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
