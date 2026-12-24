"use client";

import { useState } from "react";
import { Button, toast, useConfirm } from "neev";
import { useCan } from "@/hooks/use-session";
import { FormDialog, FormGrid, NumberInput, SelectField, TextField, toOptions } from "@/components/ui/form";
import { Page } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect, matches, RowMenu, Toolbar } from "@/components/ui/toolbar";
import { useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { inr } from "@/lib/utils/format";
import { serviceSchema } from "@/lib/validations";
import type { Service } from "@/types";

const KINDS = ["Consultation", "Diagnostic", "Procedure", "Therapy"];

export function ServicesPage() {
  const edit = useCan()("doctors.edit");
  const services = useList("services");
  const departments = useList("departments");
  const department = useLookup("departments");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [dep, setDep] = useState("");
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const [confirm, confirmDialog] = useConfirm();
  const rows = services.filter((s) => matches(query, s.name) && (!kind || s.category === kind) && (!dep || s.departmentId === dep));
  const s = editing === "new" ? undefined : editing;
  const columns: Col<Service>[] = [
    { id: "name", header: "Service", sort: (x) => x.name, cell: (x) => <strong className="font-medium">{x.name}</strong> },
    { id: "kind", header: "Kind", hide: "sm", sort: (x) => x.category, cell: (x) => x.category },
    { id: "dep", header: "Department", hide: "sm", sort: (x) => department(x.departmentId)?.name ?? "", cell: (x) => department(x.departmentId)?.name },
    { id: "minutes", header: "Length", hide: "lg", align: "end", sort: (x) => x.minutes, cell: (x) => `${x.minutes} min` },
    { id: "price", header: "Price", align: "end", sort: (x) => x.price, cell: (x) => <span className="num font-medium">{inr(x.price)}</span> },
    { id: "status", header: "Status", hide: "sm", sort: (x) => x.status, cell: (x) => <StatusBadge status={x.status} /> },
    { id: "actions", header: "Actions", quiet: true, align: "end", cell: (x) => <RowMenu label={`Actions for ${x.name}`} actions={[{ label: "Edit", allow: edit, icon: "edit", onSelect: () => setEditing(x) }, "-", { label: "Delete", allow: edit, icon: "trash", danger: true, onSelect: async () => { if (await confirm({ title: `Delete ${x.name}?`, description: "Invoices that already use it do not change.", confirmLabel: "Delete service", tone: "danger" })) { await api.services.remove(x.id); toast(`Deleted ${x.name}`); } } }]} /> },
  ];
  return (
    <Page title="Services & Procedures" description="The price list. New invoices and the Billing Assistant use these prices." actions={edit && <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>Add service</Button>}>
      <div className="grid gap-4">
        <Toolbar search={query} onSearch={setQuery} placeholder="Search services" onClear={kind || dep ? () => { setKind(""); setDep(""); } : undefined}>
          <FilterSelect label="Kind" all="All kinds" value={kind} onChange={setKind} options={KINDS} />
          <FilterSelect label="Department" all="All departments" value={dep} onChange={setDep} options={toOptions(departments)} />
        </Toolbar>
        <RecordTable key={query + kind + dep} label="Services" rows={rows} rowId={(x) => x.id} columns={columns} initialSort={{ id: "name" }} pageSize={15} onOpen={edit ? setEditing : undefined} />
      </div>
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={s ? `Edit ${s.name}` : "Add a service"} schema={serviceSchema} submitLabel={s ? "Save changes" : "Add service"} defaults={{ name: s?.name ?? "", category: s?.category ?? "Consultation", departmentId: s?.departmentId ?? "", minutes: s?.minutes ?? 30, price: s?.price as number, status: s?.status ?? "Active" }} onSubmit={async (v) => { if (s) await api.services.update(s.id, v); else await api.services.create(v); toast.success(s ? "Changes saved" : `Added ${v.name}`); }}>
        <FormGrid><TextField name="name" label="Name" wide /><SelectField name="category" label="Kind" options={KINDS} /><SelectField name="departmentId" label="Department" placeholder="Choose" options={toOptions(departments)} /><NumberInput name="minutes" label="Length, in minutes" /><NumberInput name="price" label="Price, in ₹" /><SelectField name="status" label="Status" options={["Active", "Inactive"]} /></FormGrid>
      </FormDialog>
      {confirmDialog}
    </Page>
  );
}
