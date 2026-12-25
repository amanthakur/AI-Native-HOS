"use client";

import { useState, type ReactNode } from "react";
import { Button, EmptyState, FileUploader, Icon, Lozenge, toast } from "neev";
import { fileChart, film, pill, receipt } from "neev/icons";
import { useList } from "@/hooks/use-data";
import { useSession } from "@/hooks/use-session";
import { api, audit } from "@/lib/api";
import { medicinesOf, openedHere, recordsOf, type FileKind, type MedicineLine, type RecordFile } from "@/lib/records";
import { today } from "@/lib/utils/dates";
import { fmtDate, plural } from "@/lib/utils/format";
import type { Patient } from "@/types";
import { RecordViewer, Thumb } from "./viewer";

type Shown = "all" | FileKind | "medicines";
const NAMES: [Shown, string, typeof film | undefined][] = [["all", "Everything", undefined], ["scan", "X-rays", film], ["report", "Reports", fileChart], ["medicines", "Medicines", pill], ["prescription", "Prescriptions", undefined], ["bill", "Bills", receipt]];

/** Everything on file for one patient. The patient sees their own bills here too; clinical staff see them only with permission. */
export function RecordLibrary({ patient: p, manage, only }: { patient: Patient; manage?: boolean; only?: FileKind }) {
  const session = useSession();
  const doctors = useList("doctors");
  const own = session?.base === "patient";
  const notes = useList("notes").filter((n) => n.patientId === p.id);
  const invoices = useList("invoices").filter((i) => i.patientId === p.id && (own || session?.can("billing.view")));
  const files = recordsOf({ patient: p, notes, invoices, doctors }).filter((f) => !only || f.kind === only);
  const medicines = medicinesOf(p, notes, doctors);
  const [shown, setShown] = useState<Shown>("all");
  const [open, setOpen] = useState<string>();
  const list = shown === "all" ? files : files.filter((f) => f.kind === shown);
  const show = (id: string) => {
    // Staff who look at a patient's file leave a trace. Only the file's number is written down.
    if (!own && id !== open) void audit("Opened a patient file", id, "Access");
    setOpen(id);
  };
  const count = (k: Shown) => (k === "all" ? files.length : k === "medicines" ? medicines.length : files.filter((f) => f.kind === k).length);
  const years = [...new Set(list.map((f) => f.date.slice(0, 4)))];

  return (
    <div className="library">
      {!only && (
        <div className="library__kinds" role="group" aria-label="Show">
          {NAMES.filter(([k]) => count(k) > 0).map(([k, label, icon]) => <button key={k} type="button" aria-pressed={shown === k} onClick={() => setShown(k)}>{icon && <Icon name={icon} />}{label}<span className="num">{count(k)}</span></button>)}
        </div>
      )}
      {shown === "medicines" ? <Medicines list={medicines} own={own} /> : list.length ? years.map((y) => (
        <section key={y} className="library__year" aria-label={y}>
          <h2 className="num">{y}</h2>
          <ul>
            {list.filter((f) => f.date.startsWith(y)).map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => show(f.id)}><Thumb file={f} patient={p} /><strong>{f.title}</strong><span>{fmtDate(f.date)}</span><small>{f.detail}</small></button>
                {/* Reports from the hospital stay. Only a file that somebody added by hand can be taken off again. */}
                {manage && f.document && !f.document.sample && <Remove patient={p} file={f} />}
              </li>
            ))}
          </ul>
        </section>
      )) : <div className="panel"><EmptyState icon="doc" title="Nothing on file yet" description={own ? "Reports, X-rays, prescriptions and bills appear here when the hospital adds them." : "Add a report or a picture below."} /></div>}
      {manage && <Add patient={p} />}
      {open && list.some((f) => f.id === open) && <RecordViewer files={list} id={open} patient={p} onSelect={show} onClose={() => setOpen(undefined)} />}
    </div>
  );
}

function Medicines({ list, own }: { list: MedicineLine[]; own: boolean }) {
  const groups: [string, MedicineLine[], ReactNode][] = [["Taking now", list.filter((m) => m.now), <Lozenge key="n" tone="success">Now</Lozenge>], ["Before", list.filter((m) => !m.now), <Lozenge key="b">Finished</Lozenge>]];
  return (
    <>
      {groups.map(([title, rows, badge]) => rows.length > 0 && (
        <section key={title} className="sec" aria-label={title}>
          <header className="sec__head"><div><h2>{title}</h2></div></header>
          <ul className="rows">{rows.map((m) => <li key={m.id}><Icon name={pill} className="text-accent" /><span className="grid min-w-0 flex-1">{m.name}<small className="quiet">{m.dose}</small></span><span className="library__when">{m.to ? `${fmtDate(m.from)} to ${fmtDate(m.to)}` : `Since ${fmtDate(m.from)}`}{m.by && <small>{m.by}</small>}</span>{badge}</li>)}</ul>
        </section>
      ))}
      {own && <p className="quiet m-0">Do not change how you take a medicine without asking your doctor.</p>}
    </>
  );
}

function Remove({ patient: p, file: f }: { patient: Patient; file: RecordFile }) {
  const remove = async () => {
    const before = p.documents;
    await api.patients.update(p.id, { documents: before.filter((x) => x.id !== f.id) });
    toast(`Deleted ${f.title}`, { action: { label: "Undo", onClick: () => void api.patients.update(p.id, { documents: before }) } });
  };
  return <Button className="library__remove" size="icon-sm" variant="ghost" icon="trash" aria-label={`Delete ${f.title}, ${fmtDate(f.date)}`} onClick={() => void remove()} />;
}

function Add({ patient: p }: { patient: Patient }) {
  const add = async (files: File[]) => {
    const added = files.map((f, i) => ({ id: `D-${Date.now()}-${i}`, name: f.name, kind: f.type.startsWith("image/") ? "Image" : "Document", size: f.size, uploadedOn: today() }));
    await api.patients.update(p.id, { documents: [...added, ...p.documents] });
    added.forEach((d, i) => openedHere.set(d.id, { url: URL.createObjectURL(files[i]), pdf: files[i].type === "application/pdf" }));
    toast.success(`Added ${plural(files.length, "file")}`, { description: "You can open it until you reload the page. The demo keeps only its name." });
  };
  return <FileUploader label="Add a report or picture" files={[]} onAdd={add} accept="image/*,.pdf" maxSize={10 * 1024 * 1024} multiple hint="PDF or images, up to 10 MB. Files never leave this browser." />;
}
