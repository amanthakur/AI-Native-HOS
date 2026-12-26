"use client";

import { useState, type DragEvent } from "react";
import { Button, Icon, Lozenge } from "neev";
import { filePlus } from "neev/icons";
import { GoTo } from "@/components/ui/go-to";
import { Section } from "@/components/ui/layout";
import { useList } from "@/hooks/use-data";
import { recordsOf } from "@/lib/records";
import { fmtDate } from "@/lib/utils/format";
import type { Patient } from "@/types";
import { AddReport } from "./add-report";
import { RecordViewer, Thumb } from "./viewer";

/** On the patient's dashboard: the place for a report from another lab, and what became of the last ones. */
export function OtherLabs({ patient: p }: { patient: Patient }) {
  const [adding, setAdding] = useState<File[]>();
  const [over, setOver] = useState(false);
  const [open, setOpen] = useState<string>();
  const mine = recordsOf({ patient: { ...p, documents: p.documents.filter((d) => d.from === "patient") }, doctors: [] }).sort((a, b) => b.id.localeCompare(a.id));
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) setAdding([...e.dataTransfer.files]);
  };
  return (
    <section
      className="labs" aria-labelledby="labs-title" data-over={over ? "" : undefined}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={drop}
    >
      <div className="labs__ask">
        <span className="labs__icon" aria-hidden="true"><Icon name={filePlus} /></span>
        <div><h2 id="labs-title">Had a test at another lab?</h2><p>Add the PDF, a photo or a video. Your doctor can look at it before you meet.</p></div>
        <Button variant="primary" icon="plus" onClick={() => setAdding([])}>Add a report</Button>
      </div>
      {mine.length > 0 && (
        <ul className="rows">
          {mine.slice(0, 3).map((f) => (
            <li key={f.id}>
              <button type="button" className="labs__file" onClick={() => setOpen(f.id)}><Thumb file={f} patient={p} small /><span>{f.title}<small>{[f.document!.lab, fmtDate(f.date)].filter(Boolean).join(", ")}</small></span></button>
              {f.document!.seen ? <Lozenge tone="success">Opened by {f.document!.seen.by}</Lozenge> : <Lozenge>Not opened yet</Lozenge>}
            </li>
          ))}
        </ul>
      )}
      {mine.length > 3 && <GoTo screen="portal-documents">See all {mine.length} in my records</GoTo>}
      {adding && <AddReport patientId={p.id} own files={adding} onClose={() => setAdding(undefined)} />}
      {open && mine.some((f) => f.id === open) && <RecordViewer files={mine} id={open} patient={p} onSelect={setOpen} onClose={() => setOpen(undefined)} />}
    </section>
  );
}

/** For doctors: what their patients added and no doctor has opened. Not shown when there is nothing. */
export function NewFromPatients() {
  const files = useList("patients").flatMap((p) => p.documents.filter((d) => d.from === "patient" && !d.seen).map((d) => ({ p, d }))).sort((a, b) => b.d.id.localeCompare(a.d.id));
  if (!files.length) return null;
  return (
    <Section title="New from your patients" description="Reports they added themselves, not opened yet">
      <ul className="rows">
        {files.slice(0, 5).map(({ p, d }) => (
          <li key={d.id}>
            <GoTo plain className="labs__file text-ink no-underline" screen="patient-profile" params={{ id: p.id, tab: "records", file: d.id }}><Thumb file={recordsOf({ patient: { ...p, documents: [d] }, doctors: [] })[0]} patient={p} small /><span>{p.name}<small>{[d.name, d.lab, d.testedOn && `tested ${fmtDate(d.testedOn)}`].filter(Boolean).join(", ")}</small></span></GoTo>
            <Lozenge tone="info">New</Lozenge>
          </li>
        ))}
      </ul>
    </Section>
  );
}
