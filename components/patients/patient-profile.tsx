"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Avatar, Button, EmptyState, FileUploader, formatBytes, Icon, SectionMessage, Select, Tabs, TabsList, TabsPanel, TabsTrigger, toast } from "neev";
import { useCan, useGo } from "@/hooks/use-session";
import { Medical, Notes } from "@/components/clinical/patient-clinical";
import { assignNurse } from "@/lib/services/clinical";
import { AppointmentsTable } from "@/components/appointments/appointments-table";
import { InvoicesTable } from "@/components/billing/invoices-table";
import { ChatMessages } from "@/components/inbox/chat-messages";
import { Facts, Kpis, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { invoiceDue } from "@/lib/billing";
import { today } from "@/lib/utils/dates";
import { fmtDate, fmtTime, fmtWeekday, inr, plural } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { Patient } from "@/types";
import { PatientBrief } from "./patient-brief";
import { PatientForm } from "./patient-form";

export function PatientProfile() {
  const go = useGo();
  const can = useCan();
  const nurses = useList("staff").filter((x) => /nurse/i.test(x.role) && x.status === "Active");
  const patient = useLookup("patients")(useSearchParams().get("id") ?? undefined);
  const branch = useLookup("branches")(patient?.branchId);
  const doctor = useLookup("doctors");
  const visits = useList("appointments").filter((a) => a.patientId === patient?.id);
  const invoices = useList("invoices").filter((i) => i.patientId === patient?.id);
  const chats = useList("conversations").filter((c) => c.patientId === patient?.id);
  const open = useUi((s) => s.open);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("overview");

  if (!patient) return <div className="page"><EmptyState icon="user" headingLevel={2} title="This patient is not on the list" description="It may belong to another doctor or branch, or the link is wrong." action={<Button variant="primary" onClick={() => go("patients")}>See all patients</Button>} /></div>;
  const p = patient;
  const next = [...visits].filter((a) => a.date >= today() && (a.status === "Confirmed" || a.status === "Pending")).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
  const clinical = can("patients.view_medical_history");
  const money = can("billing.view");
  const due = invoices.reduce((n, i) => n + invoiceDue(i), 0);

  return (
    <div className="page">
      <header className="flex flex-wrap items-center gap-4">
        <Avatar name={p.name} size="xl" decorative />
        <div className="min-w-0 flex-[1_1_15rem]">
          <h1 className="m-0 text-2xl font-medium tracking-tight">{p.name}</h1>
          <p className="m-0 text-ink-2">{p.age}, {p.gender} · {p.id} · {p.phone}</p>
        </div>
        {can("patients.edit") && <Button icon="edit" onClick={() => setEditing(true)}>Edit</Button>}
        {can("appointments.create") && <Button variant="primary" icon="plus" onClick={() => open({ kind: "new-appointment", defaults: { patientId: p.id } })}>Book visit</Button>}
      </header>
      {clinical && p.allergies.length > 0 && <SectionMessage tone="warning" title={`Allergies: ${p.allergies.join(", ")}`} />}
      <PatientBrief patient={p} />
      <Tabs value={tab} defaultValue="overview" onValueChange={setTab} variant="line">
        <div className="overflow-x-auto">
          <TabsList aria-label="Patient profile">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="appointments">Appointments</TabsTrigger>
            {clinical && <><TabsTrigger value="medical">Medical information</TabsTrigger><TabsTrigger value="notes">Notes</TabsTrigger><TabsTrigger value="documents">Documents</TabsTrigger></>}
            {money && <TabsTrigger value="billing">Billing</TabsTrigger>}
            {can("conversations.view") && <TabsTrigger value="conversations">Conversations</TabsTrigger>}
          </TabsList>
        </div>
        <TabsPanel value="overview" className="grid gap-8 pt-6">
          <Kpis columns={3} items={[
            { label: "Next visit", value: next ? fmtWeekday(next.date) : "None", note: next ? `${fmtTime(next.time)}, ${doctor(next.doctorId)?.name}` : "Nothing booked" },
            { label: "Visits recorded", value: visits.length, note: `Registered ${fmtDate(p.registeredOn)}` },
            money ? { label: "Balance due", value: inr(due), note: plural(invoices.length, "invoice") } : { label: "Home branch", value: branch?.city ?? "Not set", note: branch?.name },
          ]} />
          <Section title="Contact details"><Facts items={[["Phone", p.phone], ["Email", p.email], ["Address", [p.address, p.city].filter(Boolean).join(", ")], ["Home branch", branch?.name], ["Registered through", p.registeredVia], ["Emergency contact", p.emergencyContact.name && `${p.emergencyContact.name} (${p.emergencyContact.relation}), ${p.emergencyContact.phone}`]]} /></Section>
          {can("patients.edit") && nurses.length > 0 && <Section title="Assigned nurse" description="Only this nurse can open the record, besides the treating doctors."><div className="max-w-xs"><Select aria-label="Assigned nurse" value={p.nurseId ?? ""} onChange={(e) => void assignNurse(p, e.target.value || undefined).then(() => toast.success("Nurse assigned"))}><option value="">Nobody yet</option>{nurses.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</Select></div></Section>}
        </TabsPanel>
        <TabsPanel value="appointments" className="pt-6"><AppointmentsTable rows={visits} hidePatient newestFirst emptyTitle="No visits yet" /></TabsPanel>
        {clinical && <TabsPanel value="medical" className="pt-6"><Medical patient={p} /></TabsPanel>}
        {clinical && <TabsPanel value="notes" className="pt-6"><Notes patient={p} /></TabsPanel>}
        {clinical && <TabsPanel value="documents" className="pt-6"><Documents patient={p} /></TabsPanel>}
        {money && <TabsPanel value="billing" className="pt-6"><InvoicesTable rows={invoices} hidePatient /></TabsPanel>}
        {can("conversations.view") && <TabsPanel value="conversations" className="grid gap-6 pt-6">
          {chats.length ? chats.map((c) => (
            <Section key={c.id} title="WhatsApp" description={plural(c.messages.length, "message")} action={<span className="flex items-center gap-3"><StatusBadge status={c.status} />{can("conversations.reply") && <Button size="sm" onClick={() => go("conversations", { id: c.id })}>Open in inbox</Button>}</span>}>
              <div className="chat overflow-hidden rounded-lg border border-line"><ChatMessages conversation={c} /></div>
            </Section>
          )) : <div className="panel"><EmptyState icon="chat" title="No conversations yet" description="Messages from this phone number will show up here." /></div>}
        </TabsPanel>}
      </Tabs>
      {editing && <PatientForm patient={p} onClose={() => setEditing(false)} />}
    </div>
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
