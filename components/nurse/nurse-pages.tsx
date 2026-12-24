"use client";

import { useState } from "react";
import { Button, EmptyState, toast } from "neev";
import { VisitRows } from "@/components/appointments/visit-rows";
import { VitalsForm } from "@/components/clinical/patient-clinical";
import { FollowUpRows, TaskRows, useMyTasks } from "@/components/clinical/task-pages";
import { CheckInButton, WaitingList } from "@/components/reception/reception-pages";
import { FormDialog, FormGrid, NumberInput, PickerField, SelectField } from "@/components/ui/form";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Person, Section } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { useList, useLookup } from "@/hooks/use-data";
import { useCan, useSession } from "@/hooks/use-session";
import { askForStock } from "@/lib/services/supply";
import { toISO, today } from "@/lib/utils/dates";
import { fmtDateTime, fmtTime, fmtWeekday, num } from "@/lib/utils/format";
import { stockRequestSchema } from "@/lib/validations";
import type { Appointment, Patient, Vitals } from "@/types";

/** Today's visits of assigned patients that have no readings yet. */
function usePendingVitals() {
  const visits = useList("appointments").filter((a) => a.date === today() && (a.status === "Confirmed" || a.status === "Checked in"));
  const vitals = useList("vitals");
  return visits.filter((a) => !vitals.some((v) => v.patientId === a.patientId && toISO(new Date(v.at)) === today()));
}

export function NurseDashboard() {
  const can = useCan();
  const patients = useList("patients");
  const visits = useList("appointments").filter((a) => a.date === today() && a.status !== "Cancelled");
  const pending = usePendingVitals();
  const followUps = useList("followUps").filter((f) => f.status !== "Done");
  const { mine } = useMyTasks();
  const patient = useLookup("patients");
  const [recording, setRecording] = useState<Appointment | null>(null);
  const [asking, setAsking] = useState(false);
  const left = mine.filter((t) => !t.done);
  return (
    <Page title="My patients today" description={`${fmtWeekday(today())}. You see only the patients assigned to you.`} actions={can("inventory.request") && <Button icon="box" onClick={() => setAsking(true)}>Request supplies</Button>}>
      <Kpis columns={5} items={[
        { label: "Assigned patients", value: num(patients.length) },
        { label: "Visits today", value: num(visits.length) },
        { label: "Checked in", value: num(visits.filter((a) => a.status === "Checked in").length) },
        { label: "Vitals to record", value: num(pending.length), tone: pending.length ? "bad" : undefined, note: pending.length ? "Before the visit" : "All done" },
        { label: "Tasks to do", value: num(left.length), note: `${left.filter((t) => t.priority === "Urgent").length} urgent` },
      ]} />
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Vitals to record" action={<GoTo screen="vitals">All vitals</GoTo>}><VisitRows visits={pending} empty="All vitals are recorded" icon="check-circle" action={(a) => <Button size="sm" variant="primary" onClick={() => setRecording(a)}>Record</Button>} /></Section>
        <Section title="Clinical tasks" action={<GoTo screen="clinical-tasks">All tasks</GoTo>}><TaskRows tasks={left} limit={5} empty="Nothing to do" /></Section>
        <Section title="Check-in" action={<GoTo screen="check-in">Open check-in</GoTo>}><VisitRows visits={visits.filter((a) => a.status === "Confirmed")} empty="Nobody else is expected today" icon="check-circle" limit={5} action={(a) => <CheckInButton visit={a} />} /></Section>
        <Section title="Follow-up reminders" action={<GoTo screen="follow-ups">All follow-ups</GoTo>}><FollowUpRows items={followUps} limit={4} /></Section>
      </div>
      <Section title="Assigned patients" action={<GoTo screen="patients">See all</GoTo>}>
        <ul className="m-0 grid list-none gap-x-8 p-0 md:grid-cols-2">{patients.slice(0, 8).map((p) => <li key={p.id} className="border-b border-line py-2.5"><GoTo plain className="text-ink no-underline" screen="patient-profile" params={{ id: p.id }}><Person name={p.name} detail={`${p.age}, ${p.gender}`} /></GoTo></li>)}</ul>
      </Section>
      {recording && patient(recording.patientId) && <VitalsForm patient={patient(recording.patientId)!} visit={recording} onClose={() => setRecording(null)} />}
      {asking && <SupplyForm onClose={() => setAsking(false)} />}
    </Page>
  );
}

