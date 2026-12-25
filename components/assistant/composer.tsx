"use client";

import { AskComposer, Icon, type AskExtras } from "neev";
import { useAsk, useAssistantContext, useMentions } from "@/hooks/use-assistant";
import { useAssistant, useChat, useTurns } from "@/store/assistant";

/** What a message becomes when someone picks a name and types nothing else. */
const ALONE: Record<string, (label: string) => string> = {
  Patients: () => "Tell me about this patient", Doctors: (n) => `Show ${n}’s day`, Products: (n) => `How much ${n} is left?`, Hospitals: (n) => `Tell me about ${n}`, Invoices: (n) => `Show ${n}`,
};

/** The message box. "@" picks a person or a product, and the patient a chat is about stays in view above it. */
export function Composer({ compact, autoFocus, start }: { compact?: boolean; autoFocus?: boolean; /** On the empty page, where it stands alone. */ start?: boolean }) {
  const ask = useAsk();
  const c = useAssistantContext();
  const mentions = useMentions();
  const chat = useChat();
  const turns = useTurns();
  const forget = useAssistant((s) => s.forget);
  if (!c) return null;
  const about = c.can("patients.view") ? c.find("patients", chat?.memory.about) : undefined;
  const send = (words: string, { mentions: picked }: AskExtras) => {
    const patients = picked.filter((m) => m.group === "Patients");
    const others = picked.filter((m) => m.group !== "Patients");
    const text = words ? [words, ...others.map((m) => m.label)].join(" ") : ALONE[picked[0].group ?? ""](picked[0].label);
    ask(text, { about: patients[0]?.id, names: patients.map((m) => m.label) });
  };
  return (
    <div className="composer" data-start={start ? "" : undefined}>
      {about && (
        <div className="composer__about">
          <Icon name="user" /><span>About <strong>{about.name}</strong></span>
          <button type="button" aria-label={`Stop asking about ${about.name}`} onClick={forget}><Icon name="close" /></button>
        </div>
      )}
      <AskComposer
        key={chat?.id ?? "new"} onSend={send} busy={turns.at(-1)?.done === false} compact={compact} autoFocus={autoFocus} mentions={mentions} label="Message to the assistant"
        placeholder={chat?.memory.pending && chat.memory.pending.skill !== "move" ? "Type your answer" : c.session.base === "patient" ? "Ask about your visits, bills or prescriptions" : mentions.length ? "Ask, or say what to do. Type @ for a name" : "Ask, or say what to do"}
        disclaimer="A demo that follows rules, not an AI model. No medical advice."
      />
    </div>
  );
}
