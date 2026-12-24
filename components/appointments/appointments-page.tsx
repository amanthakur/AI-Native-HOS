"use client";

import { useState } from "react";
import { Button, DatePicker, Tabs, TabsList, TabsTrigger, toast } from "neev";
import { useCan, useSession } from "@/hooks/use-session";
import { Page } from "@/components/ui/layout";
import { FilterSelect, matches, Toolbar } from "@/components/ui/toolbar";
import { toOptions } from "@/components/ui/form";
import { useBranchList, useList, useLookup } from "@/hooks/use-data";
import { downloadCsv } from "@/lib/utils/csv";
import { today } from "@/lib/utils/dates";
import { plural } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import { AppointmentsTable } from "./appointments-table";

const VIEWS = { upcoming: "Upcoming", today: "Today", past: "Past", all: "All" };

export function AppointmentsPage() {
  const open = useUi((s) => s.open);
  const can = useCan();
  const mine = useSession()?.scope === "own-patients";
  const [appointments, doctors] = [useBranchList("appointments"), useBranchList("doctors")];
  const departments = useList("departments");
  const [doctor, department, branch] = [useLookup("doctors"), useLookup("departments"), useLookup("branches")];
  const [view, setView] = useState<string>("upcoming");
  const [query, setQuery] = useState("");
  const [f, setF] = useState({ date: "", department: "", doctor: "", status: "", source: "" });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const filtering = Object.values(f).some(Boolean);

  const matching = appointments.filter(
    (a) =>
      matches(query, a.patientName, doctor(a.doctorId)?.name, a.id, a.phone) &&
      (!f.date || a.date === f.date) && (!f.department || a.departmentId === f.department) && (!f.doctor || a.doctorId === f.doctor) && (!f.status || a.status === f.status) && (!f.source || a.source === f.source),
  );
  const inView = (v: string) => matching.filter((a) => v === "all" || !!f.date || (v === "today" ? a.date === today() : v === "past" ? a.date < today() : a.date >= today()));
  const rows = inView(view);

  const exportList = () => {
    downloadCsv(`appointments-${today()}.csv`, rows.map((a) => ({
      Reference: a.id, Patient: a.patientName, Phone: a.phone, Age: a.age, Gender: a.gender, Doctor: doctor(a.doctorId)?.name, Department: department(a.departmentId)?.name, Branch: branch(a.branchId)?.name,
      Date: a.date, Time: a.time, Type: a.type, Reason: a.reason, Source: a.source, Status: a.status,
    })));
    toast.success(`Exported ${plural(rows.length, "appointment")}`, { description: "Demo data, as a CSV file." });
  };

  return (
    <Page
      title={mine ? "My Appointments" : "Appointments"}
      description="Bookings from the front desk, the website and the AI Receptionist."
      actions={<>{can("reports.export") && <Button icon="download" disabled={!rows.length} onClick={exportList}>Export</Button>}{can("appointments.create") && <Button variant="primary" icon="plus" onClick={() => open({ kind: "new-appointment" })}>Book appointment</Button>}</>}
    >
      <div className="grid gap-4">
        <Tabs value={view} defaultValue="upcoming" onValueChange={setView}>
          <TabsList aria-label="Which appointments">
            {Object.entries(VIEWS).map(([v, label]) => <TabsTrigger key={v} value={v}>{label} <span className="num text-ink-3">{inView(v).length}</span></TabsTrigger>)}
          </TabsList>
        </Tabs>
        <Toolbar search={query} onSearch={setQuery} placeholder="Search patient, doctor, reference or phone" onClear={filtering ? () => setF({ date: "", department: "", doctor: "", status: "", source: "" }) : undefined}>
          <div className="w-40"><DatePicker locale="en-IN" placeholder="Any date" value={f.date || null} onChange={(d) => set({ date: d ?? "" })} /></div>
          {!mine && <><FilterSelect label="Department" all="All departments" value={f.department} onChange={(department) => set({ department, doctor: "" })} options={toOptions(departments)} />
          <FilterSelect label="Doctor" all="All doctors" value={f.doctor} onChange={(doctor) => set({ doctor })} options={toOptions(doctors.filter((d) => !f.department || d.departmentId === f.department))} /></>}
          <FilterSelect label="Status" all="Any status" value={f.status} onChange={(status) => set({ status })} options={["Pending", "Confirmed", "Checked in", "Completed", "Cancelled", "No-show"]} />
          <FilterSelect label="Booking source" all="Any source" value={f.source} onChange={(source) => set({ source })} options={["Reception", "WhatsApp", "Website", "AI Agent"]} />
        </Toolbar>
        <AppointmentsTable key={`${view}-${query}-${JSON.stringify(f)}`} rows={rows} newestFirst={view === "past"} />
      </div>
    </Page>
  );
}
