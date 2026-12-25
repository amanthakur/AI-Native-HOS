"use client";

import { useState } from "react";
import { Button, Checkbox, EmptyState, Lozenge, SegmentedControl, toast } from "neev";
import { DateField, FormDialog, FormGrid, PickerField, SelectField, TextField, TimeField } from "@/components/ui/form";
import { GoTo } from "@/components/ui/go-to";
import { Page, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useBranchList, useList, useLookup } from "@/hooks/use-data";
import { useCan, useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { addDays, today } from "@/lib/utils/dates";
import { fmtDate, fmtStamp, plural } from "@/lib/utils/format";
import { clinicalTaskSchema, followUpSchema } from "@/lib/validations";
import { myName } from "@/store/session";
import { useUi } from "@/store/ui";
import type { ClinicalTask, FollowUp } from "@/types";

/** Tasks for the signed-in doctor or nurse, and the ones they gave to others. */
export function useMyTasks() {
  const session = useSession();
  const tasks = useList("clinicalTasks");
  const me = [session?.user.doctorId, session?.user.staffId].filter(Boolean) as string[];
  const order = (a: ClinicalTask, b: ClinicalTask) => Number(a.done) - Number(b.done) || Number(b.priority === "Urgent") - Number(a.priority === "Urgent") || a.dueAt.localeCompare(b.dueAt);
  return { me, mine: tasks.filter((t) => me.includes(t.assigneeId)).sort(order), given: tasks.filter((t) => !me.includes(t.assigneeId) && t.createdBy === session?.user.name).sort(order) };
}

export function TaskRows({ tasks, limit = 50, empty = "No tasks" }: { tasks: ClinicalTask[]; limit?: number; empty?: string }) {
  const can = useCan();
  const patient = useLookup("patients");
  if (!tasks.length) return <div className="panel"><EmptyState icon="check-circle" title={empty} /></div>;
  return (
    <ul className="rows">
      {tasks.slice(0, limit).map((t) => (
        <li key={t.id}>
          <Checkbox aria-label={`Done: ${t.title}`} checked={t.done} disabled={!can("tasks.manage")} onChange={(e) => void api.clinicalTasks.update(t.id, { done: e.target.checked })} />
          <span className="grid min-w-0 flex-1">
            <span className={t.done ? "text-ink-3 line-through" : ""}>{t.title}</span>
            <small className="quiet"><GoTo plain className="font-medium text-ink-2 no-underline hover:text-accent" screen="patient-profile" params={{ id: t.patientId }}>{patient(t.patientId)?.name ?? t.patientId}</GoTo>, due {fmtStamp(t.dueAt)}, from {t.createdBy}</small>
          </span>
          {t.priority === "Urgent" && !t.done && <Lozenge tone="danger">Urgent</Lozenge>}
        </li>
      ))}
    </ul>
  );
}

export function ClinicalTasksPage() {
  const can = useCan();
  const { mine, given } = useMyTasks();
  const [show, setShow] = useState("open");
  const [adding, setAdding] = useState(false);
  const pick = (list: ClinicalTask[]) => list.filter((t) => (show === "open" ? !t.done : show === "done" ? t.done : true));
  return (
    <Page title="Clinical Tasks" description={`${plural(mine.filter((t) => !t.done).length, "task")} for you.`} actions={can("tasks.manage") && <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add task</Button>}>
      <SegmentedControl label="Show" value={show} onValueChange={setShow} options={[{ value: "open", label: "To do" }, { value: "done", label: "Done" }, { value: "all", label: "All" }]} />
      <Section title="For you"><TaskRows key={show} tasks={pick(mine)} empty={show === "done" ? "Nothing done yet" : "Nothing to do"} /></Section>
      {given.length > 0 && <Section title="You gave to others"><TaskRows tasks={pick(given)} /></Section>}
      {adding && <TaskForm onClose={() => setAdding(false)} />}
    </Page>
  );
}

function TaskForm({ onClose }: { onClose: () => void }) {
  const session = useSession();
  const patients = useList("patients");
  const nurses = useBranchList("staff").filter((s) => /nurse/i.test(s.role) && s.status === "Active");
  const doctors = useList("doctors");
  const me = session?.user.doctorId ?? session?.user.staffId ?? "";
  const people = [{ value: me, label: "Me" }, ...nurses.filter((n) => n.id !== me).map((n) => ({ value: n.id, label: `${n.name}, ${n.role.toLowerCase()}` })), ...(session?.base === "nurse" ? doctors.filter((d) => session.branchIds.includes(d.branchId)).map((d) => ({ value: d.id, label: d.name })) : [])];
  return (
    <FormDialog open onClose={onClose} title="Add a clinical task" schema={clinicalTaskSchema} submitLabel="Add task" defaults={{ title: "", patientId: "", assigneeId: me, dueOn: today(), dueAt: "17:00", priority: "Normal" }}
      onSubmit={async ({ dueOn, dueAt, ...v }) => { await api.clinicalTasks.create({ ...v, dueAt: new Date(`${dueOn}T${dueAt}`).toISOString(), done: false, createdBy: myName() }); toast.success("Task added"); }}>
      <FormGrid>
        <TextField name="title" label="What needs doing" wide />
        <PickerField name="patientId" label="Patient" placeholder="Search your patients" options={patients.map((p) => ({ value: p.id, label: p.name, description: p.id }))} />
        <SelectField name="assigneeId" label="Who does it" options={people} />
        <DateField name="dueOn" label="Due date" min={today()} />
        <TimeField name="dueAt" label="Due time" />
        <SelectField name="priority" label="Priority" options={["Normal", "Urgent"]} />
      </FormGrid>
    </FormDialog>
  );
}

export function FollowUpRows({ items, limit = 50 }: { items: FollowUp[]; limit?: number }) {
  const can = useCan();
  const open = useUi((s) => s.open);
  const [patient, doctor] = [useLookup("patients"), useLookup("doctors")];
  if (!items.length) return <div className="panel"><EmptyState icon="calendar" title="No follow-up is due" /></div>;
  return (
    <ul className="rows">
      {[...items].sort((a, b) => a.dueOn.localeCompare(b.dueOn)).slice(0, limit).map((f) => (
        <li key={f.id} className="flex-wrap">
          <span className="grid min-w-0 flex-[1_1_12rem]"><GoTo plain className="text-ink no-underline hover:text-accent" screen="patient-profile" params={{ id: f.patientId }}>{patient(f.patientId)?.name ?? f.patientId}</GoTo><small className="quiet">{f.reason}, {doctor(f.doctorId)?.name}</small></span>
          <span className={`num text-sm ${f.status === "Pending" && f.dueOn < today() ? "text-danger" : "text-ink-2"}`}>{f.dueOn === today() ? "Today" : fmtDate(f.dueOn)}</span>
          <StatusBadge status={f.status} />
          {f.status !== "Done" && can("tasks.manage") && (
            <span className="flex gap-2">
              {f.status === "Pending" && can("appointments.create") && <Button size="sm" onClick={() => open({ kind: "new-appointment", defaults: { patientId: f.patientId, doctorId: f.doctorId, date: f.dueOn < today() ? today() : f.dueOn, followUpId: f.id } })}>Book visit</Button>}
              <Button size="sm" onClick={() => { void api.followUps.update(f.id, { status: "Done" }); toast("Follow-up done", { action: { label: "Undo", onClick: () => void api.followUps.update(f.id, { status: f.status }) } }); }}>Mark done</Button>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function FollowUpsPage() {
  const can = useCan();
  const items = useList("followUps");
  const patients = useList("patients");
  const appointments = useList("appointments");
  const [show, setShow] = useState("open");
  const [adding, setAdding] = useState(false);
  return (
    <Page title="Follow-ups" description="Patients to see or call again." actions={can("tasks.manage") && <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add follow-up</Button>}>
      <SegmentedControl label="Show" value={show} onValueChange={setShow} options={[{ value: "open", label: "To do" }, { value: "Done", label: "Done" }]} />
      <FollowUpRows items={items.filter((f) => (show === "Done") === (f.status === "Done"))} />
      {adding && (
        <FormDialog open onClose={() => setAdding(false)} size="md" title="Add a follow-up" schema={followUpSchema} submitLabel="Add follow-up" defaults={{ patientId: "", dueOn: addDays(today(), 7), reason: "" }}
          onSubmit={async (v) => {
            const last = appointments.filter((a) => a.patientId === v.patientId).sort((a, b) => b.date.localeCompare(a.date))[0];
            if (!last) throw new Error("This patient has no visit with a doctor yet.");
            await api.followUps.create({ ...v, doctorId: last.doctorId, status: "Pending" });
            toast.success("Follow-up added");
          }}>
          <PickerField name="patientId" label="Patient" placeholder="Search your patients" options={patients.map((p) => ({ value: p.id, label: p.name, description: p.id }))} />
          <FormGrid><DateField name="dueOn" label="Due on" min={today()} /><TextField name="reason" label="Reason" /></FormGrid>
        </FormDialog>
      )}
    </Page>
  );
}
