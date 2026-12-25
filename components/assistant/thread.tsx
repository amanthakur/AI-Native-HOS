"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { ApprovalCard, Avatar, BarList, Button, Drawer, Icon, Markdown, Textarea, toast, useMediaQuery, type IconSource } from "neev";
import { GoTo } from "@/components/ui/go-to";
import { useAsk, useOnAskPage } from "@/hooks/use-assistant";
import { useCan, useGo, useSession } from "@/hooks/use-session";
import type { Block, Proposal, Row, View } from "@/lib/assistant/types";
import { fmtTime, fmtWeekday, inr, num } from "@/lib/utils/format";
import { useAssistant, useChat, useTurns, type Turn } from "@/store/assistant";
import { useUi } from "@/store/ui";
import { useViewTitle, ViewBody } from "./views";

export function Thread() {
  const turns = useTurns();
  const last = turns.at(-1);
  const box = useRef<HTMLDivElement>(null);
  // A new question goes to the top, so a long answer is read from its beginning.
  useEffect(() => {
    const turn = box.current?.lastElementChild as HTMLElement | null;
    if (box.current && turn) box.current.scrollTop = turn.offsetTop - box.current.offsetTop - 14;
  }, [last?.id, last?.done]);
  return (
    <div className="thread-log" role="log" aria-label="Conversation with the assistant" aria-live="polite" tabIndex={0} ref={box}>
      {turns.map((t) => <TurnView key={t.id} turn={t} latest={t === last} />)}
    </div>
  );
}

/** The first sentence is the answer. It is set large; the rest supports it. */
function split(text: string): [string, string] {
  const m = text.match(/^([^\n]{8,150}?[.!?”])(?<!\bDr\.)(?:\s+|$)([\s\S]*)$/);
  return m ? [m[1], m[2]] : text.length <= 150 && !text.includes("\n") ? [text, ""] : ["", text];
}
const plain = (s: string) => s.replace(/\*\*/g, "");
const undecided = (t: Turn) => (t.reply.blocks ?? []).some((b) => b.kind === "proposal" && !t.outcomes[b.proposal.id]);

function TurnView({ turn: t, latest }: { turn: Turn; latest: boolean }) {
  const ask = useAsk();
  const user = useSession()?.user.name.replace("Dr. ", "") ?? "You";
  const [open, setOpen] = useState(false);
  const { reply } = t;
  const [lead, rest] = split(reply.text);
  const approved = Object.values(t.outcomes).some((o) => o.state === "approved");
  const offers = approved ? reply.then : reply.next;
  // Older answers fold to one line, so the newest one has the room.
  if (!latest && !open)
    return (
      <button type="button" className="turn turn--folded" aria-expanded={false} onClick={() => setOpen(true)}>
        <span><strong>{[t.ask, ...(t.names ?? [])].join(" ")}</strong><small>{plain(lead || rest).slice(0, 140)}</small></span>
        {approved ? <em data-tone="good"><Icon name="check" />Done</em> : undecided(t) && <em>Not decided</em>}
        <Icon name="chevron-down" />
      </button>
    );
  return (
    <div className="turn">
      <div className="turn__ask">
        <Avatar name={user} size="sm" decorative />
        <p><span className="nv-sr-only">You asked: </span>{t.ask}{t.names?.map((n) => <span key={n}> <span className="turn__name">{n}</span></span>)}</p>
        {!latest && <Button size="icon-sm" variant="ghost" icon="chevron-up" aria-label="Fold this answer" onClick={() => setOpen(false)} />}
      </div>
      {!t.done ? <Reading steps={reply.read} step={t.step} /> : (
        <div className="turn__answer">
          {lead && <div className="turn__lead"><Markdown>{lead}</Markdown></div>}
          {rest && <Markdown>{rest}</Markdown>}
          {reply.blocks?.map((b, i) => <BlockView key={i} block={b} turn={t} />)}
          {reply.view && <ViewButton view={reply.view} />}
          {reply.read.length > 0 && <p className="turn__read"><Icon name="check" /><span>{reply.read.join(". ")}</span></p>}
          {latest && !!offers?.length && <div className="chips">{offers.map((n) => <button key={n} type="button" className="chip" onClick={() => ask(n)}>{n}</button>)}</div>}
        </div>
      )}
    </div>
  );
}

/** While it reads: what it is reading, in its own words, and how far it is. */
function Reading({ steps, step }: { steps: string[]; step: number }) {
  return (
    <div className="reading">
      <svg viewBox="0 0 240 40" aria-hidden="true"><path d="M0 24h34l5-3 5 3h6l6-18 9 30 6-12h34l5-3 5 3h6l6-18 9 30 6-12h34l5-3 5 3h6l6-18 9 30 6-12h23" /></svg>
      <ul>{(steps.length ? steps : ["Thinking"]).slice(0, step + 1).map((s, i) => <li key={s} data-done={i < step ? "" : undefined}>{i < step ? <Icon name="check" /> : <i />}{s}</li>)}</ul>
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
  if (b.kind === "figures") return <dl className="figures">{b.items.map((x) => <div key={x.label}><dt>{x.label}</dt><dd className="num">{x.value}</dd>{x.note && <dd>{x.note}</dd>}</div>)}</dl>;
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
