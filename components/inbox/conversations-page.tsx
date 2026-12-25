"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AiSuggestion, Avatar, Button, ChatComposer, CopyButton, CounterLabel, Drawer, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, EmptyState, Icon, PromptSuggestions, SearchField, Tabs, TabsList, TabsTrigger, toast, useMediaQuery, type SlashCommand } from "neev";
import { AssistantMark } from "@/components/assistant/mark";
import { Facts } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { matches } from "@/components/ui/toolbar";
import { useAsk } from "@/hooks/use-assistant";
import { useBranchList, useList, useLookup, useSettings } from "@/hooks/use-data";
import { useCan, useGo, useLink } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { draftReply } from "@/lib/assistant/briefing";
import { ago, gist, inOrder, laneOf, minutesFrom, topicOf, waitingSince, type Lane } from "@/lib/assistant/inbox";
import { addNote, assignTo, patientSays, returnToAi, sendReply, setStatus, takeOver } from "@/lib/services/conversations";
import { fmtStamp, fmtTime, fmtWeekday, plural } from "@/lib/utils/format";
import { myName } from "@/store/session";
import { useUi } from "@/store/ui";
import type { Conversation } from "@/types";
import { ChatMessages } from "./chat-messages";

const LANES: { id: Lane; label: string }[] = [{ id: "you", label: "Needs you" }, { id: "ai", label: "With AI" }, { id: "done", label: "Done" }];

/** The time, moving on every half minute, so waiting times stay true. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** The shared inbox. It opens on the people who wait for a person, the most urgent first. */
export function ConversationsPage() {
  const router = useRouter();
  const link = useLink();
  const reply = useCan()("conversations.reply");
  const id = useSearchParams().get("id");
  const list = useBranchList("conversations");
  const wide = useMediaQuery("(min-width: 768px)");
  const now = useNow();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Lane>();
  // The first chat opens by itself and then stays, even when an answer moves it to another tab.
  const [firstId] = useState(() => LANES.map((l) => inOrder(list.filter((c) => laneOf(c) === l.id))[0]).find(Boolean)?.id);
  const [side, setSide] = useState(true);
  const [details, setDetails] = useState(false);

  const lane = (l: Lane) => inOrder(list.filter((c) => laneOf(c) === l));
  const counts = { you: list.filter(waitingSince).length, ai: lane("ai").length };
  const chosen = list.find((c) => c.id === id) ?? (tab ? undefined : list.find((c) => c.id === firstId) ?? inOrder(list)[0]);
  const current = tab ?? (chosen ? laneOf(chosen) : "you");
  const shown = query.trim() ? inOrder(list.filter((c) => matches(query, c.name, c.phone, ...c.messages.map((m) => m.text)))) : lane(current);

  const pick = (c: Conversation | undefined) => {
    setTab(undefined);
    router.replace(link("conversations", c ? { id: c.id } : undefined)!, { scroll: false });
  };
  const show = (l: Lane) => {
    const first = lane(l)[0];
    setQuery("");
    if (wide && first) return pick(first);
    pick(undefined);
    setTab(l);
  };
  /** Closing a chat moves on to the next person who waits. */
  const resolve = async (c: Conversation) => {
    const next = lane("you").find((x) => x.id !== c.id);
    await setStatus(c.id, "Resolved");
    toast.success(`${c.name}’s chat is done`, { action: { label: "Undo", onClick: () => { void setStatus(c.id, "Open"); pick(c); } } });
    if (laneOf(c) !== "you") return;
    if (next && wide) pick(next);
    else { pick(undefined); setTab("you"); }
  };

  return (
    <div className="inbox" data-open={id ? "" : undefined} data-side={side && chosen ? "" : undefined}>
      <h1 className="nv-sr-only">Conversations</h1>
      <section className="inbox__list" aria-label="All chats">
        <div className="inbox__filters">
          <SearchField value={query} onChange={setQuery} label="Search all chats" placeholder="Search all chats" />
          {!query.trim() && (
            <Tabs value={current} defaultValue="you" onValueChange={(v) => show(v as Lane)}>
              <TabsList aria-label="Which chats to show">
                {LANES.map((l) => <TabsTrigger key={l.id} value={l.id}>{l.label}{l.id !== "done" && counts[l.id] > 0 && <span className="inbox__count num" data-hot={l.id === "you" ? "" : undefined}>{counts[l.id]}</span>}</TabsTrigger>)}
              </TabsList>
            </Tabs>
          )}
        </div>
        <ul className="inbox__scroll">
          {shown.map((c) => <li key={c.id}><Row conversation={c} now={now} active={chosen?.id === c.id} onPick={() => pick(c)} /></li>)}
          {!shown.length && <li className="p-4">{query.trim() ? <EmptyState icon="search" title="No chat matches" action={<Button size="sm" onClick={() => setQuery("")}>Clear search</Button>} /> : <p className="quiet m-0 text-center">{current === "you" ? "Nobody is waiting." : "Nothing here."}</p>}</li>}
        </ul>
      </section>
      {chosen
        ? <Chat key={chosen.id} conversation={chosen} now={now} canReply={reply} onBack={() => { const l = laneOf(chosen); pick(undefined); setTab(l); }} onResolve={() => void resolve(chosen)} onDetails={() => (window.matchMedia("(min-width: 1280px)").matches ? setSide(!side) : setDetails(true))} />
        : <div className="chat chat--empty"><EmptyState icon="check-circle" title="Nobody is waiting for you" description={counts.ai ? `The AI Receptionist is handling ${plural(counts.ai, "chat")}. It calls you when a person is needed.` : "New messages will show up here."} action={counts.ai ? <Button onClick={() => show("ai")}>See what the AI is doing</Button> : undefined} /></div>}
      {chosen && side && <aside className="inbox__side" aria-label="About this patient"><Details conversation={chosen} /></aside>}
      {chosen && <Drawer open={details} onOpenChange={setDetails} title={chosen.name}><Details conversation={chosen} /></Drawer>}
    </div>
  );
}

