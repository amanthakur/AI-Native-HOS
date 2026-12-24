"use client";

import { useEffect, useRef } from "react";
import { ApprovalCard, BarList, Button, Icon, Markdown, WorkIndicator, toast, type IconSource } from "neev";
import { GoTo } from "@/components/ui/go-to";
import { useAsk } from "@/hooks/use-assistant";
import { useCan, useGo } from "@/hooks/use-session";
import type { Block, Proposal, Row } from "@/lib/assistant/types";
import { fmtTime, fmtWeekday, inr, num } from "@/lib/utils/format";
import { useAssistant, type Turn } from "@/store/assistant";
import { useUi } from "@/store/ui";

export function Thread() {
  const turns = useAssistant((s) => s.turns);
  const last = turns.at(-1);
  const box = useRef<HTMLDivElement>(null);
  // A new question goes to the top, so a long answer is read from its beginning.
  useEffect(() => {
    const turn = box.current?.lastElementChild as HTMLElement | null;
    if (box.current && turn) box.current.scrollTop = turn.offsetTop - box.current.offsetTop - 4;
  }, [last?.id, last?.done]);
  return (
    <div className="thread-log" role="log" aria-label="Conversation with the assistant" aria-live="polite" tabIndex={0} ref={box}>
      {turns.map((t) => <TurnView key={t.id} turn={t} latest={t === last} />)}
    </div>
  );
}

function TurnView({ turn: t, latest }: { turn: Turn; latest: boolean }) {
  const ask = useAsk();
  const { reply } = t;
  return (
    <div className="turn">
      <p className="turn__ask">{t.ask}</p>
      {!t.done ? <WorkIndicator>{reply.read[t.step] ?? reply.read.at(-1) ?? "Thinking"}</WorkIndicator> : (
        <div className="turn__answer">
          {reply.read.length > 0 && <p className="turn__read"><Icon name="check" /><span>{reply.read.join(". ")}</span></p>}
          <Markdown>{reply.text}</Markdown>
          {reply.blocks?.map((b, i) => <BlockView key={i} block={b} turn={t} />)}
          {latest && !!reply.next?.length && !Object.values(t.outcomes).some((o) => o.state === "approved") && <div className="chips">{reply.next.map((n) => <button key={n} type="button" className="chip" onClick={() => ask(n)}>{n}</button>)}</div>}
        </div>
      )}
    </div>
  );
}

function BlockView({ block: b, turn }: { block: Block; turn: Turn }) {
  const open = useUi((s) => s.open);
  const can = useCan();
  const ask = useAsk();
  if (b.kind === "rows") return <div className="answer-card"><ul className="answer-rows">{b.rows.map((r) => <li key={r.id}><RowView row={r} /></li>)}</ul>{b.more && <GoTo className="answer-more" screen={b.more.to.screen} params={b.more.to.params}>{b.more.label}</GoTo>}</div>;
  if (b.kind === "bars") return <div className="answer-card p-4"><BarList title={b.title} valueLabel={b.unit} format={b.money ? inr : num} items={b.items} /></div>;
  if (b.kind === "figures") return <dl className="answer-card grid grid-cols-2 gap-4 p-4">{b.items.map((x) => <div key={x.label}><dt className="quiet">{x.label}</dt><dd className="num m-0 text-lg font-medium">{x.value}</dd></div>)}</dl>;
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
      <span className="grid min-w-0 flex-1"><span className="truncate font-medium">{r.title}</span>{r.detail && <small>{r.detail}</small>}</span>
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
  const run = async () => {
    try {
      settle(turn.id, p.id, { state: "approved", message: await p.run() });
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
        title={p.title} description={p.description} facts={p.facts.map(([label, value]) => ({ label, value }))} approveLabel={p.approveLabel} rejectLabel="Not now" risk={p.irreversible ? "irreversible" : undefined}
        state={!outcome ? "pending" : outcome.state === "approved" ? "approved" : "rejected"}
        approvedMessage={outcome && <Markdown>{outcome.message}</Markdown>} rejectedMessage={outcome?.message}
        onApprove={run} onReject={() => settle(turn.id, p.id, { state: "rejected", message: "Left as it was." })}
      />
      {outcome?.state === "approved" && p.undo && <Button size="sm" variant="ghost" icon="undo" className="justify-self-start" onClick={() => void undo()}>Undo</Button>}
    </div>
  );
}
