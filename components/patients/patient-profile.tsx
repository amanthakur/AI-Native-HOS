"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Avatar, Button, EmptyState, FileUploader, formatBytes, Icon, SectionMessage, Tabs, TabsList, TabsPanel, TabsTrigger, Tag, TagGroup, toast } from "neev";
import { AppointmentsTable } from "@/components/appointments/appointments-table";
import { InvoicesTable } from "@/components/billing/invoices-table";
import { ChatMessages } from "@/components/inbox/chat-messages";
import { DateField, FormDialog, TagsField, TextField } from "@/components/ui/form";
import { Facts, Kpis, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { invoiceDue } from "@/lib/billing";
import { today } from "@/lib/utils/dates";
import { fmtDate, fmtTime, fmtWeekday, inr, plural } from "@/lib/utils/format";
import { medicalSchema } from "@/lib/validations";
import { useUi } from "@/store/ui";
import type { Patient } from "@/types";
import { PatientForm } from "./patient-form";

export function PatientProfile() {
  const router = useRouter();
  const patient = useLookup("patients")(useSearchParams().get("id") ?? undefined);
  const branch = useLookup("branches")(patient?.branchId);
  const doctor = useLookup("doctors");
  const visits = useList("appointments").filter((a) => a.patientId === patient?.id);
  const invoices = useList("invoices").filter((i) => i.patientId === patient?.id);
  const chats = useList("conversations").filter((c) => c.patientId === patient?.id);
  const open = useUi((s) => s.open);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("overview");

  if (!patient) return <div className="page"><EmptyState icon="user" headingLevel={2} title="This patient is not on the list" description="The record may have been deleted, or the link is wrong." action={<Button variant="primary" onClick={() => router.push("/patients")}>See all patients</Button>} /></div>;
  const p = patient;
  const next = [...visits].filter((a) => a.date >= today() && (a.status === "Confirmed" || a.status === "Pending")).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
  const due = invoices.reduce((n, i) => n + invoiceDue(i), 0);

  return (
    <div className="page">
      <header className="flex flex-wrap items-center gap-4">
        <Avatar name={p.name} size="xl" decorative />
        <div className="min-w-0 flex-[1_1_15rem]">
          <h1 className="m-0 text-2xl font-medium tracking-tight">{p.name}</h1>
          <p className="m-0 text-ink-2">{p.age}, {p.gender} · {p.id} · {p.phone}</p>
        </div>
        <Button icon="edit" onClick={() => setEditing(true)}>Edit</Button>
        <Button variant="primary" icon="plus" onClick={() => open({ kind: "new-appointment", defaults: { patientId: p.id } })}>Book visit</Button>
      </header>
      {p.allergies.length > 0 && <SectionMessage tone="warning" title={`Allergies: ${p.allergies.join(", ")}`} />}
      <Tabs value={tab} defaultValue="overview" onValueChange={setTab} variant="line">
        <div className="overflow-x-auto">
          <TabsList aria-label="Patient profile">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="appointments">Appointments</TabsTrigger>
            <TabsTrigger value="medical">Medical information</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
            <TabsTrigger value="billing">Billing</TabsTrigger>
            <TabsTrigger value="conversations">Conversations</TabsTrigger>
          </TabsList>
        </div>
        <TabsPanel value="overview" className="grid gap-8 pt-6">
          <Kpis columns={3} items={[
            { label: "Next visit", value: next ? fmtWeekday(next.date) : "None", note: next ? `${fmtTime(next.time)}, ${doctor(next.doctorId)?.name}` : "Nothing booked" },
            { label: "Visits recorded", value: visits.length, note: `Registered ${fmtDate(p.registeredOn)}` },
            { label: "Balance due", value: inr(due), note: plural(invoices.length, "invoice") },
          ]} />
          <Section title="Contact details"><Facts items={[["Phone", p.phone], ["Email", p.email], ["Address", [p.address, p.city].filter(Boolean).join(", ")], ["Home branch", branch?.name], ["Registered through", p.registeredVia], ["Emergency contact", p.emergencyContact.name && `${p.emergencyContact.name} (${p.emergencyContact.relation}), ${p.emergencyContact.phone}`]]} /></Section>
        </TabsPanel>
        <TabsPanel value="appointments" className="pt-6"><AppointmentsTable rows={visits} hidePatient newestFirst emptyTitle="No visits yet" /></TabsPanel>
        <TabsPanel value="medical" className="pt-6"><Medical patient={p} /></TabsPanel>
        <TabsPanel value="documents" className="pt-6"><Documents patient={p} /></TabsPanel>
        <TabsPanel value="billing" className="pt-6"><InvoicesTable rows={invoices} hidePatient /></TabsPanel>
        <TabsPanel value="conversations" className="grid gap-6 pt-6">
          {chats.length ? chats.map((c) => (
            <Section key={c.id} title="WhatsApp" description={plural(c.messages.length, "message")} action={<span className="flex items-center gap-3"><StatusBadge status={c.status} /><Button size="sm" onClick={() => router.push(`/conversations?id=${c.id}`)}>Open in inbox</Button></span>}>
              <div className="chat overflow-hidden rounded-lg border border-line"><ChatMessages conversation={c} /></div>
            </Section>
          )) : <div className="panel"><EmptyState icon="chat" title="No conversations yet" description="Messages from this phone number will show up here." /></div>}
        </TabsPanel>
      </Tabs>
      {editing && <PatientForm patient={p} onClose={() => setEditing(false)} />}
    </div>
  );
}

const Tags = ({ items, label, none }: { items: string[]; label: string; none: string }) => (items.length ? <TagGroup label={label}>{items.map((x) => <Tag key={x}>{x}</Tag>)}</TagGroup> : <span className="quiet">{none}</span>);

function Medical({ patient: p }: { patient: Patient }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="grid gap-8">
      <SectionMessage tone="info" title="Made-up demo data">This is not a clinical record. In the real product, only a doctor or nurse adds to it. AI agents cannot read or change it.</SectionMessage>
      <div className="grid gap-8 md:grid-cols-2">
        <Section title="Medical history" action={<Button size="sm" icon="edit" onClick={() => setEditing(true)}>Edit</Button>}><Tags items={p.conditions} label="Conditions" none="Nothing recorded" /></Section>
        <Section title="Allergies"><Tags items={p.allergies} label="Allergies" none="No known allergies" /></Section>
      </div>
      <Section title="Current medications">
        {p.medications.length ? <ul className="rows">{p.medications.map((m) => <li key={m.id}><span className="grid flex-1">{m.name}<small className="quiet">{m.dose}</small></span><span className="quiet">Since {fmtDate(m.since)}</span></li>)}</ul> : <p className="quiet m-0">None recorded</p>}
      </Section>
      <Section title="Vitals and basics"><Facts items={[["Blood group", p.bloodGroup], ["Age", p.age], ["Gender", p.gender]]} /></Section>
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

function Documents({ patient: p }: { patient: Patient }) {
  const add = async (files: File[]) => {
    await api.patients.update(p.id, { documents: [...files.map((f, i) => ({ id: `D-${Date.now()}-${i}`, name: f.name, kind: f.type.startsWith("image/") ? "Image" : "Document", size: f.size, uploadedOn: today() })), ...p.documents] });
    toast.success(`Added ${plural(files.length, "document")}`, { description: "The demo keeps the name and size only. The file itself is not saved." });
  };
  return (
    <div className="grid gap-6">
      <FileUploader label="Patient documents" files={[]} onAdd={add} accept="image/*,.pdf" maxSize={10 * 1024 * 1024} multiple hint="PDF or images, up to 10 MB. Files never leave this browser." />
      {p.documents.length ? (
        <ul className="rows">
          {p.documents.map((d) => (
            <li key={d.id}>
              <Icon name="doc" className="text-ink-3" />
              <span className="grid min-w-0 flex-1"><span className="truncate">{d.name}</span><small className="quiet">{d.kind}, {formatBytes(d.size)}, {fmtDate(d.uploadedOn)}</small></span>
              <Button size="icon-sm" variant="ghost" icon="trash" aria-label={`Delete ${d.name}`} onClick={() => { const before = p.documents; void api.patients.update(p.id, { documents: before.filter((x) => x.id !== d.id) }); toast(`Deleted ${d.name}`, { action: { label: "Undo", onClick: () => void api.patients.update(p.id, { documents: before }) } }); }} />
            </li>
          ))}
        </ul>
      ) : <p className="quiet m-0">No documents yet.</p>}
    </div>
  );
}