function Row({ conversation: c, now, active, onPick }: { conversation: Conversation; now: number; active: boolean; onPick: () => void }) {
  const last = c.messages.findLast((m) => m.from !== "system" && m.from !== "note");
  const wait = waitingSince(c);
  const topic = topicOf(c);
  const who = laneOf(c) === "you" && c.assignee && c.assignee !== myName() ? c.assignee.split(" ")[0] : undefined;
  return (
    <button type="button" className="thread" data-urgent={wait && topic.urgent ? "" : undefined} aria-current={active ? "true" : undefined} onClick={onPick}>
      <Avatar name={c.name} size="md" decorative />
      <span className="grid min-w-0">
        <span className="thread__name">{c.name}</span>
        <span className="thread__preview">{last?.from === "ai" ? "AI: " : last?.from === "human" ? `${last.author === myName() ? "You" : last.author?.split(" ")[0]}: ` : ""}{last?.text}</span>
        {wait && <span className="thread__why">{topic.urgent && <Icon name="alert" />}{c.status === "Human handoff" && c.handoffReason ? c.handoffReason : topic.label}{who && `. With ${who}`}</span>}
      </span>
      <span className="thread__meta num">{wait ? <span className="thread__wait"><span className="nv-sr-only">Waiting </span>{ago(minutesFrom(wait, now))}</span> : fmtStamp(c.messages.at(-1)?.at ?? "")}<CounterLabel count={c.unread} hideZero tone="accent" label="unread" /></span>
    </button>
  );
}

const HINTS = ["I want to book an appointment with a cardiologist.", "Tomorrow morning.", "The first one.", "Please cancel my appointment.", "What are your timings?"];
type Mode = "reply" | "note" | "patient";

