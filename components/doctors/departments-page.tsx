"use client";

import { useMemo, useState } from "react";
import { AvatarGroup, Button, Switch, toast, useConfirm } from "neev";
import { useCan } from "@/hooks/use-session";
import { AreaField, FormDialog, FormGrid, NumberInput, SelectField, TextField } from "@/components/ui/form";
import { Page } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { RowMenu } from "@/components/ui/toolbar";
import { useBranchList, useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { inr, plural } from "@/lib/utils/format";
import { departmentSchema } from "@/lib/validations";
import type { Department } from "@/types";

export function DepartmentsPage() {
  const edit = useCan()("doctors.edit");
  const [editing, setEditing] = useState<Department | "new" | null>(null);
  return (
    <Page title="Departments" description="Default fees and the doctors in each department." actions={edit && <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>Add department</Button>}>
      <DepartmentsTable editing={editing} setEditing={setEditing} />
    </Page>
  );
}

/** Used here and in Hospital settings. */
export function DepartmentsTable({ editing, setEditing }: { editing: Department | "new" | null; setEditing: (d: Department | "new" | null) => void }) {
  const edit = useCan()("doctors.edit");
  const departments = useList("departments");
  const doctors = useBranchList("doctors");
  const allDoctors = useList("doctors");
  const doctor = useLookup("doctors");
  const [confirm, confirmDialog] = useConfirm();

  const columns = useMemo<Col<Department>[]>(() => [
    { id: "name", header: "Department", sort: (d) => d.name, cell: (d) => <span className="grid"><strong className="font-medium">{d.name}</strong><small className="quiet">{d.description}</small></span> },
    { id: "head", header: "Head", hide: "lg", sort: (d) => doctor(d.headId)?.name ?? "", cell: (d) => doctor(d.headId)?.name ?? <span className="quiet">Not set</span> },
    { id: "doctors", header: "Doctors", hide: "sm", sort: (d) => doctors.filter((x) => x.departmentId === d.id).length, cell: (d) => {
      const list = doctors.filter((x) => x.departmentId === d.id);
      return list.length ? <span className="inline-flex items-center gap-2 align-middle"><AvatarGroup size="sm" max={3} label={`Doctors in ${d.name}`} people={list.map((x) => ({ name: x.name.replace("Dr. ", "") }))} /><span className="quiet">{list.length}</span></span> : <span className="quiet">None here</span>;
    } },
    { id: "fee", header: "Default fee", align: "end", sort: (d) => d.defaultFee, cell: (d) => <span className="num">{inr(d.defaultFee)}</span> },
    { id: "status", header: "Taking bookings", sort: (d) => d.status, cell: (d) => <Switch disabled={!edit} size="sm" aria-label={`${d.name} takes bookings`} checked={d.status === "Active"} onCheckedChange={(on) => { void api.departments.update(d.id, { status: on ? "Active" : "Inactive" }); toast(on ? `${d.name} is open for booking` : `${d.name} is closed for booking`); }} /> },
    { id: "actions", header: "Actions", quiet: true, align: "end", cell: (d) => (
      <RowMenu label={`Actions for ${d.name}`} actions={[{ label: "Edit", allow: edit, icon: "edit", onSelect: () => setEditing(d) }, "-", { label: "Delete", allow: edit, icon: "trash", danger: true, onSelect: async () => {
        const n = allDoctors.filter((x) => x.departmentId === d.id).length;
        if (n) return void toast.warning(`${d.name} has ${plural(n, "doctor")}`, { description: "Move them to another department first." });
        if (await confirm({ title: `Delete ${d.name}?`, confirmLabel: "Delete department", tone: "danger" })) { await api.departments.remove(d.id); toast(`Deleted ${d.name}`); }
      } }]} />
    ) },
  ], [doctor, doctors, allDoctors, confirm, setEditing, edit]);

  const d = editing === "new" ? undefined : editing;
  return (
    <>
      <RecordTable label="Departments" rows={departments} rowId={(x) => x.id} columns={columns} onOpen={edit ? setEditing : undefined} initialSort={{ id: "name" }} pageSize={12} />
      <FormDialog
        open={!!editing} onClose={() => setEditing(null)} title={d ? `Edit ${d.name}` : "Add a department"} schema={departmentSchema} submitLabel={d ? "Save changes" : "Add department"}
        defaults={{ name: d?.name ?? "", description: d?.description ?? "", defaultFee: d?.defaultFee as number, headId: d?.headId ?? "", status: d?.status ?? "Active" }}
        onSubmit={async (v) => {
          const values = { ...v, headId: v.headId || undefined };
          if (d) await api.departments.update(d.id, values);
          else await api.departments.create({ ...values, keywords: [v.name.toLowerCase()] });
          toast.success(d ? "Changes saved" : `Added ${v.name}`, { description: d ? v.name : "The AI Receptionist can now book for it once it has a doctor." });
        }}
      >
        <FormGrid>
          <TextField name="name" label="Name" />
          <NumberInput name="defaultFee" label="Default consultation fee, in ₹" />
          <SelectField name="headId" label="Head of department (optional)" placeholder="Not set" options={allDoctors.filter((x) => !d || x.departmentId === d.id).map((x) => ({ value: x.id, label: x.name }))} />
          <SelectField name="status" label="Status" options={["Active", "Inactive"]} />
          <AreaField name="description" label="Short description" wide />
        </FormGrid>
      </FormDialog>
      {confirmDialog}
    </>
  );
}
