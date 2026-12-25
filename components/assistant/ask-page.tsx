"use client";

import { useEffect } from "react";
import { Button, Icon, Tooltip, useMediaQuery, type IconSource } from "neev";
import { heartPulse } from "neev/icons";
import { OldDemoNotice } from "@/components/dashboard/old-demo-notice";
import { GoTo } from "@/components/ui/go-to";
import { useAsk, useAssistantContext } from "@/hooks/use-assistant";
import { useGo } from "@/hooks/use-session";
import { suggestions } from "@/lib/assistant/answer";
import { briefing, type Decision } from "@/lib/assistant/briefing";
import { useAssistant, useChat } from "@/store/assistant";
import { Composer } from "./composer";
import { DayLine } from "./day-line";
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
  return (
    <div className="ask" data-split={view ? "" : undefined}>
      <section className="ask__chat" aria-label="Chat">
        <header className="ask__head">
          <AssistantMark size={26} busy={chat.turns.at(-1)?.done === false} />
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

/** Before the first message: the day in a sentence, one place to write, and what is waiting. */
function Start() {
  const c = useAssistantContext();
  const ask = useAsk();
  const go = useGo();
  if (!c) return null;
  const b = briefing(c);
  return (
    <div className="start">
      {b.pulse && <DayLine pulse={b.pulse} />}
      <div className="start__in">
        <OldDemoNotice />
        <h1>{b.greeting}</h1>
        <p className="start__lead">{b.lead.map((p, i) => (typeof p === "string" ? <span key={i}>{p}</span> : p.to ? <GoTo key={i} plain className="start__link" screen={p.to.screen} params={p.to.params}>{p.text}</GoTo> : <span key={i}>{p.text}</span>))}</p>
        <Composer start />
        <div className="chips">{suggestions(c).map((s) => <button key={s} type="button" className="chip" onClick={() => ask(s)}>{s}</button>)}</div>
        {b.decisions.length > 0 && (
          <section className="waits" aria-labelledby="needs-you">
            <h2 id="needs-you">Waiting for you</h2>
            <ul>
              {b.decisions.map((d) => (
                <li key={d.id}>
                  <button type="button" data-tone={d.tone} onClick={() => (d.ask ? ask(d.ask) : go(d.to!.screen, d.to!.params))}>
                    <Icon name={ICON[d.icon]} /><span><strong>{d.title}</strong><small>{d.detail}</small></span><em>{d.label}</em><Icon name="chevron-right" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
