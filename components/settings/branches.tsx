"use client";

import { useState } from "react";
import { Button, toast, useConfirm } from "neev";
import { useCan } from "@/hooks/use-session";
import { FormDialog, FormGrid, NumberInput, PhoneField, SelectField, TextField, TimeField } from "@/components/ui/form";
import { Facts, Panel } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { RowMenu } from "@/components/ui/toolbar";
import { useBranchId, useList } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { addBranch } from "@/lib/services/people";
import { fmtTime, num, plural } from "@/lib/utils/format";
import { branchSchema } from "@/lib/validations";
import { useSessionStore } from "@/store/session";
import type { Branch } from "@/types";

export function BranchSettings() {
  const [branches, doctors, staff, patients] = [useList("branches"), useList("doctors"), useList("staff"), useList("patients")];
  const branchId = useBranchId();
  const setBranch = useSessionStore((s) => s.setBranch);
  const can = useCan();
  const [editing, setEditing] = useState<Branch | "new" | null>(null);
  const [confirm, confirmDialog] = useConfirm();
  const b = editing === "new" ? undefined : editing;
  const remove = async (x: Branch) => {
    const people = [...doctors, ...staff, ...patients].filter((p) => p.branchId === x.id).length;
    if (people) return void toast.warning(`${x.name} has ${plural(people, "person", "people")} on its records`, { description: "Move them to another branch first, or mark this one as closed." });
    if (await confirm({ title: `Delete ${x.name}?`, confirmLabel: "Delete branch", tone: "danger" })) {
      if (branchId === x.id) setBranch("all");
      await api.branches.remove(x.id);
      toast(`Deleted ${x.name}`);
    }
  };
  return (
    <div className="grid gap-4">
      <div className="flex justify-end"><Button icon="plus" onClick={() => setEditing("new")}>Add branch</Button></div>
      {branches.map((x) => (
        <Panel key={x.id}>
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1"><h2 className="m-0 text-lg font-medium">{x.name}</h2><p className="m-0 text-ink-2">{x.address}</p></div>
              <StatusBadge status={x.status} />
              <RowMenu label={`Actions for ${x.name}`} actions={[{ label: "Edit", allow: can("branches.manage"), icon: "edit", onSelect: () => setEditing(x) }, "-", { label: "Delete", allow: can("branches.manage"), icon: "trash", danger: true, onSelect: () => remove(x) }]} />
            </div>
            <Facts items={[["Manager", x.manager], ["Hours", `${fmtTime(x.opensAt)} to ${fmtTime(x.closesAt)}`], ["Phone", x.phone], ["Beds", num(x.beds)], ["Doctors", doctors.filter((d) => d.branchId === x.id).length || "None"], ["Patients", num(patients.filter((p) => p.branchId === x.id).length)]]} />
          </div>
        </Panel>
      ))}
      <FormDialog
        open={!!editing} onClose={() => setEditing(null)} title={b ? `Edit ${b.name}` : "Add a branch"} schema={branchSchema} submitLabel={b ? "Save changes" : "Add branch"}
        defaults={{ name: b?.name ?? "", code: b?.code ?? "", city: b?.city ?? "", address: b?.address ?? "", phone: b?.phone ?? "", email: b?.email ?? "", beds: b?.beds as number, manager: b?.manager ?? "", opensAt: b?.opensAt ?? "09:00", closesAt: b?.closesAt ?? "20:00", status: b?.status ?? "Open" }}
        onSubmit={async (v) => { const values = { ...v, code: v.code.toUpperCase() }; if (b) await api.branches.update(b.id, values); else await addBranch(values); toast.success(b ? "Changes saved" : `Added ${v.name}`); }}
      >
        <FormGrid><TextField name="name" label="Branch name" /><TextField name="code" label="Short code" placeholder="BNR" /><TextField name="address" label="Address" wide /><TextField name="city" label="City" /><NumberInput name="beds" label="Beds" /><PhoneField name="phone" label="Phone" /><TextField name="email" label="Email" type="email" /><TextField name="manager" label="Manager" /><SelectField name="status" label="Status" options={["Open", "Closed"]} /><TimeField name="opensAt" label="Opens" /><TimeField name="closesAt" label="Closes" /></FormGrid>
      </FormDialog>
      {confirmDialog}
    </div>
  );
}
