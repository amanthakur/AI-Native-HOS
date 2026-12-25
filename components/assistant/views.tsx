"use client";

import { useState } from "react";
import { Avatar, Button, CopyButton, EmptyState, Icon, Markdown, type IconSource } from "neev";
import { heartPulse } from "neev/icons";
import { GoTo } from "@/components/ui/go-to";
import { useGo } from "@/hooks/use-session";
import { useAsk, useAssistantContext } from "@/hooks/use-assistant";
import { first, live } from "@/lib/assistant/shared";
import type { View } from "@/lib/assistant/types";
import { invoiceDue } from "@/lib/billing";
import { dayState, slotsFor } from "@/lib/scheduling";
import { addDays, toISO } from "@/lib/utils/dates";
import { fmtDate, fmtTime, fmtWeekday, inr } from "@/lib/utils/format";
import { useUi } from "@/store/ui";

// What opens beside the chat. These read the live records, so approving something in the chat changes them at once.

/** The name of a view, for its button and its heading. */
export function useViewTitle(v: View | undefined) {
  const c = useAssistantContext();
  if (!v || !c) return "";
  if (v.kind === "document") return v.title;
  if (v.kind === "patient") return c.find("patients", v.id)?.name ?? "Patient";
  const who = v.doctorId === c.session.user.doctorId ? "My day" : c.find("doctors", v.doctorId)?.name ?? "The day";
  return `${who}, ${fmtWeekday(v.date)}`;
}

export function ViewBody({ view: v }: { view: View }) {
  if (v.kind === "patient") return <PatientView id={v.id} />;
  if (v.kind === "day") return <DayView key={`${v.date}${v.doctorId}`} date={v.date} doctorId={v.doctorId} />;
  return <DocumentView title={v.title} markdown={v.markdown} />;
}

