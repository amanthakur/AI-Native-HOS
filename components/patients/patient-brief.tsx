"use client";

import { AiLabel, Button, Markdown } from "neev";
import { AssistantMark } from "@/components/assistant/mark";
import { useAsk, useAssistantContext } from "@/hooks/use-assistant";
import { patientBrief } from "@/lib/assistant/answer";
import type { Patient } from "@/types";

/** What to know before the visit, put together from the record. Facts only, and only the ones this role may see. */
export function PatientBrief({ patient: p, onRecords }: { patient: Patient; onRecords?: () => void }) {
  const c = useAssistantContext();
  const ask = useAsk();
  const fresh = p.documents.filter((d) => d.from === "patient" && !d.seen).length;
  if (!c) return null;
  return (
    <section className="patient-brief" aria-label="Summary of the record">
      <AssistantMark size={26} />
      <div className="grid min-w-0 gap-2">
        <Markdown>{patientBrief(p, c)}</Markdown>
        <AiLabel note="Put together by rules from this patient’s record. Check the record before you rely on it.">From the record</AiLabel>
      </div>
      <div className="patient-brief__do">
        <Button size="sm" icon="chat" onClick={() => ask("Tell me about this patient", { about: p.id, names: [p.name] })}>Ask about {p.name.split(" ")[0]}</Button>
        {onRecords && <Button size="sm" icon="doc" onClick={onRecords}>Reports and X-rays{fresh > 0 && <span className="num">, {fresh} new</span>}</Button>}
        {c.can("appointments.create") && <Button size="sm" onClick={() => ask(`Book ${p.id}`)}>Find a slot</Button>}
      </div>
    </section>
  );
}
