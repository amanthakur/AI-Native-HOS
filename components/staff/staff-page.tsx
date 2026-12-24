"use client";

import { useState } from "react";
import { Button, Select, Table, Tabs, TabsList, TabsPanel, TabsTrigger, toast, useConfirm } from "neev";
import { useCan } from "@/hooks/use-session";
import { DateField, FormDialog, FormGrid, PhoneField, SelectField, TextField, toOptions } from "@/components/ui/form";
import { Kpis, Page, Person } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect, matches, RowMenu, Toolbar } from "@/components/ui/toolbar";
import { useBranchList, useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { today, weekOf } from "@/lib/utils/dates";
import { fmtDate, fmtWeekday, plural } from "@/lib/utils/format";
import { staffSchema } from "@/lib/validations";
import type { Attendance, Shift, Staff } from "@/types";

const ROLES = ["Hospital administrator", "Branch manager", "Receptionist", "Senior nurse", "Nurse", "Pharmacist", "Lab technician", "Billing executive", "Physiotherapist", "Store manager", "Ward assistant"];
const SHIFTS: Shift[] = ["Morning", "Evening", "Night", "Off"];
const ATTENDANCE: Attendance[] = ["Present", "Late", "Absent", "On leave"];

export function StaffPage() {
  const can = useCan();
  const staff = useBranchList("staff");
  const [editing, setEditing] = useState<Staff | "new" | null>(null);
  const active = staff.filter((s) => s.status === "Active");
  const count = (a: Attendance) => active.filter((s) => s.attendance === a).length;
  return (
    <Page title="Staff Management" description={`${plural(active.length, "active person", "active people")}. Doctors have their own page.`} actions={can("staff.create") && <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>Add staff</Button>}>
      <Kpis items={[
        { label: "Present today", value: count("Present") + count("Late"), note: `of ${active.length}` },
        { label: "Late", value: count("Late") },
        { label: "Absent", value: count("Absent"), note: count("Absent") ? "Find cover" : undefined, tone: count("Absent") ? "bad" : undefined },
        { label: "On leave", value: count("On leave") },
      ]} />
      <Tabs defaultValue="directory">
        <TabsList aria-label="Staff"><TabsTrigger value="directory">Directory</TabsTrigger><TabsTrigger value="attendance">Attendance</TabsTrigger><TabsTrigger value="shifts">Shifts</TabsTrigger></TabsList>
        <TabsPanel value="directory" className="pt-4"><Directory staff={staff} onEdit={setEditing} /></TabsPanel>
        <TabsPanel value="attendance" className="pt-4"><AttendanceToday staff={active} /></TabsPanel>
        <TabsPanel value="shifts" className="pt-4"><Roster staff={active} /></TabsPanel>
      </Tabs>
      {editing && <StaffForm staff={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </Page>
  );
}

function Directory({ staff, onEdit }: { staff: Staff[]; onEdit: (s: Staff) => void }) {
  const edit = useCan()("staff.edit");
  const branch = useLookup("branches");
  const department = useLookup("departments");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [confirm, confirmDialog] = useConfirm();
  const rows = staff.filter((s) => matches(query, s.name, s.role, s.phone) && (!role || s.role === role) && (!status || s.status === status));
  const columns: Col<Staff>[] = [
    { id: "name", header: "Name", sort: (s) => s.name, cell: (s) => <Person name={s.name} detail={s.role} /> },
    { id: "phone", header: "Phone", hide: "sm", cell: (s) => <span className="num">{s.phone}</span> },
    { id: "dep", header: "Department", hide: "lg", sort: (s) => department(s.departmentId)?.name ?? "", cell: (s) => department(s.departmentId)?.name ?? <span className="quiet">All departments</span> },
    { id: "branch", header: "Branch", hide: "sm", sort: (s) => branch(s.branchId)?.name ?? "", cell: (s) => branch(s.branchId)?.name },
    { id: "joined", header: "Joined", hide: "lg", sort: (s) => s.joinedOn, cell: (s) => fmtDate(s.joinedOn) },
    { id: "status", header: "Status", sort: (s) => s.status, cell: (s) => <StatusBadge status={s.status} /> },
    { id: "actions", header: "Actions", quiet: true, align: "end", cell: (s) => <RowMenu label={`Actions for ${s.name}`} actions={[
      { label: "Edit", allow: edit, icon: "edit", onSelect: () => onEdit(s) },
      { label: s.status === "Active" ? "Make inactive" : "Make active", allow: edit, icon: s.status === "Active" ? "pause" : "play", onSelect: () => { void api.staff.update(s.id, { status: s.status === "Active" ? "Inactive" : "Active" }); toast(`${s.name} is ${s.status === "Active" ? "inactive" : "active"}`); } }, "-",
      { label: "Remove", allow: edit, icon: "trash", danger: true, onSelect: async () => { if (await confirm({ title: `Remove ${s.name}?`, description: "To keep the record, make them inactive instead.", confirmLabel: "Remove", tone: "danger" })) { await api.staff.remove(s.id); toast(`Removed ${s.name}`); } } },
    ]} /> },
  ];
  return (
    <div className="grid gap-4">
      <Toolbar search={query} onSearch={setQuery} placeholder="Search name, role or phone" onClear={role || status ? () => { setRole(""); setStatus(""); } : undefined}>
        <FilterSelect label="Role" all="All roles" value={role} onChange={setRole} options={[...new Set(staff.map((s) => s.role))].sort()} />
        <FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={["Active", "Inactive"]} />
      </Toolbar>
      <RecordTable key={query + role + status} label="Staff" rows={rows} rowId={(s) => s.id} columns={columns} initialSort={{ id: "name" }} pageSize={15} onOpen={edit ? onEdit : undefined} />
      {confirmDialog}
    </div>
  );
}

function AttendanceToday({ staff }: { staff: Staff[] }) {
  const edit = useCan()("staff.edit");
  const branch = useLookup("branches");
  return (
    <ul className="rows">
      {staff.map((s) => (
        <li key={s.id}>
          <span className="min-w-0 flex-1"><Person name={s.name} detail={`${s.role}, ${branch(s.branchId)?.city}`} /></span>
          <span className="hidden sm:block"><StatusBadge status={s.attendance} /></span>
          <Select disabled={!edit} className="w-32" size="sm" aria-label={`Attendance for ${s.name}`} value={s.attendance} onChange={(e) => { void api.staff.update(s.id, { attendance: e.target.value as Attendance }); toast(`${s.name}: ${e.target.value.toLowerCase()}`); }}>{ATTENDANCE.map((a) => <option key={a}>{a}</option>)}</Select>
        </li>
      ))}
    </ul>
  );
}

function Roster({ staff }: { staff: Staff[] }) {
  const edit = useCan()("staff.edit");
  const days = weekOf(today());
  const next = (s: Shift) => SHIFTS[(SHIFTS.indexOf(s) + 1) % SHIFTS.length];
  return (
    <div className="grid gap-3">
      <p className="quiet m-0">Morning 7 AM to 3 PM, Evening 3 PM to 11 PM, Night 11 PM to 7 AM.{edit && " Press a shift to change it."}</p>
      <Table label="Shifts this week" className="roster">
        <thead><tr><th scope="col">Name</th>{days.map((d) => <th key={d} scope="col" className={d === today() ? "text-accent" : ""}>{fmtWeekday(d)}</th>)}</tr></thead>
        <tbody>
          {staff.map((s) => (
            <tr key={s.id}>
              <td><span className="grid whitespace-nowrap">{s.name}<small className="quiet">{s.role}</small></span></td>
              {days.map((d, i) => <td key={d}><button type="button" disabled={!edit} className="shift" data-shift={s.roster[i]} aria-label={`${s.name}, ${fmtWeekday(d)}: ${s.roster[i]}. Change to ${next(s.roster[i])}`} onClick={() => void api.staff.update(s.id, { roster: s.roster.map((x, n) => (n === i ? next(x) : x)) })}>{s.roster[i]}</button></td>)}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

function StaffForm({ staff: s, onClose }: { staff?: Staff; onClose: () => void }) {
  const [branches, departments] = [useList("branches"), useList("departments")];
  const main = (s?.roster.find((x) => x !== "Off") ?? "Morning") as "Morning" | "Evening" | "Night";
  return (
    <FormDialog
      open onClose={onClose} title={s ? `Edit ${s.name}` : "Add staff"} schema={staffSchema} submitLabel={s ? "Save changes" : "Add staff"}
      defaults={{ name: s?.name ?? "", role: s?.role ?? "", departmentId: s?.departmentId ?? "", branchId: s?.branchId ?? "", phone: s?.phone ?? "", email: s?.email ?? "", joinedOn: s?.joinedOn ?? today(), status: s?.status ?? "Active", shift: main }}
      onSubmit={async ({ shift, departmentId, ...v }) => {
        const roster: Shift[] = s && shift === main ? s.roster : [shift, shift, shift, shift, shift, shift, "Off"];
        const values = { ...v, departmentId: departmentId || undefined, roster };
        if (s) await api.staff.update(s.id, values);
        else await api.staff.create({ ...values, attendance: "Present" });
        toast.success(s ? "Changes saved" : `Added ${v.name}`);
      }}
    >
      <FormGrid>
        <TextField name="name" label="Full name" />
        <SelectField name="role" label="Role" placeholder="Choose" options={ROLES} />
        <PhoneField name="phone" label="Phone" />
        <TextField name="email" label="Email" type="email" />
        <SelectField name="branchId" label="Branch" placeholder="Choose" options={toOptions(branches)} />
        <SelectField name="departmentId" label="Department (optional)" placeholder="All departments" options={toOptions(departments)} />
        <SelectField name="shift" label="Usual shift" options={["Morning", "Evening", "Night"]} />
        <DateField name="joinedOn" label="Joined on" max={today()} />
        <SelectField name="status" label="Status" options={["Active", "Inactive"]} />
      </FormGrid>
    </FormDialog>
  );
}
