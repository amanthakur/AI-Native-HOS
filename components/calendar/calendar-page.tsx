"use client";

import { useState } from "react";
import { Button, EmptyState, EventCalendar, SegmentedControl, toast } from "neev";
import { useCan, useSession } from "@/hooks/use-session";
import { moveVisit } from "@/components/appointments/appointment-dialogs";
import { toOptions } from "@/components/ui/form";
import { Keys, Page } from "@/components/ui/layout";
import { FilterSelect } from "@/components/ui/toolbar";
import { useBranchList, useBusy, useList } from "@/hooks/use-data";
import { dayState, freeSlots, holdsSlot } from "@/lib/scheduling";
import { addDays, DAYS_SHORT, dayOf, fromMinutes, startOfWeek, toMinutes, today, weekOf } from "@/lib/utils/dates";
import { fmtDay, fmtWeekday, plural } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import type { AppointmentStatus, Doctor, ISODate, Time } from "@/types";
import { TimeGrid, type GridColumn } from "./time-grid";

type View = "day" | "week" | "month";
const EVENT_TONE: Record<AppointmentStatus, "accent" | "success" | "warning" | "neutral"> = { Pending: "warning", Confirmed: "accent", "Checked in": "accent", Completed: "success", Cancelled: "neutral", "No-show": "neutral" };

export function CalendarPage() {
  const can = useCan();
  const session = useSession();
  const me = session?.scope === "own-patients" ? session.user.doctorId : undefined;
  const open = useUi((s) => s.open);
  const [visits, doctors, all] = [useBranchList("appointments"), useBranchList("doctors"), useBusy()];
  const departments = useList("departments");
  const [view, setView] = useState<View>(me ? "week" : "day");
  const [date, setDate] = useState<ISODate>(today);
  const [department, setDepartment] = useState("");
  const [doctorId, setDoctorId] = useState("");

  const shown = doctors.filter((d) => (!me || d.id === me) && (!department || d.departmentId === department) && (!doctorId || d.id === doctorId));
  const ids = new Set(shown.map((d) => d.id));
  const mine = visits.filter((a) => ids.has(a.doctorId));
  const one = doctorId || me ? shown[0] : undefined;

  const columns: GridColumn[] =
    view === "day"
      // Doctors who are in come first.
      ? [...shown].sort((a, b) => Number(dayState(b, date).open) - Number(dayState(a, date).open)).map((d) => ({
          key: d.id, title: d.name, date, doctor: d, detail: dayState(d, date).open ? `${freeSlots(d, date, all).length} free` : "Not in", visits: mine.filter((a) => a.doctorId === d.id && a.date === date && holdsSlot(a)),
        }))
      : weekOf(date).map((day) => {
          const list = mine.filter((a) => a.date === day && holdsSlot(a));
          return { key: day, title: `${DAYS_SHORT[dayOf(day)]}, ${fmtDay(day)}`, date: day, doctor: one, detail: plural(list.length, "visit"), visits: list };
        });

  const step = (n: number) => setDate((d) => addDays(d, view === "week" ? n * 7 : n));
  const book = (doctor: Doctor, on: ISODate, time: Time) => open({ kind: "new-appointment", defaults: { doctorId: doctor.id, date: on, time } });
  const move = async (id: string, doctor: Doctor, on: ISODate, time: Time) => {
    const a = all.find((x) => x.id === id);
    if (!a) return;
    if (a.departmentId !== doctor.departmentId) return void toast.warning("Pick a doctor in the same department", { description: "To change departments, edit the appointment." });
    await moveVisit(a, doctor.id, on, time).catch((e: Error) => toast.error(e.message));
  };
  const heading = view === "week" ? `${fmtDay(startOfWeek(date))} to ${fmtDay(addDays(startOfWeek(date), 6))}` : fmtWeekday(date);

  return (
    <Page title={me ? "My Calendar" : "Calendar"} description="Press a free slot to book it. Drag a visit to another slot to move it." actions={can("appointments.create") && <Button variant="primary" icon="plus" onClick={() => open({ kind: "new-appointment", defaults: { date: date < today() ? today() : date } })}>Book appointment</Button>}>
      <div className="grid gap-4">
        <div className="toolbar">
          <SegmentedControl className="toolbar__wide" label="View" value={view} onValueChange={(v) => setView(v as View)} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }]} />
          {view !== "month" && (
            <div className="toolbar__wide flex items-center gap-1">
              <Button size="icon" variant="ghost" icon="chevron-left" aria-label={`Previous ${view}`} onClick={() => step(-1)} />
              <Button size="icon" variant="ghost" icon="chevron-right" aria-label={`Next ${view}`} onClick={() => step(1)} />
              <Button variant="ghost" disabled={date === today()} onClick={() => setDate(today())}>Today</Button>
              <strong className="num ml-1 font-medium" aria-live="polite">{heading}</strong>
            </div>
          )}
          <span className="hidden flex-1 md:block" />
          {!me && <><FilterSelect label="Department" all="All departments" value={department} onChange={(v) => { setDepartment(v); setDoctorId(""); }} options={toOptions(departments)} />
          <FilterSelect label="Doctor" all="All doctors" value={doctorId} onChange={setDoctorId} options={toOptions(doctors.filter((d) => !department || d.departmentId === department))} /></>}
        </div>
        {!shown.length ? (
          <div className="panel"><EmptyState icon="calendar" title="No doctor matches" description="This branch has no doctor in that department." action={<Button onClick={() => { setDepartment(""); setDoctorId(""); }}>Clear filters</Button>} /></div>
        ) : view === "month" ? (
          <EventCalendar
            locale="en-IN" selected={date} onSelect={setDate} maxPerDay={3}
            events={mine.map((a) => ({ id: a.id, title: a.patientName, start: `${a.date}T${a.time}`, end: `${a.date}T${fromMinutes(toMinutes(a.time) + a.duration)}`, tone: EVENT_TONE[a.status] }))}
            onEventClick={(e) => open({ kind: "view-appointment", id: e.id })}
          />
        ) : (
          <TimeGrid columns={columns} all={all} onOpen={(a) => open({ kind: "view-appointment", id: a.id })} onBook={book} onMove={move} />
        )}
        <div className="flex flex-wrap justify-between gap-2">
          <Keys items={[["Confirmed", "var(--nv-accent)"], ["Pending", "var(--nv-warning)"], ["Checked in", "var(--nv-info)"], ["Completed", "var(--nv-success)"]]} />
          {view === "week" && !one && <span className="quiet">Choose one doctor to see and book free slots in the week view.</span>}
        </div>
      </div>
    </Page>
  );
}
