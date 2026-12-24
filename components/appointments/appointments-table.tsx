"use client";

import { useMemo } from "react";
import { EmptyState, Icon, Button } from "neev";
import { useCan } from "@/hooks/use-session";
import { Person } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { RowMenu } from "@/components/ui/toolbar";
import { useLookup } from "@/hooks/use-data";
import { today } from "@/lib/utils/dates";
import { fmtTime, fmtWeekday } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { Appointment } from "@/types";

/** Bookings in a table. The dashboard, the appointments page and patient profiles share it. */
export function AppointmentsTable({ rows, pageSize, hidePatient, newestFirst, order, emptyTitle = "No appointments match" }: { rows: Appointment[]; pageSize?: number; hidePatient?: boolean; newestFirst?: boolean; /** "booked" keeps the order given. */ order?: "soonest" | "booked"; emptyTitle?: string }) {
  const open = useUi((s) => s.open);
  const can = useCan();
  const doctor = useLookup("doctors");
  const department = useLookup("departments");

  const columns = useMemo<Col<Appointment>[]>(() => {
    const list: Col<Appointment>[] = [
      { id: "patient", header: "Patient", sort: (a) => a.patientName, cell: (a) => <Person name={a.patientName} detail={a.phone} /> },
      { id: "id", header: "Reference", hide: hidePatient ? undefined : "lg", sort: (a) => a.id, cell: (a) => <span className="num">{a.id}</span> },
      { id: "when", header: "Date and time", sort: (a) => `${a.date} ${a.time}`, cell: (a) => <span className="num">{a.date === today() ? "Today" : fmtWeekday(a.date)}, {fmtTime(a.time)}</span> },
      { id: "doctor", header: "Doctor", hide: "sm", sort: (a) => doctor(a.doctorId)?.name ?? "", cell: (a) => <span className="grid"><span>{doctor(a.doctorId)?.name}</span><small className="quiet">{department(a.departmentId)?.name}</small></span> },
      { id: "type", header: "Type", hide: "lg", sort: (a) => a.type, cell: (a) => a.type },
      { id: "source", header: "Source", hide: "lg", sort: (a) => a.source, cell: (a) => <span className="inline-flex items-center gap-1.5 align-middle">{a.source === "AI Agent" && <Icon name="spark" className="text-accent" />}{a.source}</span> },
      { id: "status", header: "Status", sort: (a) => a.status, cell: (a) => <StatusBadge status={a.status} /> },
      {
        id: "actions", header: "Actions", quiet: true, align: "end",
        cell: (a) => {
          const done = a.status !== "Pending" && a.status !== "Confirmed";
          return (
            <RowMenu label={`Actions for ${a.id}`} actions={[
              { label: "View details", icon: "eye", onSelect: () => open({ kind: "view-appointment", id: a.id }) },
              { label: "Edit", allow: can("appointments.edit"), icon: "edit", onSelect: () => open({ kind: "edit-appointment", id: a.id }) },
              { label: "Reschedule", allow: can("appointments.reschedule"), icon: "calendar", disabled: done, onSelect: () => open({ kind: "reschedule-appointment", id: a.id }) },
              "-",
              { label: "Cancel appointment", allow: can("appointments.cancel"), icon: "x-circle", danger: true, disabled: done, onSelect: () => open({ kind: "cancel-appointment", id: a.id }) },
            ]} />
          );
        },
      },
    ];
    return hidePatient ? list.slice(1) : list;
  }, [doctor, department, open, hidePatient, can]);

  return (
    <RecordTable
      label="Appointments" rows={rows} rowId={(a) => a.id} columns={columns} pageSize={pageSize} initialSort={order === "booked" ? undefined : { id: "when", desc: newestFirst }}
      onOpen={(a) => open({ kind: "view-appointment", id: a.id })}
      empty={<EmptyState icon="calendar" title={emptyTitle} description="Change the filters to see more." action={can("appointments.create") && <Button onClick={() => open({ kind: "new-appointment" })}>Book an appointment</Button>} />}
    />
  );
}