function PatientView({ id }: { id: string }) {
  const go = useGo();
  const c = useAssistantContext();
  const ask = useAsk();
  const open = useUi((s) => s.open);
  const p = c?.find("patients", id);
  if (!c || !p) return <EmptyState icon="user" title="This patient is not on your list" />;
  const clinical = c.can("patients.view_medical_history");
  const visits = c.list("appointments").filter((a) => a.patientId === id && live(a));
  const vitals = clinical ? c.list("vitals").filter((v) => v.patientId === id).sort((a, b) => b.at.localeCompare(a.at))[0] : undefined;
  const notes = clinical ? c.list("notes").filter((n) => n.patientId === id).sort((a, b) => b.at.localeCompare(a.at)) : [];
  const follow = c.can("tasks.view") ? c.list("followUps").filter((f) => f.patientId === id && f.status === "Pending").sort((a, b) => a.dueOn.localeCompare(b.dueOn)) : [];
  const due = c.can("billing.view") ? c.list("invoices").filter((i) => i.patientId === id).reduce((n, i) => n + invoiceDue(i), 0) : undefined;
  // Everything that happened and is planned, on one line, newest first.
  const nowISO = c.now.toISOString();
  const local = (iso: string) => toISO(new Date(iso));
  const day = (d: string) => (d === c.today ? "Today" : d === addDays(c.today, 1) ? "Tomorrow" : fmtDate(d));
  const story = [
    ...visits.map((a) => ({ id: a.id, at: new Date(`${a.date}T${a.time}`).toISOString(), when: `${day(a.date)}, ${fmtTime(a.time)}`, icon: "calendar" as IconSource, title: `${a.reason}, ${c.find("doctors", a.doctorId)?.name ?? "a doctor"}. ${a.status}`, visit: a.id as string | undefined })),
    ...follow.map((f) => ({ id: f.id, at: new Date(`${f.dueOn}T23:59`).toISOString(), when: `Due ${day(f.dueOn).replace(/^To/, "to")}`, icon: "clock" as IconSource, title: `Follow-up: ${f.reason.toLowerCase()}`, visit: undefined })),
    ...notes.map((n) => ({ id: n.id, at: n.at, when: day(local(n.at)), icon: "edit" as IconSource, title: n.text, visit: undefined })),
    ...(clinical ? c.list("vitals").filter((v) => v.patientId === id) : []).map((v) => ({ id: v.id, at: v.at, when: day(local(v.at)), icon: heartPulse as IconSource, title: `Vitals by ${v.by}: ${v.systolic}/${v.diastolic}, pulse ${v.pulse}`, visit: undefined })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 9);
  const about = { about: id, names: [p.name] };
  return (
    <div className="sheet-view">
      <header className="life">
        <Avatar name={p.name} size="lg" decorative />
        <div className="min-w-0"><strong>{p.name}</strong><span>{p.age}, {p.gender}. {p.id}</span></div>
        {clinical && <p data-on={p.allergies.length ? "" : undefined}><Icon name={p.allergies.length ? "alert" : "check"} />{p.allergies.length ? <span>Allergies: <strong>{p.allergies.join(", ")}</strong></span> : <span>No allergies recorded</span>}</p>}
      </header>
      <div className="sheet-view__do">
        {c.can("patients.write_notes") && <Button size="sm" icon="edit" onClick={() => ask("Write a note", about)}>Note</Button>}
        {c.can("patients.record_vitals") && <Button size="sm" icon={heartPulse} onClick={() => ask("Record vitals", about)}>Vitals</Button>}
        {clinical && <Button size="sm" icon="doc" onClick={() => go("patient-profile", { id, tab: "records" })}>Reports</Button>}
        {c.can("appointments.create") && <Button size="sm" icon="calendar" onClick={() => ask("Book a visit", about)}>Book</Button>}
      </div>
      {clinical && <section><h3>Vitals</h3>{vitals ? <><dl className="readings"><div><dt>BP</dt><dd>{vitals.systolic}/{vitals.diastolic}</dd></div><div><dt>Pulse</dt><dd>{vitals.pulse}</dd></div><div><dt>Temp</dt><dd>{vitals.temperature.toFixed(1)}°</dd></div><div><dt>Oxygen</dt><dd>{vitals.spo2}%</dd></div></dl><small className="quiet">{fmtDate(toISO(new Date(vitals.at)))}, by {vitals.by}</small></> : <p className="quiet m-0">None recorded</p>}</section>}
      {clinical && <section><h3>On record</h3><ul className="sheet-view__rows">
        <li><div><span>{p.conditions.join(", ") || "No conditions"}<small>Conditions</small></span></div></li>
        {p.medications.length ? p.medications.map((m) => <li key={m.id}><div><span>{m.name}<small>{m.dose}, since {fmtDate(m.since)}</small></span></div></li>) : <li><div><span>None recorded<small>Medicines</small></span></div></li>}
      </ul></section>}
      <section><h3>Story</h3>
        <ol className="story">
          {story.map((e, i) => (
            <li key={e.id} data-when={e.at >= nowISO ? "next" : "past"} data-turn={e.at < nowISO && (i === 0 || story[i - 1].at >= nowISO) ? "" : undefined}>
              <Icon name={e.icon} />
              {e.visit ? <button type="button" onClick={() => open({ kind: "view-appointment", id: e.visit! })}><time>{e.when}</time><span>{e.title}</span></button> : <div><time>{e.when}</time><span>{e.title}</span></div>}
            </li>
          ))}
          {!story.length && <li className="quiet">Nothing yet</li>}
        </ol>
      </section>
      {!clinical && <section><h3>Contact</h3><p className="m-0">{p.phone}</p><p className="m-0 quiet">{[p.address, p.city].filter(Boolean).join(", ")}</p></section>}
      {due !== undefined && <section><h3>To pay</h3><p className="m-0 num text-lg font-medium">{inr(due)}</p></section>}
      <GoTo className="sheet-view__all" screen="patient-profile" params={{ id }}>Open the full record<Icon name="arrow-right" /></GoTo>
      <span className="nv-sr-only">Everything here is demo data about {first(p.name)}.</span>
    </div>
  );
}

function DayView({ date: start, doctorId }: { date: string; doctorId?: string }) {
  const c = useAssistantContext();
  const ask = useAsk();
  const open = useUi((s) => s.open);
  const [date, setDate] = useState(start);
  const doctor = c?.find("doctors", doctorId);
  if (!c || !doctor) return <EmptyState icon="calendar" title="These hours are not on your list" />;
  const state = dayState(doctor, date);
  const slots = slotsFor(doctor, date, c.busy());
  // One line for a run of free slots would hide the times, so each slot stays. A visit longer than a slot is said once.
  const rows = slots.filter((s, i) => s.state !== "break" && !(s.appointment && slots[i - 1]?.appointment?.id === s.appointment.id));
  return (
    <div className="sheet-view">
      <div className="day-view__nav"><Button size="icon-sm" variant="ghost" icon="chevron-left" aria-label="The day before" onClick={() => setDate(addDays(date, -1))} /><strong aria-live="polite">{fmtWeekday(date)}{date === c.today ? ", today" : ""}</strong><Button size="icon-sm" variant="ghost" icon="chevron-right" aria-label="The day after" onClick={() => setDate(addDays(date, 1))} /></div>
      {!state.open ? <EmptyState icon="calendar" title={state.label} description={`${doctor.name} is not in on this day.`} /> : (
        <ol className="day-view">
          {rows.map((s) => {
            const a = s.appointment;
            const body = <><time>{fmtTime(s.time)}</time><span>{a ? a.patientName : s.state === "free" ? "Free" : "Past"}{a?.reason && <small>{a.reason}</small>}</span></>;
            return (
              <li key={s.time} data-state={a ? "booked" : s.state}>
                {a?.patientId ? <button type="button" onClick={() => open({ kind: "view-appointment", id: a.id })}>{body}</button>
                  : s.state === "free" && c.can("appointments.create") ? <button type="button" aria-label={`Book ${fmtTime(s.time)}`} onClick={() => open({ kind: "new-appointment", defaults: { doctorId: doctor.id, date, time: s.time } })}>{body}<Icon name="plus" /></button>
                  : <div>{body}</div>}
              </li>
            );
          })}
        </ol>
      )}
      {doctorId === c.session.user.doctorId && <Button size="sm" onClick={() => ask(`Put me on leave on ${fmtWeekday(date).split(", ")[1]}`)}>Take this day off</Button>}
    </div>
  );
}

function DocumentView({ title, markdown }: { title: string; markdown: string }) {
  const save = () => {
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${title.toLowerCase().replace(/\s+/g, "-")}.md` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="sheet-view">
      <div className="paper"><Markdown>{markdown.replace(/^# .*\n+/, "")}</Markdown></div>
      <div className="sheet-view__do"><CopyButton value={markdown} label="Copy" size="sm" /><Button size="sm" icon="download" onClick={save}>Download</Button></div>
    </div>
  );
}
