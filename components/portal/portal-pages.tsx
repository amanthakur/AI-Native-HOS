"use client";

import { useState } from "react";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { Avatar, Button, EmptyState, Icon, SectionMessage, Tabs, TabsList, TabsPanel, TabsTrigger, Textarea, formatBytes, toast, useConfirm } from "neev";
import { Home } from "@/components/home/home";
import { RescheduleDialog } from "@/components/appointments/appointment-dialogs";
import { SlotPicker } from "@/components/appointments/slot-picker";
import { InvoicesTable } from "@/components/billing/invoices-table";
import { ChatMessages } from "@/components/inbox/chat-messages";
import { AreaField, DateField, FormGrid, PhoneField, SchemaForm, SelectField, TextField, toOptions } from "@/components/ui/form";
import { GoTo } from "@/components/ui/go-to";
import { Facts, Kpis, Page, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useList, useLookup, useSettings } from "@/hooks/use-data";
import { useGo, useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { invoiceDue } from "@/lib/billing";
import { dayState } from "@/lib/scheduling";
import { bookAppointment, cancelAppointment } from "@/lib/services/appointments";
import { portalMessage } from "@/lib/services/clinical";
import { addDays, today } from "@/lib/utils/dates";
import { fmtDate, fmtTime, fmtWeekday, inr, plural } from "@/lib/utils/format";
import { portalBookingSchema, profileSchema } from "@/lib/validations";
import type { Appointment, Doctor, Patient } from "@/types";

// The patient portal. Every list here holds one person's own records, because lib/permissions/scope.ts gives nothing else.

const useMe = () => useLookup("patients")(useSession()?.user.patientId);
const active = (a: Appointment) => a.date >= today() && (a.status === "Confirmed" || a.status === "Pending" || a.status === "Checked in");
const soonest = (a: Appointment, b: Appointment) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`);

export function PortalDashboard() {
  const me = useMe();
  const go = useGo();
  const visits = useList("appointments");
  const due = useList("invoices").reduce((n, i) => n + invoiceDue(i), 0);
  const doctor = useLookup("doctors");
  const chat = useList("conversations")[0];
  if (!me) return <NoRecord />;
  const upcoming = visits.filter(active).sort(soonest);
  const past = visits.filter((a) => !active(a)).sort((a, b) => soonest(b, a));
  const mine = [...new Set(visits.map((a) => a.doctorId))].map(doctor).filter((d): d is NonNullable<typeof d> => !!d);
  const last = chat?.messages.findLast((m) => m.from === "ai" || m.from === "human");
  return (
    <Home actions={<Button variant="primary" icon="plus" onClick={() => go("portal-book")}>Book a visit</Button>}>
      {upcoming[0] ? <NextVisit visit={upcoming[0]} /> : <div className="panel"><EmptyState icon="calendar" title="No visit booked" description="Choose a department, a doctor and a time that suits you." action={<Button variant="primary" onClick={() => go("portal-book")}>Book a visit</Button>} /></div>}
      <Kpis columns={3} items={[
        { label: "Upcoming visits", value: upcoming.length, note: <GoTo className="font-medium text-accent no-underline hover:text-ink" screen="portal-appointments">See all</GoTo> },
        { label: "Balance due", value: inr(due), note: <GoTo className="font-medium text-accent no-underline hover:text-ink" screen="portal-bills">{due ? "See my bills" : "Nothing to pay"}</GoTo>, tone: undefined },
        { label: "Documents", value: me.documents.length, note: <GoTo className="font-medium text-accent no-underline hover:text-ink" screen="portal-documents">Open documents</GoTo> },
      ]} />
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="My doctors">
          {mine.length ? <ul className="rows">{mine.slice(0, 4).map((d) => <li key={d.id}><DoctorLine doctor={d} /><Button size="sm" onClick={() => go("portal-book")}>Book again</Button></li>)}</ul> : <p className="quiet m-0">Doctors you visit will show up here.</p>}
        </Section>
        <Section title="Messages from the hospital" action={<GoTo screen="portal-messages">Open messages</GoTo>}>
          <div className="panel">{last ? <p className="m-0 line-clamp-3">{last.text}</p> : <p className="quiet m-0">No messages yet.</p>}</div>
        </Section>
        <Section title="Past visits" action={<GoTo screen="portal-appointments">See all</GoTo>}><VisitList visits={past.slice(0, 4)} empty="No past visits yet" /></Section>
        <Prescriptions limit={2} />
      </div>
    </Home>
  );
}

const NoRecord = () => <div className="page"><EmptyState icon="user" headingLevel={2} title="No patient record is linked to this account" description="Ask the front desk to link your record." /></div>;

function DoctorLine({ doctor: d }: { doctor: Doctor }) {
  const department = useLookup("departments")(d.departmentId);
  return <span className="flex min-w-0 flex-1 items-center gap-3"><Avatar name={d.name.replace("Dr. ", "")} decorative /><span className="grid min-w-0">{d.name}<small className="quiet">{department?.name}, {d.qualification}. Speaks {d.languages.join(", ")}</small></span></span>;
}

function NextVisit({ visit: a }: { visit: Appointment }) {
  const doctor = useLookup("doctors")(a.doctorId);
  const branch = useLookup("branches")(a.branchId);
  return (
    <section className="panel grid gap-5" aria-label="Your next visit">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1"><span className="text-ink-2">Your next visit</span><strong className="text-xl font-medium tracking-tight">{a.date === today() ? "Today" : fmtWeekday(a.date)} at {fmtTime(a.time)}</strong></div>
        <StatusBadge status={a.status} />
      </div>
      <Facts items={[["Doctor", doctor && `${doctor.name}, ${doctor.specialization}`], ["Where", a.type === "Online" ? "Online" : branch && `${branch.name}, ${branch.address}`], ["Reference", a.id], ["Fee", doctor && inr(doctor.fee)]]} />
      <VisitActions visit={a} />
    </section>
  );
}

/** Change or cancel, while the hospital's rules still allow it. */
function VisitActions({ visit: a }: { visit: Appointment }) {
  const { cancelHours } = useSettings().appointments;
  const phone = useLookup("branches")(a.branchId)?.phone;
  const [moving, setMoving] = useState(false);
  const [confirm, dialog] = useConfirm();
  const [late] = useState(() => (new Date(`${a.date}T${a.time}`).getTime() - Date.now()) / 36e5 < cancelHours);
  if (a.status === "Checked in") return <p className="quiet m-0">You are checked in. The doctor will call you.</p>;
  if (late) return <p className="quiet m-0">Visits can be changed here until {cancelHours} hours before. To change this one, call {phone}.</p>;
  const cancel = async () => {
    if (!(await confirm({ title: "Cancel this visit?", description: `${fmtWeekday(a.date)} at ${fmtTime(a.time)}. Someone else can then take the slot.`, confirmLabel: "Cancel visit", cancelLabel: "Keep visit", tone: "danger" }))) return;
    await cancelAppointment(a.id, "Cancelled by the patient in the portal");
    toast("Visit cancelled");
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => setMoving(true)}>Change time</Button>
      <Button size="sm" variant="ghost" className="text-danger" onClick={() => void cancel()}>Cancel visit</Button>
      {moving && <RescheduleDialog appointment={a} onClose={() => setMoving(false)} />}
      {dialog}
    </div>
  );
}

function VisitList({ visits, empty, actions }: { visits: Appointment[]; empty: string; actions?: boolean }) {
  const doctor = useLookup("doctors");
  const branch = useLookup("branches");
  if (!visits.length) return <div className="panel"><EmptyState icon="calendar" title={empty} /></div>;
  return (
    <ul className="rows">
      {visits.map((a) => (
        <li key={a.id} className="flex-wrap">
          <span className="grid min-w-0 flex-[1_1_14rem]"><span>{fmtDate(a.date)} at {fmtTime(a.time)}</span><small className="quiet">{doctor(a.doctorId)?.name}, {branch(a.branchId)?.name}. {a.id}</small></span>
          <StatusBadge status={a.status} />
          {actions && <div className="w-full"><VisitActions visit={a} /></div>}
        </li>
      ))}
    </ul>
  );
}

export function PortalAppointments() {
  const go = useGo();
  const visits = useList("appointments");
  return (
    <Page title="My Appointments" actions={<Button variant="primary" icon="plus" onClick={() => go("portal-book")}>Book a visit</Button>}>
      <Tabs defaultValue="upcoming">
        <TabsList aria-label="Which visits"><TabsTrigger value="upcoming">Upcoming</TabsTrigger><TabsTrigger value="past">Past</TabsTrigger></TabsList>
        <TabsPanel value="upcoming" className="pt-4"><VisitList actions visits={visits.filter(active).sort(soonest)} empty="No visit booked" /></TabsPanel>
        <TabsPanel value="past" className="pt-4"><VisitList visits={visits.filter((a) => !active(a)).sort((a, b) => soonest(b, a))} empty="No past visits yet" /></TabsPanel>
      </Tabs>
    </Page>
  );
}

export function PortalBook() {
  const me = useMe();
  const settings = useSettings();
  const [booked, setBooked] = useState<Appointment | null>(null);
  const doctor = useLookup("doctors");
  const branch = useLookup("branches");
  const go = useGo();
  if (!me) return <NoRecord />;
  if (booked)
    return (
      <Page title="Book Appointment" narrow>
        <div className="panel grid gap-5">
          <div className="flex items-center gap-3"><Icon name="check-circle" className="text-2xl text-success" /><h2 className="m-0 text-xl font-medium">{booked.status === "Confirmed" ? "Your visit is booked" : "The front desk will confirm your visit"}</h2></div>
          <Facts items={[["Reference", booked.id], ["When", `${fmtWeekday(booked.date)} at ${fmtTime(booked.time)}`], ["Doctor", doctor(booked.doctorId)?.name], ["Where", branch(booked.branchId)?.name]]} />
          <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => go("portal-appointments")}>See my appointments</Button><Button onClick={() => setBooked(null)}>Book another</Button></div>
          <p className="quiet m-0">Demo booking. No message is sent.</p>
        </div>
      </Page>
    );
  return (
    <Page title="Book Appointment" description="Pick a department first. You see only times that are free." narrow>
      <div className="panel">
        <SchemaForm schema={portalBookingSchema} defaults={{ departmentId: "", doctorId: "", date: today(), time: "", reason: "" }} submitLabel="Book visit" onSubmit={async (v) => {
          setBooked(await bookAppointment({ ...v, patientId: me.id, patientName: me.name, phone: me.phone, age: me.age, gender: me.gender, type: "In-person", source: "Website", status: settings.appointments.autoConfirm ? "Confirmed" : "Pending" }));
        }}>
          <BookingFields />
        </SchemaForm>
      </div>
      <SectionMessage tone="warning" title="In an emergency, do not book here">Call 112 or 108, or go to the nearest emergency room.</SectionMessage>
    </Page>
  );
}

function BookingFields() {
  const [departments, doctors] = [useList("departments").filter((d) => d.status === "Active"), useList("doctors")];
  const branch = useLookup("branches");
  const { advanceDays } = useSettings().appointments;
  const { control, setValue } = useFormContext<{ departmentId: string; doctorId: string; date: string; time: string }>();
  const [departmentId, doctorId, date] = useWatch({ control, name: ["departmentId", "doctorId", "date"] });
  const { field, fieldState } = useController({ control, name: "time" });
  const doctor = doctors.find((d) => d.id === doctorId);
  const theirs = doctors.filter((d) => d.departmentId === departmentId);
  const clear = () => setValue("time", "");
  return (
    <>
      <FormGrid>
        <SelectField name="departmentId" label="Department" placeholder="Choose" options={toOptions(departments)} onPick={() => { setValue("doctorId", ""); clear(); }} />
        <SelectField name="doctorId" label="Doctor" placeholder={departmentId ? "Choose" : "Choose a department first"} disabled={!departmentId} options={theirs.map((d) => ({ value: d.id, label: `${d.name}, ${branch(d.branchId)?.city}` }))} onPick={clear} />
        <DateField name="date" label="Date" min={today()} max={addDays(today(), advanceDays)} isDisabled={doctor ? (d) => !dayState(doctor, d).open : undefined} onPick={clear} />
        {doctor && <div className="wide flex items-center justify-between gap-3 rounded-md bg-sunken p-3"><DoctorLine doctor={doctor} /><span className="num font-medium">{inr(doctor.fee)}</span></div>}
        <div className="wide grid gap-2">
          <span className="font-medium">Time</span>
          <SlotPicker doctor={doctor} date={date} value={field.value as "" | string} onChange={field.onChange} onDate={(d, t) => { setValue("date", d); field.onChange(t); }} />
          {fieldState.error && <p className="m-0 text-sm text-danger" role="alert">{fieldState.error.message}</p>}
        </div>
        <AreaField name="reason" label="Reason for the visit" description="A few words are enough." wide />
      </FormGrid>
    </>
  );
}

function Prescriptions({ limit = 50 }: { limit?: number }) {
  const doctor = useLookup("doctors");
  const notes = useList("notes").filter((n) => n.medicines.length).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Section title="Prescriptions" description="Written by your doctor. Do not change how you take a medicine without asking them.">
      {notes.length ? notes.slice(0, limit).map((n) => (
        <article key={n.id} className="panel grid gap-2">
          <header className="flex flex-wrap justify-between gap-2"><strong className="font-medium">{doctor(n.doctorId)?.name}</strong><span className="quiet">{fmtDate(n.at.slice(0, 10))}</span></header>
          <ul className="rows">{n.medicines.map((m, i) => <li key={i}><span className="grid flex-1">{m.name}<small className="quiet">{m.dose}</small></span><span className="quiet">{plural(m.days, "day")}</span></li>)}</ul>
        </article>
      )) : <div className="panel"><EmptyState icon="doc" title="No prescriptions yet" /></div>}
    </Section>
  );
}

export function PortalDocuments() {
  const me = useMe();
  if (!me) return <NoRecord />;
  return (
    <Page title="My Documents" actions={<Button icon="printer" onClick={() => window.print()}>Print</Button>}>
      <Prescriptions />
      <Section title="Reports and files" description="Shared by the hospital">
        {me.documents.length ? <ul className="rows">{me.documents.map((d) => <li key={d.id}><Icon name="doc" className="text-ink-3" /><span className="grid min-w-0 flex-1"><span className="truncate">{d.name}</span><small className="quiet">{d.kind}, {formatBytes(d.size)}, {fmtDate(d.uploadedOn)}</small></span><Button size="sm" onClick={() => toast("This demo has no file behind the name", { description: "The real product opens it from private storage." })}>Open</Button></li>)}</ul> : <div className="panel"><EmptyState icon="doc" title="No documents yet" /></div>}
      </Section>
    </Page>
  );
}

export function PortalBills() {
  const invoices = useList("invoices");
  const due = invoices.reduce((n, i) => n + invoiceDue(i), 0);
  const { upiId } = useSettings().billing;
  return (
    <Page title="My Bills" description="Open a bill to see what it is for and what you have paid.">
      <Kpis columns={2} items={[{ label: "To pay", value: inr(due), note: due && upiId ? `At any counter, or by UPI to ${upiId} (demo, do not pay)` : "Nothing due" }, { label: "Bills", value: invoices.length }]} />
      <InvoicesTable rows={invoices} hidePatient />
    </Page>
  );
}

export function PortalMessages() {
  const me = useMe();
  const chat = useList("conversations")[0];
  const [text, setText] = useState("");
  if (!me) return <NoRecord />;
  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    await portalMessage(me, t);
  };
  // The team's internal notes are not for the patient. A real server must leave them out of the answer.
  const mine = chat && { ...chat, messages: chat.messages.filter((m) => m.from !== "note") };
  return (
    <Page title="Messages" description="The front desk answers during working hours. For emergencies call 112 or 108." narrow>
      <div className="phone chat">
        {mine ? <ChatMessages conversation={mine} live /> : <div className="chat__body"><p className="chat__event">Write to the front desk about bookings, bills or documents.</p></div>}
        <div className="chat__foot">
          <div className="chat__compose">
            <Textarea aria-label="Message to the hospital" rows={1} placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
            <Button variant="primary" size="icon" icon="send" aria-label="Send" disabled={!text.trim()} onClick={() => void send()} />
          </div>
          <span className="quiet">Demo. Your message appears in the reception inbox of this browser.</span>
        </div>
      </div>
    </Page>
  );
}

/** What the hospital holds about this patient, inside their profile. */
export function PortalRecord() {
  const me = useMe();
  const branch = useLookup("branches")(me?.branchId);
  if (!me) return <NoRecord />;
  const p: Patient = me;
  return (
    <>
      <Section title="On your record" description="To change your name, age or blood group, ask the front desk."><Facts items={[["Name", p.name], ["Patient ID", p.id], ["Age and gender", `${p.age}, ${p.gender}`], ["Blood group", p.bloodGroup], ["Home branch", branch?.name], ["Registered on", fmtDate(p.registeredOn)]]} /></Section>
      <Section title="Contact details">
        <div className="panel">
          <SchemaForm stays schema={profileSchema} submitLabel="Save changes" defaults={{ phone: p.phone, email: p.email ?? "", address: p.address, city: p.city, contactName: p.emergencyContact.name, contactRelation: p.emergencyContact.relation, contactPhone: p.emergencyContact.phone }}
            onSubmit={async ({ contactName, contactRelation, contactPhone, email, ...v }) => { await api.patients.update(p.id, { ...v, email: email || undefined, emergencyContact: { name: contactName, relation: contactRelation, phone: contactPhone } }); toast.success("Profile saved"); }}>
            <FormGrid>
              <PhoneField name="phone" label="Mobile number" /><TextField name="email" label="Email (optional)" type="email" /><TextField name="address" label="Address" /><TextField name="city" label="City" />
              <TextField name="contactName" label="Emergency contact" /><TextField name="contactRelation" label="Relation" /><PhoneField name="contactPhone" label="Contact’s phone" />
            </FormGrid>
          </SchemaForm>
        </div>
      </Section>
    </>
  );
}
