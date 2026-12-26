"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, EmptyState, Icon, Lozenge, toast } from "neev";
import { fileChart, film, pill, receipt } from "neev/icons";
import { useList } from "@/hooks/use-data";
import { useSession } from "@/hooks/use-session";
import { audit } from "@/lib/api";
import { medicinesOf, recordsOf, type FileKind, type MedicineLine, type RecordFile } from "@/lib/records";
import { markSeen, removable, removeReport } from "@/lib/services/records";
import { fmtDate } from "@/lib/utils/format";
import type { Patient } from "@/types";
import { AddReport } from "./add-report";
import { RecordViewer, Thumb } from "./viewer";

type Shown = "all" | FileKind | "medicines" | "added";
const NAMES: [Shown, string, typeof film | undefined][] = [["all", "Everything", undefined], ["scan", "X-rays", film], ["report", "Reports", fileChart], ["medicines", "Medicines", pill], ["prescription", "Prescriptions", undefined], ["bill", "Bills", receipt], ["added", "Added", undefined]];

/** Everything on file for one patient. The patient sees their own bills here too; clinical staff see them only with permission. */
export function RecordLibrary({ patient: p, only, start, adding: startAdding }: { patient: Patient; only?: FileKind; /** A file to open at once. */ start?: string; adding?: boolean }) {
  const session = useSession();
  const doctors = useList("doctors");
  const own = session?.base === "patient";
  const notes = useList("notes").filter((n) => n.patientId === p.id);
  const invoices = useList("invoices").filter((i) => i.patientId === p.id && (own || session?.can("billing.view")));
  const files = recordsOf({ patient: p, notes, invoices, doctors }).filter((f) => !only || f.kind === only);
  const medicines = medicinesOf(p, notes, doctors);
  const [shown, setShown] = useState<Shown>("all");
  const [open, setOpen] = useState(start);
  const [adding, setAdding] = useState(startAdding ?? false);
  const mayAdd = !only && (own ? session.can("portal.add_reports") : session?.can("patients.view_medical_history"));
  // A file opened by a link counts as opened too.
  useEffect(() => { if (start && !own) { void audit("Opened a patient file", start, "Access"); void markSeen(p.id, start); } }, [start, own, p.id]);
  const inside = (f: RecordFile, k: Shown) => (k === "added" ? f.document?.from === "patient" : f.kind === k);
  const list = shown === "all" ? files : files.filter((f) => inside(f, shown));
  const show = (id: string) => {
    // Staff who look at a patient's file leave a trace. Only the file's number is written down.
    if (!own && id !== open) { void audit("Opened a patient file", id, "Access"); void markSeen(p.id, id); }
    setOpen(id);
  };
  const count = (k: Shown) => (k === "all" ? files.length : k === "medicines" ? medicines.length : files.filter((f) => inside(f, k)).length);
  const years = [...new Set(list.map((f) => f.date.slice(0, 4)))];

  return (
    <div className="library">
      {!only && (
        <div className="library__top"><div className="library__kinds" role="group" aria-label="Show">
          {NAMES.filter(([k]) => count(k) > 0).map(([k, label, icon]) => <button key={k} type="button" aria-pressed={shown === k} onClick={() => setShown(k)}>{icon && <Icon name={icon} />}{k === "added" ? (own ? "Added by me" : "Added by patient") : label}<span className="num">{count(k)}</span></button>)}
        </div>{mayAdd && <Button variant={own ? "primary" : "secondary"} icon="plus" onClick={() => setAdding(true)}>Add a report</Button>}</div>
      )}
      {shown === "medicines" ? <Medicines list={medicines} own={own} /> : list.length ? years.map((y) => (
        <section key={y} className="library__year" aria-label={y}>
          <h2 className="num">{y}</h2>
          <ul>
            {list.filter((f) => f.date.startsWith(y)).map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => show(f.id)}><Thumb file={f} patient={p} /><strong>{f.title}</strong><span>{fmtDate(f.date)}</span><small>{f.detail}</small>{f.document?.from === "patient" && <Source own={own} file={f} />}</button>
                {mayAdd && f.document && removable(f.document, own) && <Remove patient={p} file={f} />}
              </li>
            ))}
          </ul>
        </section>
      )) : <div className="panel"><EmptyState icon="doc" title="Nothing on file yet" description={"Reports appear here when the hospital or the patient adds them."} /></div>}
      {adding && <AddReport patientId={p.id} own={own} onClose={() => setAdding(false)} />}
      {open && list.some((f) => f.id === open) && <RecordViewer files={list} id={open} patient={p} onSelect={show} onClose={() => { setOpen(undefined); if (start) window.history.replaceState(null, "", window.location.href.replace(/&file=[^&]*/, "")); }} />}
    </div>
  );
}

/** Where a file came from and whether anyone has looked at it. */
function Source({ own, file: f }: { own: boolean; file: RecordFile }) {
  const seen = f.document!.seen;
  return <span className="library__from">{own ? <Lozenge tone={seen ? "success" : "neutral"}>{seen ? `Opened by ${seen.by}` : "Not opened yet"}</Lozenge> : <Lozenge tone={seen ? "neutral" : "info"}>{seen ? "From patient" : "New from patient"}</Lozenge>}</span>;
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
    const undo = await removeReport(p.id, f.document!);
    toast(`Removed ${f.title}`, { action: { label: "Undo", onClick: () => void undo() } });
  };
  return <Button className="library__remove" size="icon-sm" variant="ghost" icon="trash" aria-label={`Remove ${f.title}, ${fmtDate(f.date)}`} onClick={() => void remove()} />;
}
