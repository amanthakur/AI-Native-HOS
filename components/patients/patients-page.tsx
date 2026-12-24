"use client";

import { useMemo, useState } from "react";
import { Button, toast, useConfirm } from "neev";
import { useCan, useGo, useSession } from "@/hooks/use-session";
import type { RecordScope } from "@/lib/permissions/roles";
import { Page, Person } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { FilterSelect, matches, RowMenu, Toolbar } from "@/components/ui/toolbar";
import { useBranchList, useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { downloadCsv } from "@/lib/utils/csv";
import { today } from "@/lib/utils/dates";
import { fmtDate, plural } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { Patient } from "@/types";
import { PatientForm } from "./patient-form";

const TITLES: Partial<Record<RecordScope, string>> = { "own-patients": "My Patients", "assigned-patients": "Assigned Patients" };
const AGES: Record<string, (n: number) => boolean> = { "Under 16": (n) => n < 16, "16 to 40": (n) => n >= 16 && n <= 40, "41 to 60": (n) => n > 40 && n <= 60, "Over 60": (n) => n > 60 };

export function PatientsPage() {
  const go = useGo();
  const can = useCan();
  const session = useSession();
  const open = useUi((s) => s.open);
  const patients = useBranchList("patients");
  const appointments = useList("appointments");
  const branch = useLookup("branches");
  const [query, setQuery] = useState("");
  const [f, setF] = useState({ gender: "", age: "", via: "" });
  const [editing, setEditing] = useState<Patient | null>(null);
  const [confirm, confirmDialog] = useConfirm();
  const filtering = Object.values(f).some(Boolean);

  const lastVisit = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of appointments) if (a.status === "Completed" && a.date > (map.get(a.patientId) ?? "")) map.set(a.patientId, a.date);
    return map;
  }, [appointments]);
  const rows = patients.filter((p) => matches(query, p.name, p.phone, p.id, p.city) && (!f.gender || p.gender === f.gender) && (!f.age || AGES[f.age](p.age)) && (!f.via || p.registeredVia === f.via));

  const columns = useMemo<Col<Patient>[]>(() => [
    { id: "name", header: "Patient", sort: (p) => p.name, cell: (p) => <Person name={p.name} detail={p.id} /> },
    { id: "phone", header: "Phone", hide: "sm", cell: (p) => <span className="num">{p.phone}</span> },
    { id: "age", header: "Age", sort: (p) => p.age, cell: (p) => `${p.age}, ${p.gender}` },
    ...(can("patients.view_medical_history") ? [{ id: "blood", header: "Blood group", hide: "lg", sort: (p) => p.bloodGroup, cell: (p) => p.bloodGroup } satisfies Col<Patient>] : []),
    { id: "branch", header: "Home branch", hide: "lg", sort: (p) => branch(p.branchId)?.name ?? "", cell: (p) => branch(p.branchId)?.name },
    { id: "last", header: "Last visit", hide: "sm", sort: (p) => lastVisit.get(p.id) ?? "", cell: (p) => (lastVisit.has(p.id) ? fmtDate(lastVisit.get(p.id)!) : <span className="quiet">None recorded</span>) },
    { id: "registered", header: "Registered", hide: "lg", sort: (p) => p.registeredOn, cell: (p) => fmtDate(p.registeredOn) },
    { id: "actions", header: "Actions", quiet: true, align: "end", cell: (p) => (
      <RowMenu label={`Actions for ${p.name}`} actions={[
        { label: "Open profile", icon: "eye", onSelect: () => go("patient-profile", { id: p.id }) }, { label: "Edit", allow: can("patients.edit"), icon: "edit", onSelect: () => setEditing(p) },
        { label: "Book a visit", allow: can("appointments.create"), icon: "calendar", onSelect: () => open({ kind: "new-appointment", defaults: { patientId: p.id } }) }, "-",
        { label: "Delete", allow: can("patients.delete"), icon: "trash", danger: true, onSelect: async () => { if (await confirm({ title: `Delete ${p.name}?`, description: "This removes the demo patient record. Their bookings and invoices stay.", confirmLabel: "Delete patient", tone: "danger" })) { await api.patients.remove(p.id); toast(`Deleted ${p.name}`); } } },
      ]} />
    ) },
  ], [branch, lastVisit, go, open, confirm, can]);

  return (
    <Page
      title={TITLES[session?.scope ?? "all"] ?? "Patients"} description={`${plural(patients.length, "demo record")}. None of these people are real.`}
      actions={<>
        {can("reports.export") && <Button icon="download" disabled={!rows.length} onClick={() => { downloadCsv(`patients-${today()}.csv`, rows.map((p) => ({ ID: p.id, Name: p.name, Phone: p.phone, Age: p.age, Gender: p.gender, City: p.city, Branch: branch(p.branchId)?.name, Registered: p.registeredOn }))); toast.success(`Exported ${plural(rows.length, "patient")}`); }}>Export</Button>}
        {can("patients.create") && <Button variant="primary" icon="plus" onClick={() => open({ kind: "register-patient" })}>Register patient</Button>}
      </>}
    >
      <div className="grid gap-4">
        <Toolbar search={query} onSearch={setQuery} placeholder="Search name, phone or patient ID" onClear={filtering ? () => setF({ gender: "", age: "", via: "" }) : undefined}>
          <FilterSelect label="Gender" all="Any gender" value={f.gender} onChange={(gender) => setF({ ...f, gender })} options={["Female", "Male", "Other"]} />
          <FilterSelect label="Age" all="Any age" value={f.age} onChange={(age) => setF({ ...f, age })} options={Object.keys(AGES)} />
          <FilterSelect label="Registered through" all="Any source" value={f.via} onChange={(via) => setF({ ...f, via })} options={["Reception", "WhatsApp", "Website"]} />
        </Toolbar>
        <RecordTable key={`${query}${JSON.stringify(f)}`} label="Patients" rows={rows} rowId={(p) => p.id} columns={columns} initialSort={{ id: "registered", desc: true }} onOpen={(p) => go("patient-profile", { id: p.id })} />
      </div>
      {editing && <PatientForm patient={editing} onClose={() => setEditing(null)} />}
      {confirmDialog}
    </Page>
  );
}
