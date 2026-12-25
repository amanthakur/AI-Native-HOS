"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { AiMark, ApprovalCard, Avatar, BarList, Button, ChatThread, Drawer, Icon, Markdown, PromptSuggestions, StatCard, Textarea, WorkIndicator, toast, useMediaQuery, type ChatMessage, type IconSource } from "neev";
import { GoTo } from "@/components/ui/go-to";
import { useAsk, useOnAskPage } from "@/hooks/use-assistant";
import { useCan, useGo } from "@/hooks/use-session";
import type { Block, Proposal, Row, View } from "@/lib/assistant/types";
import { fmtTime, fmtWeekday, inr, num } from "@/lib/utils/format";
import { useAssistant, useChat, useTurns, type Turn } from "@/store/assistant";
import { useUi } from "@/store/ui";
import { AssistantMark } from "./mark";
import { useViewTitle, ViewBody } from "./views";

/** The first sentence is the answer, so it stands alone. The rest supports it. */
function paragraphs(text: string) {
  const m = text.match(/^([^\n]{8,150}?[.!?”])(?<!\bDr\.)\s+([\s\S]+)$/);
  return m ? `${m[1]}\n\n${m[2]}` : text;
}

/** One turn as two of Neev's messages. While it reads, its steps are the agent steps of the message. */
function toMessages(t: Turn): ChatMessage[] {
  const { reply } = t;
  const steps = t.done ? undefined : reply.read.slice(0, t.step + 1).map((label, i) => ({ id: String(i), label, status: i < t.step ? ("done" as const) : ("running" as const) }));
  return [
    { id: `ask-${t.id}`, role: "user", content: [t.ask, ...(t.names ?? [])].join(" · ") },
    { id: `reply-${t.id}`, role: "assistant", content: t.done ? paragraphs(reply.text) : "", status: t.done ? "done" : "streaming", steps, parts: t.done ? [{ id: "work", kind: "reply", data: t.id, placement: "after" }] : undefined },
  ];
}