function SupplyForm({ onClose }: { onClose: () => void }) {
  const products = useList("products");
  const departments = useList("departments");
  const mine = useLookup("departments")(useSession()?.user.departmentId)?.name;
  return (
    <FormDialog open onClose={onClose} size="md" title="Request supplies" description="It goes to the store or the pharmacy, depending on the product." schema={stockRequestSchema} submitLabel="Send request" defaults={{ productId: "", quantity: 1, department: mine ?? "" }}
      onSubmit={async (v) => { const p = products.find((x) => x.id === v.productId)!; await askForStock(p, v.quantity, v.department); toast.success("Request sent", { description: p.name }); }}>
      <PickerField name="productId" label="Product" placeholder="Search by name" options={products.map((p) => ({ value: p.id, label: p.name, description: p.category }))} />
      <FormGrid><NumberInput name="quantity" label="Quantity" /><SelectField name="department" label="For" placeholder="Choose" options={departments.map((d) => d.name)} /></FormGrid>
    </FormDialog>
  );
}

export function CheckInPage() {
  const visits = useList("appointments").filter((a) => a.date === today());
  const done = visits.filter((a) => a.status === "Completed");
  return (
    <Page title="Patient Check-in" description="Your patients with a visit today.">
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Expected"><VisitRows visits={visits.filter((a) => a.status === "Confirmed" || a.status === "Pending")} limit={20} empty="Everyone has arrived" icon="check-circle" action={(a) => (a.status === "Confirmed" ? <CheckInButton visit={a} /> : <StatusBadge status={a.status} />)} /></Section>
        <Section title="Waiting"><WaitingList visits={visits} /></Section>
      </div>
      {done.length > 0 && <Section title="Seen today"><VisitRows visits={done} limit={20} empty="" /></Section>}
    </Page>
  );
}

export function VitalsPage() {
  const vitals = useList("vitals");
  const patients = useList("patients");
  const patient = useLookup("patients");
  const pending = usePendingVitals();
  const [recording, setRecording] = useState<{ patient: Patient; visit?: Appointment } | null>(null);
  const columns: Col<Vitals>[] = [
    { id: "patient", header: "Patient", sort: (v) => patient(v.patientId)?.name ?? "", cell: (v) => <GoTo plain className="text-ink no-underline hover:underline" screen="patient-profile" params={{ id: v.patientId }}>{patient(v.patientId)?.name}</GoTo> },
    { id: "at", header: "Taken", sort: (v) => v.at, cell: (v) => <span className="num">{fmtDateTime(v.at)}</span> },
    { id: "bp", header: "Blood pressure", cell: (v) => <span className="num">{v.systolic}/{v.diastolic}</span> },
    { id: "pulse", header: "Pulse", hide: "sm", align: "end", cell: (v) => <span className="num">{v.pulse}</span> },
    { id: "temp", header: "Temp, °C", hide: "sm", align: "end", cell: (v) => <span className="num">{v.temperature.toFixed(1)}</span> },
    { id: "spo2", header: "Oxygen", hide: "sm", align: "end", cell: (v) => <span className="num">{v.spo2}%</span> },
    { id: "by", header: "By", hide: "lg", cell: (v) => v.by },
  ];
  return (
    <Page title="Vitals" description="Readings as taken. The app does not judge them: tell the doctor about anything that worries you.">
      <Section title="To record today"><VisitRows visits={pending} limit={20} empty="All vitals are recorded" icon="check-circle" detail={(a) => `Visit at ${fmtTime(a.time)}`} action={(a) => patient(a.patientId) && <Button size="sm" variant="primary" onClick={() => setRecording({ patient: patient(a.patientId)!, visit: a })}>Record</Button>} /></Section>
      <Section title="Another patient" className="max-w-md">
        <ul className="rows">{patients.filter((p) => !pending.some((a) => a.patientId === p.id)).slice(0, 6).map((p) => <li key={p.id}><span className="min-w-0 flex-1"><Person name={p.name} detail={p.id} /></span><Button size="sm" onClick={() => setRecording({ patient: p })}>Record</Button></li>)}</ul>
      </Section>
      <Section title="Recorded"><RecordTable label="Vitals" rows={vitals} rowId={(v) => v.id} columns={columns} initialSort={{ id: "at", desc: true }} empty={<EmptyState icon="clock" title="No vitals yet" />} /></Section>
      {recording && <VitalsForm patient={recording.patient} visit={recording.visit} onClose={() => setRecording(null)} />}
    </Page>
  );
}
