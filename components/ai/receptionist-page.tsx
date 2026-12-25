"use client";

import { useState } from "react";
import { Button, Combobox, EmptyState, FunnelChart, Icon, SectionMessage, Switch, Textarea, toast } from "neev";
import { useCan } from "@/hooks/use-session";
import { GoTo } from "@/components/ui/go-to";
import { isKind } from "@/lib/utils/kind";
import { ChatMessages } from "@/components/inbox/chat-messages";
import { Kpis, Page, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useAgent, useBranchId, useBranchList, useList, useSettings } from "@/hooks/use-data";
import { sum, useDays, within } from "@/hooks/use-totals";
import { saveSettings, system } from "@/lib/api";
import { patientSays } from "@/lib/services/conversations";
import { addDays, today } from "@/lib/utils/dates";
import { num, pct } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import { ActivityList } from "./activity-list";
import { agentStatus, toggleAgent } from "./agent-card";

export function ReceptionistPage() {
  const agent = useAgent("AG-1");
  const activities = useBranchList("activities").filter((a) => isKind(a.agentId, "AG-1"));
  const month = within(useDays(), { from: addDays(today(), -29), to: today() });
  const now = month.at(-1);
  const handoffs = useBranchList("conversations").filter((c) => c.status === "Human handoff").length;
  const settings = useSettings();
  const anyone = useList("patients").length > 0;
  const can = useCan();
  const manage = can("settings.manage");
  if (!agent) return null;
  const enquiries = sum(month, "aiEnquiries");
  const bookings = sum(month, "aiBooked");

  return (
    <Page
      title="AI Receptionist"
      description="Answers patients, books visits, and knows when to call a person."
      actions={<div className="flex items-center gap-4"><StatusBadge status={agentStatus(agent)} /><Switch label="Answering patients" disabled={!can("ai.manage_agents")} checked={agent.enabled} onCheckedChange={(on) => void toggleAgent(agent, on)} /></div>}
    >
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="grid gap-8">
          <Kpis items={[
            { label: "Bookings today", value: num(now?.aiBooked ?? 0), note: `${pct(now?.aiBooked ?? 0, now?.booked ?? 0)} of today’s bookings` },
            { label: "Chats it is handling", value: num(now?.aiEnquiries ?? 0) },
            { label: "Waiting for a person", value: num(handoffs), note: <GoTo className="font-medium text-accent no-underline hover:text-ink" screen="conversations">Open inbox</GoTo> },
            { label: "Tasks done today", value: num(agent.completed) },
          ]} />
          <Section title="From message to booking" description="Last 30 days, sample totals">
            <FunnelChart title="From message to booking" hideCaption stages={[{ label: "Asked about a visit", value: enquiries }, { label: "Was offered a slot", value: Math.round(bookings + (enquiries - bookings) * 0.55) }, { label: "Booked", value: bookings }]} format={num} />
          </Section>
          <div className="grid gap-8 lg:grid-cols-2">
            <Section title="How it answers" action={<GoTo screen="settings" params={{ section: "ai" }}>All AI settings</GoTo>}>
              {manage ? <Greeting key={settings.ai.greeting} /> : <p className="m-0 text-ink-2">“{settings.ai.greeting}”</p>}
              <ul className="rows">
                <li><span className="grid flex-1">Answer after hours<small className="quiet">When the front desk is closed</small></span><Switch disabled={!manage} aria-label="Answer after hours" checked={settings.ai.afterHours} onCheckedChange={(afterHours) => void saveSettings("ai", { ...settings.ai, afterHours })} /></li>
                <li><span className="grid flex-1">Confirm bookings by itself<small className="quiet">Off, bookings wait as Pending</small></span><Switch disabled={!manage} aria-label="Confirm bookings by itself" checked={settings.appointments.autoConfirm} onCheckedChange={(autoConfirm) => void saveSettings("appointments", { ...settings.appointments, autoConfirm })} /></li>
                <li><span className="grid flex-1">Languages<small className="quiet">This demo answers in English and Hindi</small></span><span className="text-ink-2">{settings.ai.languages.join(", ")}</span></li>
              </ul>
            </Section>
            <Section title="When it calls a person">
              <ul className="m-0 grid list-none gap-2.5 p-0">
                {["Any sign of an emergency. It gives 112 and 108 first.", "Bills, complaints and refunds", "The patient asks for a person", `It did not understand ${settings.ai.handoffAfter} messages in a row`, "No free slot in the next two weeks"].map((x) => <li key={x} className="flex gap-2"><Icon name="arrow-right" className="mt-0.5 shrink-0 text-accent" />{x}</li>)}
              </ul>
              <SectionMessage tone="info" title="It never gives medical advice">Asked about symptoms, results or medicines, it offers a visit with a doctor.</SectionMessage>
            </Section>
          </div>
          <Section title="Recent activity"><ActivityList items={activities} limit={6} /></Section>
        </div>
        {anyone ? <TestPhone /> : <Section title="Try it as a patient"><div className="panel"><EmptyState icon="chat" title="Add a doctor and a patient first" description="The test chat books into this hospital’s own calendar." /></div></Section>}
      </div>
    </Page>
  );
}