/** The conversation, on Neev's ChatThread. Cards, plans and follow-ups are parts of its messages. */
export function Thread() {
  const turns = useTurns();
  const full = useOnAskPage();
  const last = turns.at(-1);
  const box = useRef<HTMLDivElement>(null);
  const messages = useMemo(() => turns.flatMap(toMessages), [turns]);
  // The thread follows its end. An answer taller than the screen is read from its question instead.
  useEffect(() => {
    if (!last?.done) return;
    const settle = () => {
      const scroller = box.current?.querySelector<HTMLElement>(".nv-thread__scroll");
      const asked = [...(scroller?.querySelectorAll<HTMLElement>('.nv-msg[data-role="user"]') ?? [])].at(-1);
      if (!scroller || !asked) return;
      const from = asked.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      if (from < 12) scroller.scrollTop += from - 16;
    };
    // Once when the answer lands, and once more when its cards have their full height.
    const [frame, timer] = [requestAnimationFrame(settle), setTimeout(settle, 260)];
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [last?.id, last?.done]);
  return (
    <div className="flex min-h-0 flex-1" ref={box}>
      <ChatThread
        messages={messages} label="Conversation with the assistant" activity="Reading your records"
        avatar={full ? <AiMark size="sm"><AssistantMark size={24} /></AiMark> : undefined}
        renderPart={(part) => { const turn = turns.find((t) => t.id === part.data); return part.kind === "reply" && turn ? <ReplyBody turn={turn} latest={turn === last} /> : null; }}
      />
    </div>
  );
}

function ReplyBody({ turn: t, latest }: { turn: Turn; latest: boolean }) {
  const ask = useAsk();
  const { reply } = t;
  const offers = Object.values(t.outcomes).some((o) => o.state === "approved") ? reply.then : reply.next;
  return (
    <div className="reply">
      {reply.blocks?.map((b, i) => <BlockView key={i} block={b} turn={t} />)}
      {reply.view && <ViewButton view={reply.view} />}
      {reply.read.length > 0 && <WorkIndicator done>{reply.read.join(". ")}</WorkIndicator>}
      {latest && !!offers?.length && <PromptSuggestions layout="chips" label="What to ask next" suggestions={offers.map((prompt) => ({ prompt }))} onPick={ask} />}
    </div>
  );
}

/** Opens the record beside the chat, or over it where there is no room beside. */
function ViewButton({ view }: { view: View }) {
  const show = useAssistant((s) => s.show);
  const beside = useMediaQuery("(min-width: 1200px)");
  const full = useOnAskPage();
  const title = useViewTitle(view);
  const [over, setOver] = useState(false);
  const shown = JSON.stringify(useChat()?.view) === JSON.stringify(view);
  if (beside && full && shown) return null;
  return (
    <>
      <button type="button" className="view-button" onClick={() => (beside && full ? show(view) : setOver(true))}><Icon name={view.kind === "patient" ? "user" : view.kind === "day" ? "calendar" : "doc"} /><span>{title}</span><Icon name="chevron-right" /></button>
      <Drawer open={over} onOpenChange={setOver} title={title}>{over && <ViewBody view={view} />}</Drawer>
    </>
  );
}

function BlockView({ block: b, turn }: { block: Block; turn: Turn }) {
  const open = useUi((s) => s.open);
  const can = useCan();
  const ask = useAsk();
  if (b.kind === "rows") return <div className="answer-card"><ul className="answer-rows">{b.rows.map((r) => <li key={r.id}><RowView row={r} /></li>)}</ul>{b.more && <GoTo className="answer-more" screen={b.more.to.screen} params={b.more.to.params}>{b.more.label}</GoTo>}</div>;
  if (b.kind === "bars") return <div className="answer-card p-4"><BarList title={b.title} valueLabel={b.unit} format={b.money ? inr : num} items={b.items} /></div>;
  if (b.kind === "tiles") return <dl className="tiles">{b.items.map((x) => <div key={x.label} data-tone={x.tone} data-wide={x.wide ? "" : undefined}><dt>{x.tone === "bad" && <Icon name="alert" />}{x.label}</dt><dd>{x.value}</dd></div>)}</dl>;
  if (b.kind === "figures") return <div className="figures">{b.items.map((x) => <StatCard key={x.label} label={x.label} value={x.value} note={x.note} />)}</div>;
  if (b.kind === "slots")
    return (
      <div className="answer-card grid gap-2 p-4">
        <span className="font-medium">{b.name}</span>
        <div className="flex flex-wrap gap-1.5">
          {b.times.map((t) => can("appointments.create")
            ? <button key={t} type="button" className="chip num" aria-label={`Book ${b.name}, ${fmtWeekday(b.date)} at ${fmtTime(t)}`} onClick={() => open({ kind: "new-appointment", defaults: { doctorId: b.doctorId, date: b.date, time: t } })}>{fmtTime(t)}</button>
            : can("portal.book") ? <button key={t} type="button" className="chip num" onClick={() => ask(`Book ${b.name.split(",")[0]} on ${fmtWeekday(b.date).split(", ")[1]} at ${fmtTime(t)}`)}>{fmtTime(t)}</button> : <span key={t} className="chip num">{fmtTime(t)}</span>)}
        </div>
      </div>
    );
  return <ProposalView proposal={b.proposal} turn={turn} />;
}

const TONE: Record<string, IconSource> = { bad: "alert-circle", warn: "alert" };

function RowView({ row: r }: { row: Row }) {
  const open = useUi((s) => s.open);
  const go = useGo();
  const inside = (
    <>
      {r.face && <Avatar name={r.title} size="sm" decorative />}
      <span className="grid min-w-0 flex-1"><span className="truncate font-medium">{r.title}</span>{r.detail && <small>{r.detail}</small>}{r.level !== undefined && <i className="gauge" data-tone={r.tone} style={{ "--level": r.level } as CSSProperties} />}</span>
      {r.value && <span className="answer-value num" data-tone={r.tone}>{r.tone && TONE[r.tone] && <Icon name={TONE[r.tone]} />}{r.value}</span>}
    </>
  );
  if (!r.to && !r.visitId) return <div className="answer-row">{inside}</div>;
  return <button type="button" className="answer-row" onClick={() => (r.visitId ? open({ kind: "view-appointment", id: r.visitId }) : go(r.to!.screen, r.to!.params))}>{inside}<Icon name="chevron-right" className="text-ink-3" /></button>;
}

/** What the assistant would do, with the facts to check. It runs only when the person presses the button. */
function ProposalView({ proposal: p, turn }: { proposal: Proposal; turn: Turn }) {
  const settle = useAssistant((s) => s.settle);
  const outcome = turn.outcomes[p.id];
  const [draft, setDraft] = useState(p.draft?.text ?? "");
  const field = useId();
  const run = async () => {
    try {
      settle(turn.id, p.id, { state: "approved", message: await p.run(p.draft ? draft : undefined) });
    } catch (e) {
      settle(turn.id, p.id, { state: "failed", message: e instanceof Error ? e.message : "It could not be done." });
    }
  };
  const undo = async () => {
    try {
      await p.undo!();
      settle(turn.id, p.id, { state: "undone", message: "Undone. Everything is as it was." });
    } catch (e) {
      toast.error("Could not undo", { description: (e as Error).message });
    }
  };
  return (
    <div className="grid gap-2">
      <ApprovalCard
        title={p.title} description={p.description} facts={p.when ? undefined : p.facts.map(([label, value]) => ({ label, value }))} approveLabel={p.approveLabel} rejectLabel="Not now" risk={p.irreversible ? "irreversible" : undefined}
        state={!outcome ? "pending" : outcome.state === "approved" ? "approved" : "rejected"}
        approvedMessage={outcome && <Markdown>{outcome.message}</Markdown>} rejectedMessage={outcome?.message}
        onApprove={run} onReject={() => settle(turn.id, p.id, { state: "rejected", message: "Left as it was." })}
      >
        {p.when && !outcome && <div className="plan"><When when={p.when} /><dl>{p.facts.filter(([label]) => !["When", "Due", "From"].includes(label) && !(label === "To" && p.when?.from)).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>}
        {p.draft && (outcome ? <p className="draft-done">{draft}</p> : <div className="grid gap-1.5"><label htmlFor={field}>{p.draft.label}</label><Textarea id={field} rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} /></div>)}
      </ApprovalCard>
      {outcome?.state === "approved" && p.undo && <Button size="sm" variant="ghost" icon="undo" className="justify-self-start" onClick={() => void undo()}>Undo</Button>}
    </div>
  );
}

/** The day as a calendar leaf. A move shows both, with the old one faded. */
function When({ when: w }: { when: NonNullable<Proposal["when"]> }) {
  const leaf = (x: { date: string; time?: string }, old?: boolean) => {
    const [weekday, day] = fmtWeekday(x.date).split(", ");
    return <span className="leaf" data-old={old ? "" : undefined}><small>{weekday}</small><strong>{day.split(" ")[0]}</strong><small>{day.split(" ")[1]}</small>{x.time && <em>{fmtTime(x.time)}</em>}</span>;
  };
  return <div className="when">{w.from && <><span className="nv-sr-only">From </span>{leaf(w.from, true)}<Icon name="arrow-right" /><span className="nv-sr-only"> to </span></>}{leaf(w)}</div>;
}
