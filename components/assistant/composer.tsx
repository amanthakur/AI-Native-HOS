"use client";

import { useEffect, useRef, useState } from "react";
import { AskComposer, Icon, type AskExtras } from "neev";
import { useAsk, useAssistantContext, useMentions } from "@/hooks/use-assistant";
import { understand } from "@/lib/assistant/understand";
import { useAssistant, useChat, useTurns } from "@/store/assistant";

/** What a message becomes when someone picks a name and types nothing else. */
const ALONE: Record<string, (label: string) => string> = {
  Patients: () => "Tell me about this patient", Doctors: (n) => `Show ${n}’s day`, Products: (n) => `How much ${n} is left?`, Hospitals: (n) => `Tell me about ${n}`, Invoices: (n) => `Show ${n}`,
};

/** The message box. It says what it understood while people type, "@" picks a name, and the patient of the chat stays in view. */
export function Composer({ compact, autoFocus, start }: { compact?: boolean; autoFocus?: boolean; /** On the first page, where it stands alone. */ start?: boolean }) {
  const ask = useAsk();
  const c = useAssistantContext();
  const mentions = useMentions();
  const chat = useChat();
  const turns = useTurns();
  const forget = useAssistant((s) => s.forget);
  const [draft, setDraft] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!c) return null;
  const about = c.can("patients.view") ? c.find("patients", chat?.memory.about) : undefined;
  const send = (words: string, { mentions: picked }: AskExtras) => {
    clearTimeout(timer.current);
    setDraft("");
    const patients = picked.filter((m) => m.group === "Patients");
    const others = picked.filter((m) => m.group !== "Patients");
    const text = words ? [words, ...others.map((m) => m.label)].join(" ") : ALONE[picked[0].group ?? ""](picked[0].label);
    ask(text, { about: patients[0]?.id, names: patients.map((m) => m.label) });
  };
  const typed = (e: React.FormEvent) => {
    const { value } = e.target as HTMLTextAreaElement;
    clearTimeout(timer.current);
    // A picked name is not in the words, so a guess without it could be about the wrong person.
    timer.current = setTimeout(() => setDraft(box.current?.querySelector(".nv-ask__field button") ? "" : value), value ? 160 : 0);
  };
  return (
    <div className="composer" data-start={start ? "" : undefined} ref={box} onInput={typed}>
      {draft && <SenseTray text={draft} onTry={(t) => { setDraft(""); ask(t); }} />}
      {about && (
        <div className="composer__about">
          <Icon name="user" /><span>About <strong>{about.name}</strong></span>
          <button type="button" aria-label={`Stop asking about ${about.name}`} onClick={forget}><Icon name="close" /></button>
        </div>
      )}
      <AskComposer
        key={chat?.id ?? "new"} onSend={send} busy={turns.at(-1)?.done === false} compact={compact} autoFocus={autoFocus} mentions={mentions} label="Message to the assistant"
        placeholder={chat?.memory.pending && chat.memory.pending.skill !== "move" ? "Type your answer" : c.session.base === "patient" ? "Ask about your visits, bills or prescriptions" : mentions.length ? "Ask, or type @ for a name" : "Ask, or say what to do"}
        disclaimer="Rule-based demo, no AI model. No medical advice."
      />
    </div>
  );
}

function SenseTray({ text, onTry }: { text: string; onTry: (text: string) => void }) {
  const c = useAssistantContext();
  const chat = useChat();
  const sense = c && understand(text, c, chat?.memory ?? {});
  if (!sense) return null;
  return (
    <div className="sense" data-kind={sense.kind}>
      <span className="sense__icon"><Icon name={sense.icon} /></span>
      <p role="status"><strong>{sense.title}</strong>{sense.parts.map((x) => <span key={x}>{x}</span>)}</p>
      {sense.tries?.map((t) => <button key={t} type="button" onClick={() => onTry(t)}>{t}</button>)}
      {!sense.tries && sense.kind !== "no" && <kbd>Enter</kbd>}
    </div>
  );
}
