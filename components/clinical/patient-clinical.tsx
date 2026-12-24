"use client";

import { useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Button, EmptyState, SectionMessage, Tag, TagGroup, toast, useConfirm } from "neev";
import { AreaField, DateField, FormDialog, FormGrid, NumberInput, TagsField, TextField } from "@/components/ui/form";
import { Facts, Section } from "@/components/ui/layout";
import { FilterSelect } from "@/components/ui/toolbar";
import { toOptions } from "@/components/ui/form";
import { useList, useLookup } from "@/hooks/use-data";
import { useCan, useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { saveNote, saveVitals, shareRecord } from "@/lib/services/clinical";
import { addDays, today } from "@/lib/utils/dates";
import { fmtDate, fmtDateTime, plural } from "@/lib/utils/format";
import { medicalSchema, noteSchema, vitalsSchema } from "@/lib/validations";
import type { Appointment, Patient } from "@/types";

const Tags = ({ items, label, none }: { items: string[]; label: string; none: string }) => (items.length ? <TagGroup label={label}>{items.map((x) => <Tag key={x}>{x}</Tag>)}</TagGroup> : <span className="quiet">{none}</span>);

/** History, allergies, medicines and vitals. Only people with "See medical information" get here. */
export function Medical({ patient: p }: { patient: Patient }) {
  const can = useCan();
  const [editing, setEditing] = useState(false);
  return (
    <div className="grid gap-8">
      <SectionMessage tone="info" title="Made-up demo data">This is not a clinical record. AI agents cannot read or change it.</SectionMessage>
      <div className="grid gap-8 md:grid-cols-2">
        <Section title="Medical history" action={can("patients.write_notes") && <Button size="sm" icon="edit" onClick={() => setEditing(true)}>Edit</Button>}><Tags items={p.conditions} label="Conditions" none="Nothing recorded" /></Section>
        <Section title="Allergies"><Tags items={p.allergies} label="Allergies" none="No known allergies" /></Section>
      </div>
      <Section title="Current medications">
        {p.medications.length ? <ul className="rows">{p.medications.map((m) => <li key={m.id}><span className="grid flex-1">{m.name}<small className="quiet">{m.dose}</small></span><span className="quiet">Since {fmtDate(m.since)}</span></li>)}</ul> : <p className="quiet m-0">None recorded</p>}
      </Section>
      <VitalsHistory patient={p} />
      {can("patients.write_notes") && <Sharing patient={p} />}
      <FormDialog open={editing} onClose={() => setEditing(false)} title="Edit medical information" description="Demo only. Please do not enter a real person’s health details." schema={medicalSchema} defaults={{ conditions: p.conditions, allergies: p.allergies, medications: p.medications }} submitLabel="Save changes" onSubmit={async (v) => { await api.patients.update(p.id, v); toast.success("Medical information saved"); }}>
        <TagsField name="conditions" label="Medical history" description="Press Enter after each one." />
        <TagsField name="allergies" label="Allergies" description="Press Enter after each one." />
        <MedicationRows />
      </FormDialog>
    </div>
  );
}

function MedicationRows() {
  const { control } = useFormContext<{ medications: Patient["medications"] }>();
  const { fields, append, remove } = useFieldArray({ control, name: "medications", keyName: "key" });
  return (
    <fieldset className="m-0 grid gap-3 border-0 p-0">
      <legend className="mb-2 p-0 font-medium">Current medications</legend>
      {fields.map((f, i) => (
        <div key={f.key} className="grid items-start gap-3 sm:grid-cols-[1.3fr_1.2fr_1fr_auto]">
          <TextField name={`medications.${i}.name`} label="Medicine" />
          <TextField name={`medications.${i}.dose`} label="How it is taken" />
          <DateField name={`medications.${i}.since`} label="Since" max={today()} />
          <Button className="sm:mt-6" variant="ghost" size="icon" icon="trash" aria-label="Remove this medicine" onClick={() => remove(i)} />
        </div>
      ))}
      <div><Button size="sm" icon="plus" onClick={() => append({ id: `M-${Date.now()}`, name: "", dose: "", since: today() })}>Add medicine</Button></div>
    </fieldset>
  );
}

/** Readings as they were taken. The app does not say what they mean: that is for clinical staff. */
export function VitalsHistory({ patient: p }: { patient: Patient }) {
  const can = useCan();
  const list = useList("vitals").filter((v) => v.patientId === p.id).sort((a, b) => b.at.localeCompare(a.at));
  const [adding, setAdding] = useState(false);
  return (
    <Section title="Vitals" action={can("patients.record_vitals") && <Button size="sm" icon="plus" onClick={() => setAdding(true)}>Record vitals</Button>}>
      {list.length ? list.slice(0, 3).map((v) => (
        <div key={v.id} className="panel grid gap-4">
          <span className="quiet">{fmtDateTime(v.at)}, by {v.by}</span>
          <Facts items={[["Blood pressure", `${v.systolic}/${v.diastolic} mmHg`], ["Pulse", `${v.pulse} a minute`], ["Temperature", `${v.temperature.toFixed(1)} °C`], ["Oxygen", `${v.spo2}%`], ["Weight", v.weight && `${v.weight} kg`]]} />
        </div>
      )) : <p className="quiet m-0">None recorded</p>}
      {adding && <VitalsForm patient={p} onClose={() => setAdding(false)} />}
    </Section>
  );
}

export function VitalsForm({ patient: p, visit, onClose }: { patient: Patient; visit?: Appointment; onClose: () => void }) {
  return (
    <FormDialog
      open onClose={onClose} size="md" title="Record vitals" description={`${p.name}, ${p.age}. Demo only.`} schema={vitalsSchema} submitLabel="Save vitals"
      defaults={{ systolic: undefined as unknown as number, diastolic: undefined as unknown as number, pulse: undefined as unknown as number, temperature: undefined as unknown as number, spo2: undefined as unknown as number, weight: undefined }}
      onSubmit={async (v) => { await saveVitals({ ...v, patientId: p.id, appointmentId: visit?.id }); toast.success("Vitals saved", { description: p.name }); }}
    >
      <FormGrid>
        <NumberInput name="systolic" label="Blood pressure, upper" description="mmHg" />
        <NumberInput name="diastolic" label="Blood pressure, lower" description="mmHg" />
        <NumberInput name="pulse" label="Pulse" description="Beats a minute" />
        <NumberInput name="temperature" label="Temperature" description="°C" step="0.1" />
        <NumberInput name="spo2" label="Oxygen saturation" description="Percent" />
        <NumberInput name="weight" label="Weight (optional)" description="kg" />
      </FormGrid>
    </FormDialog>
  );
}

/** Consultation notes, newest first. A doctor writes them; nothing here is written or suggested by AI. */
export function Notes({ patient: p }: { patient: Patient }) {
  const can = useCan();
  const me = useSession()?.user.doctorId;
  const doctor = useLookup("doctors");
  const notes = useList("notes").filter((n) => n.patientId === p.id).sort((a, b) => b.at.localeCompare(a.at));
  const visit = useList("appointments").find((a) => a.patientId === p.id && a.doctorId === me && a.date === today() && (a.status === "Checked in" || a.status === "Confirmed"));
  const [writing, setWriting] = useState(false);
  const write = can("patients.write_notes") && !!me;
  return (
    <Section title="Consultation notes" action={write && <Button icon="plus" onClick={() => setWriting(true)}>Write a note</Button>}>
      {notes.length ? notes.map((n) => (
        <article key={n.id} className="panel grid gap-3">
          <header className="flex flex-wrap justify-between gap-2"><strong className="font-medium">{doctor(n.doctorId)?.name}</strong><span className="quiet">{fmtDateTime(n.at)}</span></header>
          <p className="m-0 whitespace-pre-line">{n.text}</p>
          {n.medicines.length > 0 && <ul className="rows">{n.medicines.map((m, i) => <li key={i}><span className="grid flex-1">{m.name}<small className="quiet">{m.dose}</small></span><span className="quiet">{plural(m.days, "day")}</span></li>)}</ul>}
          {n.followUpOn && <span className="quiet">Follow-up on {fmtDate(n.followUpOn)}</span>}
        </article>
      )) : <div className="panel"><EmptyState icon="doc" title="No notes yet" /></div>}
      {writing && me && <NoteForm patient={p} doctorId={me} visit={visit} onClose={() => setWriting(false)} />}
    </Section>
  );
}

export function NoteForm({ patient: p, doctorId, visit, onClose }: { patient: Patient; doctorId: string; visit?: Appointment; onClose: () => void }) {
  return (
    <FormDialog
      open onClose={onClose} title={`Note for ${p.name}`} description={visit ? "Saving marks today’s visit as completed. Demo only: do not enter real health details." : "Demo only: do not enter real health details."} schema={noteSchema} submitLabel="Save note"
      defaults={{ text: "", medicines: [], followUpOn: "", followUpFor: "" }}
      onSubmit={async (v) => { await saveNote({ patientId: p.id, text: v.text, medicines: v.medicines, followUpOn: v.followUpOn || undefined, followUpFor: v.followUpFor }, doctorId, visit); toast.success("Note saved", { description: v.followUpOn ? `Follow-up on ${fmtDate(v.followUpOn)}` : p.name }); }}
    >
      <AreaField name="text" label="Note" rows={5} />
      <MedicineRows />
      <FormGrid><DateField name="followUpOn" label="Follow up on (optional)" min={addDays(today(), 1)} /><TextField name="followUpFor" label="What for (optional)" /></FormGrid>
    </FormDialog>
  );
}

function MedicineRows() {
  const { control } = useFormContext<{ medicines: { name: string; dose: string; days: number }[] }>();
  const { fields, append, remove } = useFieldArray({ control, name: "medicines" });
  return (
    <fieldset className="m-0 grid gap-3 border-0 p-0">
      <legend className="mb-2 p-0 font-medium">Prescription (optional)</legend>
      {fields.map((f, i) => (
        <div key={f.id} className="grid items-start gap-3 sm:grid-cols-[1.4fr_1.6fr_5.5rem_auto]">
          <TextField name={`medicines.${i}.name`} label="Medicine" />
          <TextField name={`medicines.${i}.dose`} label="How to take it" />
          <NumberInput name={`medicines.${i}.days`} label="Days" />
          <Button className="sm:mt-6" variant="ghost" size="icon" icon="trash" aria-label="Remove this medicine" onClick={() => remove(i)} />
        </div>
      ))}
      <div><Button size="sm" icon="plus" onClick={() => append({ name: "", dose: "", days: 5 })}>Add medicine</Button></div>
    </fieldset>
  );
}

function Sharing({ patient: p }: { patient: Patient }) {
  const session = useSession();
  const doctors = useList("doctors");
  const [confirm, dialog] = useConfirm();
  const shared = doctors.filter((d) => p.sharedWith?.includes(d.id));
  const add = async (id: string) => {
    const d = doctors.find((x) => x.id === id);
    if (d && (await confirm({ title: `Share this record with ${d.name}?`, description: `They can open ${p.name}’s medical information until you stop it. The audit log records this.`, confirmLabel: "Share record" }))) { await shareRecord(p, d, true); toast.success(`Shared with ${d.name}`); }
  };
  return (
    <Section title="Who else can open this record" description="Only doctors who treat this patient can, unless you share it.">
      {shared.length > 0 && <ul className="rows">{shared.map((d) => <li key={d.id}><span className="grid flex-1">{d.name}<small className="quiet">{d.specialization}</small></span><Button size="sm" variant="ghost" onClick={async () => { await shareRecord(p, d, false); toast(`${d.name} can no longer open it`); }}>Stop sharing</Button></li>)}</ul>}
      <div className="max-w-xs"><FilterSelect label="Share with a doctor" all="Share with a doctor" value="" onChange={(id) => void add(id)} options={toOptions(doctors.filter((d) => d.id !== session?.user.doctorId && !p.sharedWith?.includes(d.id)))} /></div>
      {dialog}
    </Section>
  );
}