function Chat({ conversation: c, now, canReply, onBack, onResolve, onDetails }: { conversation: Conversation; now: number; canReply: boolean; onBack: () => void; onResolve: () => void; onDetails: () => void }) {
  const staff = useList("staff").filter((s) => s.role === "Receptionist" && s.status === "Active");
  const visit = useLookup("appointments")(c.appointmentId);
  const [typing, setTyping] = useState(false);
  const [mode, setMode] = useState<Mode>("reply");
  const [draft, setDraft] = useState({ text: "", key: 0 });
  const lane = laneOf(c);
  const me = myName();
  // Opening a chat is reading it.
  useEffect(() => { if (c.unread && canReply) void api.conversations.update(c.id, { unread: 0 }); }, [c.id, c.unread, canReply]);

  const answer = async (text: string) => {
    // One voice at a time: the AI stops before a person's first message goes in.
    if (c.handler === "ai") await takeOver(c.id);
    else if (!c.assignee) await assignTo(c.id, me);
    await sendReply(c.id, text);
  };
  const send = async (text: string) => {
    const t = text.trim();
    if (!t) return;
    if (mode === "note") { await addNote(c.id, t); setMode("reply"); return; }
    if (mode === "patient") { setTyping(c.handler === "ai"); await patientSays(c.id, t).finally(() => setTyping(false)); return; }
    await answer(t);
  };
  const holder = lane === "done" ? "Done" : c.handler === "ai" ? "With the AI Receptionist" : !c.assignee ? "Nobody has this chat yet" : c.assignee === me ? "With you" : `With ${c.assignee}`;

  return (
    <section className="chat" aria-label={`Chat with ${c.name}`}>
      <header className="chat__head">
        <Button className="chat__back" variant="ghost" size="icon" icon="chevron-left" aria-label="Back to all chats" onClick={onBack} />
        <Avatar name={c.name} size="md" decorative />
        <div className="grid min-w-0 flex-1">
          <h2>{c.name}</h2>
          <span className="chat__holder" data-lane={lane}>{holder}</span>
        </div>
        {canReply && (lane === "done" ? <Button size="sm" onClick={() => void setStatus(c.id, "Open").then(() => (c.handler === "ai" ? takeOver(c.id) : undefined))}>Reopen</Button> : <Button className="chat__done" size="sm" icon="check" aria-label="Mark as done" onClick={onResolve}><span>Mark as done</span></Button>)}
        <Button variant="ghost" size="icon-sm" icon="user" aria-label="About this patient" onClick={onDetails} />
        {canReply && (
          <DropdownMenu>
            <DropdownMenuTrigger variant="ghost" size="icon-sm" aria-label="More for this chat"><Icon name="more" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {c.handler === "ai" ? <DropdownMenuItem icon="user" onSelect={() => void takeOver(c.id)}>Take over from the AI</DropdownMenuItem> : <DropdownMenuItem icon="spark" onSelect={() => { void returnToAi(c.id); toast("Back with the AI Receptionist"); }}>Give back to the AI</DropdownMenuItem>}
              <DropdownMenuItem icon="chat" onSelect={() => setMode("patient")}>Write as the patient (demo)</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Give to</DropdownMenuLabel>
              {staff.map((s) => <DropdownMenuItem key={s.id} icon={s.name === c.assignee ? "check" : "user"} onSelect={() => { void assignTo(c.id, s.name); toast(`${s.name} has this chat now`); }}>{s.name}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>
      <Gist conversation={c} text={gist(c, visit, me, now)} />
      <ChatMessages conversation={c} typing={typing} live />
      {canReply && (
        <footer className="chat__foot">
          {mode === "reply" && <Suggested key={c.messages.length} conversation={c} onSend={(t) => void answer(t)} onEdit={(text) => setDraft((d) => ({ text, key: d.key + 1 }))} />}
          {mode === "patient" && <div className="chat__as"><p><strong>You write as {c.name.split(" ")[0]}.</strong> This is for trying the demo.</p><Button size="xs" onClick={() => setMode("reply")}>Stop</Button></div>}
          {mode === "patient" && c.handler === "ai" && <PromptSuggestions layout="chips" label="What the patient could say" suggestions={HINTS.map((prompt) => ({ prompt }))} onPick={(t) => void send(t)} />}
          <Writer conversation={c} mode={mode} onMode={setMode} draft={draft} onSend={(t) => void send(t)} />
        </footer>
      )}
    </section>
  );
}

/** What the chat is about, in one line, with the one thing that usually comes next. */
function Gist({ conversation: c, text }: { conversation: Conversation; text: string }) {
  const open = useUi((s) => s.open);
  const can = useCan();
  const visit = useLookup("appointments")(c.appointmentId);
  const topic = topicOf(c);
  const waits = !!waitingSince(c);
  return (
    <div className="gist" data-urgent={waits && topic.urgent ? "" : undefined}>
      <AssistantMark size={24} />
      <p>{text}</p>
      {topic.step === "call" && laneOf(c) !== "done" ? <CopyButton value={c.phone} label="Copy number" size="sm" />
        : visit ? <Button size="sm" onClick={() => open({ kind: "view-appointment", id: visit.id })}>See visit</Button>
        : topic.step === "book" && laneOf(c) !== "done" && can("appointments.create") && <Button size="sm" onClick={() => open({ kind: "new-appointment", defaults: { patientId: c.patientId } })}>Book a visit</Button>}
    </div>
  );
}

/** A reply that is ready to go. A person reads it, then sends it or changes it first. */
function Suggested({ conversation: c, onSend, onEdit }: { conversation: Conversation; onSend: (text: string) => void; onEdit: (text: string) => void }) {
  const { name } = useSettings().hospital;
  const [closed, setClosed] = useState(false);
  if (closed || !waitingSince(c)) return null;
  const text = draftReply(c, name);
  return <AiSuggestion className="suggested" title="Suggested reply" acceptLabel="Send" discardLabel="Hide" onAccept={() => { setClosed(true); onSend(text); }} onEdit={() => { setClosed(true); onEdit(text); }} onDiscard={() => setClosed(true)}>{text}</AiSuggestion>;
}

function Writer({ conversation: c, mode, onMode, draft, onSend }: { conversation: Conversation; mode: Mode; onMode: (m: Mode) => void; draft: { text: string; key: number }; onSend: (text: string) => void }) {
  const { hospital } = useSettings();
  const branch = useLookup("branches")(c.branchId);
  const first = c.name.split(" ")[0];
  const commands: SlashCommand[] = [
    ...(branch ? [
      { id: "hours", label: "hours", description: "Opening hours", icon: "clock" as const, insert: `${branch.name} is open from ${fmtTime(branch.opensAt)} to ${fmtTime(branch.closesAt)}. The emergency desk is open at all hours.` },
      { id: "address", label: "address", description: "Where the branch is", icon: "home" as const, insert: `${branch.name} is at ${branch.address}, ${branch.city}. The phone number is ${branch.phone}.` },
    ] : []),
    { id: "bring", label: "bring", description: "What to bring to a visit", icon: "doc", insert: "Please bring a photo ID, earlier reports if you have them, and your current prescriptions." },
    { id: "call", label: "call", description: "Offer a phone call", icon: "chat", insert: `Hello ${first}, this is the front desk at ${hospital.name}. When would be a good time to call you today?` },
    { id: "emergency", label: "emergency", description: "Emergency numbers", icon: "alert", insert: "If this is happening now, please call 112 or 108, or come straight to our emergency entrance." },
  ];
  const label = mode === "note" ? "Note for your team" : mode === "patient" ? `Write as ${first}` : "Reply to the patient";
  const placeholder = mode === "note" ? "Write a note. Only your team sees it" : mode === "patient" ? `What would ${first} write?` : c.handler === "ai" ? "Write to step in. The AI stops when you send" : laneOf(c) === "done" ? "Write to reopen this chat" : `Reply to ${first}`;
  return (
    <ChatComposer
      className="writer" key={mode} onSend={(t) => onSend(t)} label={label} placeholder={placeholder} commands={mode === "reply" ? commands : undefined} draft={draft.text} draftKey={mode === "reply" ? draft.key : undefined}
      tools={mode !== "patient" && <Button size="sm" variant="ghost" icon="lock" aria-pressed={mode === "note"} onClick={() => onMode(mode === "note" ? "reply" : "note")}>{mode === "note" ? "Back to reply" : "Team note"}</Button>}
      disclaimer={mode === "reply" ? "Type / for ready answers. Demo inbox: nothing is sent on WhatsApp." : "Demo inbox: nothing is sent on WhatsApp."}
    />
  );
}

/** The patient beside the chat: the visit, a few facts, and questions for the assistant. */
function Details({ conversation: c }: { conversation: Conversation }) {
  const open = useUi((s) => s.open);
  const go = useGo();
  const can = useCan();
  const ask = useAsk();
  const patient = useLookup("patients")(c.patientId);
  const branch = useLookup("branches")(patient?.branchId);
  const doctor = useLookup("doctors");
  const visit = useLookup("appointments")(c.appointmentId);
  const first = c.name.split(" ")[0];
  return (
    <div className="about">
      <div className="about__who"><Avatar name={c.name} size="lg" decorative /><strong>{c.name}</strong><span className="num">{c.phone}</span></div>
      {visit ? (
        <button type="button" className="about__visit" onClick={() => open({ kind: "view-appointment", id: visit.id })}>
          <span><small>Visit</small><StatusBadge status={visit.status} /></span>
          <strong>{fmtWeekday(visit.date)}, {fmtTime(visit.time)}</strong>
          <span>{doctor(visit.doctorId)?.name}</span>
        </button>
      ) : can("appointments.create") && <Button icon="plus" onClick={() => open({ kind: "new-appointment", defaults: { patientId: c.patientId } })}>Book a visit</Button>}
      {patient ? <Facts items={[["Patient ID", patient.id], ["Age and gender", `${patient.age}, ${patient.gender}`], ["Home branch", branch?.name]]} /> : <p className="quiet m-0">This number belongs to no registered patient.</p>}
      {patient && can("patients.view") && (
        <section aria-label="Ask the assistant" className="about__ask">
          <h3><AssistantMark size={20} />Ask about {first}</h3>
          <PromptSuggestions layout="chips" label={`Questions about ${first}`} suggestions={[{ prompt: "When was the last visit?" }, ...(visit && can("appointments.reschedule") ? [{ prompt: "Move the visit" }] : []), { prompt: "Who is the emergency contact?" }]} onPick={(q) => ask(q, { about: patient.id, names: [patient.name] })} />
        </section>
      )}
      {patient && can("patients.view") && <Button size="sm" variant="ghost" iconEnd="arrow-right" onClick={() => go("patient-profile", { id: patient.id })}>Open the full record</Button>}
    </div>
  );
}