function Greeting() {
  const settings = useSettings();
  const [text, setText] = useState(settings.ai.greeting);
  return (
    <div className="grid gap-2">
      <label className="font-medium" htmlFor="greeting">Greeting</label>
      <Textarea id="greeting" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      {text.trim() !== settings.ai.greeting && <div className="flex gap-2"><Button size="sm" variant="primary" disabled={!text.trim()} onClick={async () => { await saveSettings("ai", { ...settings.ai, greeting: text.trim() }); toast.success("Greeting saved"); }}>Save greeting</Button><Button size="sm" variant="ghost" onClick={() => setText(settings.ai.greeting)}>Undo</Button></div>}
    </div>
  );
}

const STARTERS = ["I want to book an appointment with a cardiologist.", "My child needs a vaccination tomorrow", "Can I reschedule my visit?", "How much is a skin consultation?", "Mujhe dil ke doctor ko dikhana hai", "I have chest pain"];

/** Chat as a patient. Bookings made here are real records in the demo: they show up in the calendar. */
function TestPhone() {
  const patients = useList("patients");
  const conversations = useList("conversations");
  const branchId = useBranchId();
  const open = useUi((s) => s.open);
  const enabled = useAgent("AG-1")?.enabled;
  const [patientId, setPatient] = useState(() => (patients.find((p) => p.age > 17 && (branchId === "all" || p.branchId === branchId) && !conversations.some((c) => c.patientId === p.id)) ?? patients[0]).id);
  const [conversationId, setConversation] = useState<string>();
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const patient = patients.find((p) => p.id === patientId);
  const chat = conversations.find((c) => c.id === conversationId);

  const send = async (message: string) => {
    if (!message.trim() || !patient || typing) return;
    setText("");
    setTyping(true);
    try {
      const id = chat?.id ?? (await system.conversations.create({ patientId: patient.id, name: patient.name, phone: patient.phone, branchId: patient.branchId, status: "Open", handler: "ai", unread: 0, messages: [], memory: { step: "idle" } })).id;
      setConversation(id);
      await patientSays(id, message.trim());
    } finally {
      setTyping(false);
    }
  };
  const restart = () => { setConversation(undefined); setText(""); };

  return (
    <Section title="Try it as a patient" description="A scripted demo. It uses the live calendar, not an AI model." className="order-first xl:sticky xl:top-20 xl:order-none" action={chat && <Button size="sm" variant="ghost" icon="refresh" onClick={restart}>Start again</Button>}>
      <Combobox aria-labelledby="as-patient" value={patientId} onChange={(v: string | null) => { if (v) { setPatient(v); restart(); } }} options={patients.map((p) => ({ value: p.id, label: p.name, description: p.phone }))} />
      <span id="as-patient" className="nv-sr-only">Chat as this patient</span>
      <div className="phone chat">
        {chat ? <ChatMessages conversation={chat} typing={typing && chat.handler === "ai"} live /> : (
          <div className="chat__body justify-end">
            <p className="chat__event">Say what {patient?.name.split(" ")[0]} would write on WhatsApp</p>
            {STARTERS.map((s) => <Button key={s} className="h-auto self-end py-2 text-start whitespace-normal" onClick={() => void send(s)}>{s}</Button>)}
          </div>
        )}
        {chat?.appointmentId && <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2 text-sm"><span className="flex items-center gap-2"><Icon name="check-circle" className="text-success" />{chat.appointmentId} is in the calendar</span><Button size="xs" onClick={() => open({ kind: "view-appointment", id: chat.appointmentId! })}>View booking</Button></div>}
        {chat?.handler === "human" && <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2 text-sm"><span>The front desk has this chat now</span><GoTo className="font-medium text-accent no-underline hover:text-ink" screen="conversations" params={{ id: chat.id }}>Open in inbox</GoTo></div>}
        <div className="chat__foot">
          {!enabled && <p className="m-0 text-sm text-warning">The AI Receptionist is paused, so nobody answers here.</p>}
          <div className="chat__compose">
            <Textarea aria-label="Message as the patient" rows={1} placeholder="Type a message" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }} />
            <Button variant="primary" size="icon" icon="send" aria-label="Send" disabled={!text.trim() || typing} onClick={() => void send(text)} />
          </div>
        </div>
      </div>
    </Section>
  );
}
