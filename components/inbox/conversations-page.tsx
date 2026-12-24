"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AiSuggestion, Avatar, Button, ChipGroup, CounterLabel, Drawer, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, EmptyState, Icon, SearchField, SectionMessage, SegmentedControl, Textarea, toast } from "neev";
import { draftReply } from "@/lib/assistant/briefing";
import { useCan, useLink } from "@/hooks/use-session";
import { PatientCard } from "@/components/patients/patient-card";
import { Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { matches } from "@/components/ui/toolbar";
import { useBranchList, useList, useLookup, useSettings } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { addNote, assignTo, patientSays, returnToAi, sendReply, setStatus, takeOver } from "@/lib/services/conversations";
import { fmtStamp, fmtTime, fmtWeekday } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { Conversation, ConversationStatus } from "@/types";
import { ChatMessages } from "./chat-messages";

const FILTERS: ConversationStatus[] = ["Open", "Pending", "Human handoff", "Resolved"];
const lastAt = (c: Conversation) => c.messages.at(-1)?.at ?? "";

export function ConversationsPage() {
  const router = useRouter();
  const link = useLink();
  const id = useSearchParams().get("id");
  const list = useBranchList("conversations");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string[]>([]);
  const [details, setDetails] = useState(false);

  const shown = list.filter((c) => matches(query, c.name, c.phone, ...c.messages.map((m) => m.text)) && (!filter.length || filter.includes(c.status))).sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
  // On a wide screen the first chat opens by itself; a phone shows the list first.
  const current = list.find((c) => c.id === id) ?? shown[0];
  const pick = (c: Conversation | null) => {
    router.replace(link("conversations", c ? { id: c.id } : undefined)!, { scroll: false });
    if (c?.unread) void api.conversations.update(c.id, { unread: 0 });
  };

  return (
    <div className="inbox" data-open={id ? "" : undefined}>
      <h1 className="nv-sr-only">Conversations</h1>
      <section className="inbox__list" aria-label="Conversations">
        <div className="inbox__filters">
          <SearchField value={query} onChange={setQuery} label="Search conversations" placeholder="Search name, phone or message" />
          <ChipGroup label="Status" multiple={false} value={filter} onValueChange={setFilter} options={FILTERS.map((f) => ({ value: f, label: f === "Human handoff" ? "Handoff" : f, count: list.filter((c) => c.status === f).length }))} />
        </div>
        <ul className="inbox__scroll">
          {shown.map((c) => {
            const last = c.messages.findLast((m) => m.from !== "system" && m.from !== "note");
            return (
              <li key={c.id}>
                <button type="button" className="thread" aria-current={current?.id === c.id ? "true" : undefined} onClick={() => pick(c)}>
                  <Avatar name={c.name} size="md" decorative />
                  <span className="grid min-w-0">
                    <span className="thread__name">{c.name}</span>
                    <span className="thread__preview">{last?.from === "ai" ? "AI: " : last?.from === "human" ? "You: " : ""}{last?.text}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-xs text-ink-2">{c.handler === "ai" ? <><Icon name="spark" className="text-accent" />AI Receptionist</> : <><Icon name="user" />{c.assignee ?? "Not assigned"}</>}</span>
                  </span>
                  <span className="thread__meta">{fmtStamp(lastAt(c))}{c.status === "Human handoff" && <span className="text-danger">Handoff</span>}<CounterLabel count={c.unread} hideZero tone="accent" label="unread" /></span>
                </button>
              </li>
            );
          })}
          {!shown.length && <li className="p-4"><EmptyState icon="search" title="No conversation matches" action={<Button size="sm" onClick={() => { setQuery(""); setFilter([]); }}>Clear search</Button>} /></li>}
        </ul>
      </section>
      {current ? <Chat key={current.id} conversation={current} onBack={() => pick(null)} onDetails={() => setDetails(true)} /> : <div className="chat place-content-center"><EmptyState icon="chat" title="No conversations at this branch" /></div>}
      {current && <aside className="inbox__side" aria-label="Patient details"><Details conversation={current} /></aside>}
      {current && <Drawer open={details} onOpenChange={setDetails} title={current.name}><Details conversation={current} /></Drawer>}
    </div>
  );
}

function Chat({ conversation: c, onBack, onDetails }: { conversation: Conversation; onBack: () => void; onDetails: () => void }) {
  const staff = useList("staff").filter((s) => s.role === "Receptionist" && s.status === "Active");
  const reply = useCan()("conversations.reply");
  const [typing, setTyping] = useState(false);
  const say = async (text: string) => {
    setTyping(c.handler === "ai");
    await patientSays(c.id, text).finally(() => setTyping(false));
  };
  return (
    <section className="chat" aria-label={`Chat with ${c.name}`}>
      <header className="chat__head">
        <Button className="chat__back" variant="ghost" size="icon" icon="chevron-left" aria-label="Back to conversations" onClick={onBack} />
        <div className="grid min-w-0 flex-1">
          <h2 className="m-0 truncate text-base font-medium">{c.name}</h2>
          <span className="quiet num">{c.phone}</span>
        </div>
        <span className="hidden sm:block"><StatusBadge status={c.status} /></span>
        {reply && <DropdownMenu>
          <DropdownMenuTrigger variant="secondary" size="sm" iconEnd="chevron-down">{c.assignee?.split(" ")[0] ?? "Assign"}</DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Assign to</DropdownMenuLabel>
            {staff.map((s) => <DropdownMenuItem key={s.id} icon={s.name === c.assignee ? "check" : "user"} onSelect={() => { void assignTo(c.id, s.name); toast(`Assigned to ${s.name}`); }}>{s.name}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>}
        {reply && <Button size="sm" onClick={() => setStatus(c.id, c.status === "Resolved" ? "Open" : "Resolved")}>{c.status === "Resolved" ? "Reopen" : "Resolve"}</Button>}
        <Button className="chat__details" variant="ghost" size="icon" icon="info" aria-label="Patient details" onClick={onDetails} />
      </header>
      <ChatMessages conversation={c} typing={typing} live />
      {reply && <Composer conversation={c} onPatient={say} />}
    </section>
  );
}

const HINTS = ["I want to book an appointment with a cardiologist.", "Tomorrow morning.", "The first one.", "Please cancel my appointment.", "What are your timings?"];

/** Replies go out only after someone takes over, so a person and the AI never answer at once. */
function Composer({ conversation: c, onPatient }: { conversation: Conversation; onPatient: (text: string) => Promise<void> }) {
  const [mode, setMode] = useState("reply");
  const [text, setText] = useState("");
  const ai = c.handler === "ai";
  const active = ai && mode === "reply" ? "patient" : mode;

  const send = () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    if (active === "note") void addNote(c.id, t);
    else if (active === "patient") void onPatient(t);
    else void sendReply(c.id, t);
  };
  const label = active === "note" ? "Internal note" : active === "patient" ? "Message as the patient" : "Reply to the patient";

  return (
    <footer className="chat__foot">
      {ai ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-accent-soft px-3 py-2">
          <span className="flex items-center gap-2"><Icon name="spark" className="text-accent" />The AI Receptionist is handling this chat.</span>
          <Button size="sm" variant="primary" onClick={() => { setMode("reply"); void takeOver(c.id); toast("You are handling this chat now"); }}>Take over</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="quiet">{c.handoffReason ? `Handed over: ${c.handoffReason.toLowerCase()}.` : "A person is handling this chat."}</span>
          <Button size="sm" icon="spark" onClick={() => { void returnToAi(c.id); toast("Returned to the AI Receptionist"); }}>Return to AI</Button>
        </div>
      )}
      {!ai && active === "reply" && !text && <Draft key={c.messages.length} conversation={c} onUse={setText} />}
      <SegmentedControl size="sm" label="What to write" value={active} onValueChange={setMode} options={[{ value: "reply", label: "Reply", disabled: ai }, { value: "note", label: "Internal note" }, { value: "patient", label: "Play the patient" }]} />
      <div className="chat__compose">
        <Textarea aria-label={label} rows={1} value={text} placeholder={active === "note" ? "Only your team sees this" : active === "patient" ? "Type what the patient would say" : "Write a reply"} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <Button variant="primary" size="icon" icon={active === "note" ? "check" : "send"} aria-label={active === "note" ? "Save note" : "Send"} disabled={!text.trim()} onClick={send} />
      </div>
      {active === "patient" && ai && <div className="flex flex-wrap gap-1.5">{HINTS.map((h) => <Button key={h} size="xs" onClick={() => onPatient(h)}>{h}</Button>)}</div>}
      <span className="quiet">Demo inbox. Nothing is sent on WhatsApp.</span>
    </footer>
  );
}

/** A first draft from the assistant. It only fills the box: a person reads it and presses Send. */
function Draft({ conversation: c, onUse }: { conversation: Conversation; onUse: (text: string) => void }) {
  const { name } = useSettings().hospital;
  const [closed, setClosed] = useState(false);
  if (closed || c.status === "Resolved" || c.messages.findLast((m) => m.from === "patient" || m.from === "human")?.from !== "patient") return null;
  const text = draftReply(c, name);
  return <AiSuggestion title="Suggested reply" acceptLabel="Use this draft" discardLabel="Dismiss" onAccept={() => onUse(text)} onDiscard={() => setClosed(true)}>{text}</AiSuggestion>;
}

function Details({ conversation: c }: { conversation: Conversation }) {
  const open = useUi((s) => s.open);
  const patient = useLookup("patients")(c.patientId);
  const doctor = useLookup("doctors");
  const visit = useLookup("appointments")(c.appointmentId);
  return (
    <div className="grid gap-6">
      {patient ? <PatientCard patient={patient} /> : <p className="quiet m-0">{c.phone} is not a registered patient.</p>}
      {c.handoffReason && c.status === "Human handoff" && <SectionMessage tone="warning" title="Needs a person">{c.handoffReason}</SectionMessage>}
      <Section title="Appointment">
        {visit ? (
          <button type="button" className="panel grid w-full cursor-pointer gap-1 text-start text-ink" onClick={() => open({ kind: "view-appointment", id: visit.id })}>
            <span className="flex justify-between gap-2"><strong className="num font-medium">{visit.id}</strong><StatusBadge status={visit.status} /></span>
            <span>{doctor(visit.doctorId)?.name}</span>
            <span className="quiet">{fmtWeekday(visit.date)} at {fmtTime(visit.time)}</span>
          </button>
        ) : <p className="quiet m-0">No linked appointment.</p>}
      </Section>
    </div>
  );
}
