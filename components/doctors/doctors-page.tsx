"use client";

import { useMemo, useState } from "react";
import { Avatar, Button, EmptyState, SegmentedControl, toast, useConfirm } from "neev";
import { useCan, useGo } from "@/hooks/use-session";
import { GoTo } from "@/components/ui/go-to";
import { toOptions } from "@/components/ui/form";
import { Page, Person } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect, matches, RowMenu, Toolbar } from "@/components/ui/toolbar";
import { useBranchList, useBusy, useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { dayState, nextFree } from "@/lib/scheduling";
import { DAYS_SHORT, today } from "@/lib/utils/dates";
import { fmtTime, fmtWeekday, inr, plural } from "@/lib/utils/format";
import type { Doctor } from "@/types";
import { DoctorForm } from "./doctor-form";

/** "Available", "On leave", "Day off" or "Unavailable", for today. */
export function todayStatus(d: Doctor) {
  const day = dayState(d, today());
  return day.open ? "Available" : (day.label as "On leave" | "Day off" | "Unavailable");
}
export const workdays = (d: Doctor) => (d.workingDays.length === 7 ? "Every day" : [1, 2, 3, 4, 5, 6, 0].filter((x) => d.workingDays.includes(x)).map((x) => DAYS_SHORT[x]).join(", "));

export function DoctorsPage() {
  const go = useGo();
  const can = useCan();
  const doctors = useBranchList("doctors");
  const [departments, appointments] = [useList("departments"), useBusy()];
  const [department, branch] = [useLookup("departments"), useLookup("branches")];
  const [query, setQuery] = useState("");
  const [dep, setDep] = useState("");
  const [status, setStatus] = useState("");
  const [view, setView] = useState("cards");
  const [editing, setEditing] = useState<Doctor | "new" | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const rows = doctors.filter((d) => matches(query, d.name, d.specialization, d.phone) && (!dep || d.departmentId === dep) && (!status || todayStatus(d) === status));
  const openProfile = (d: Doctor) => go("doctor-profile", { id: d.id });

  const remove = async (d: Doctor) => {
    const upcoming = appointments.filter((a) => a.doctorId === d.id && a.date >= today() && a.status !== "Cancelled").length;
    if (upcoming) return void toast.warning(`${d.name} still has ${plural(upcoming, "upcoming visit")}`, { description: "Move or cancel them first." });
    if (await confirm({ title: `Remove ${d.name}?`, description: "Past appointments stay in patient records, without the doctor’s details.", confirmLabel: "Remove doctor", tone: "danger" })) {
      await api.doctors.remove(d.id);
      toast(`Removed ${d.name}`);
    }
  };
  const actions = (d: Doctor) => (
    <RowMenu label={`Actions for ${d.name}`} actions={[{ label: "View profile", icon: "eye", onSelect: () => openProfile(d) }, { label: "Edit", allow: can("doctors.edit"), icon: "edit", onSelect: () => setEditing(d) }, "-", { label: "Remove", allow: can("doctors.edit"), icon: "trash", danger: true, onSelect: () => remove(d) }]} />
  );
  const columns = useMemo<Col<Doctor>[]>(() => [
    { id: "name", header: "Doctor", sort: (d) => d.name, cell: (d) => <Person name={d.name} detail={d.specialization} /> },
    { id: "dep", header: "Department", hide: "sm", sort: (d) => department(d.departmentId)?.name ?? "", cell: (d) => department(d.departmentId)?.name },
    { id: "branch", header: "Branch", hide: "lg", sort: (d) => branch(d.branchId)?.name ?? "", cell: (d) => branch(d.branchId)?.city },
    { id: "exp", header: "Experience", hide: "lg", align: "end", sort: (d) => d.experience, cell: (d) => plural(d.experience, "year") },
    { id: "fee", header: "Fee", hide: "sm", align: "end", sort: (d) => d.fee, cell: (d) => <span className="num">{inr(d.fee)}</span> },
    { id: "status", header: "Today", sort: (d) => todayStatus(d), cell: (d) => <StatusBadge status={todayStatus(d)} /> },
  ], [department, branch]);

  return (
    <Page title="Doctors" description={`${plural(doctors.length, "doctor")}, ${doctors.filter((d) => todayStatus(d) === "Available").length} in today.`} actions={can("doctors.create") && <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>Add doctor</Button>}>
      <div className="grid gap-4">
        <Toolbar search={query} onSearch={setQuery} placeholder="Search name or specialization">
          <FilterSelect label="Department" all="All departments" value={dep} onChange={setDep} options={toOptions(departments)} />
          <FilterSelect label="Availability today" all="Any availability" value={status} onChange={setStatus} options={["Available", "On leave", "Day off", "Unavailable"]} />
          <SegmentedControl label="Show as" iconOnly value={view} onValueChange={setView} options={[{ value: "cards", label: "Cards", icon: "grid" }, { value: "list", label: "List", icon: "list" }]} />
        </Toolbar>
        {!rows.length ? <div className="panel"><EmptyState icon="search" title="No doctor matches" description="Change the search or the filters." /></div>
          : view === "list" ? <RecordTable label="Doctors" rows={rows} rowId={(d) => d.id} onOpen={openProfile} initialSort={{ id: "name" }} pageSize={15} columns={[...columns, { id: "actions", header: "Actions", quiet: true, align: "end", cell: actions }]} />
          : <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3">{rows.map((d) => <li key={d.id}><DoctorCard doctor={d} menu={actions(d)} /></li>)}</ul>}
      </div>
      {editing && <DoctorForm doctor={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {confirmDialog}
    </Page>
  );
}

export function DoctorCard({ doctor: d, menu }: { doctor: Doctor; menu?: React.ReactNode }) {
  const appointments = useBusy();
  const department = useLookup("departments")(d.departmentId);
  const branch = useLookup("branches")(d.branchId);
  const next = useMemo(() => nextFree(d, today(), appointments), [d, appointments]);
  return (
    <article className="panel grid h-full content-between gap-4">
      <div className="flex items-start gap-3">
        <Avatar name={d.name.replace("Dr. ", "")} size="lg" decorative />
        <div className="min-w-0 flex-1">
          <h2 className="m-0 truncate text-base font-medium"><GoTo plain className="text-ink no-underline hover:text-accent" screen="doctor-profile" params={{ id: d.id }}>{d.name}</GoTo></h2>
          <p className="quiet m-0 truncate">{d.specialization}</p>
          <p className="quiet m-0 truncate">{department?.name}, {branch?.city}</p>
        </div>
        {menu}
      </div>
      <div className="flex items-end justify-between gap-3 border-t border-line pt-3">
        <div className="grid">
          <StatusBadge status={todayStatus(d)} />
          <span className="quiet">{next ? `Next free: ${next.date === today() ? "today" : fmtWeekday(next.date)}, ${fmtTime(next.time)}` : "No free slot in 14 days"}</span>
        </div>
        <span className="num font-medium">{inr(d.fee)}</span>
      </div>
    </article>
  );
}
