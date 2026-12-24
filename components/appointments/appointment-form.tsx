"use client";

import { useController, useFormContext, useWatch } from "react-hook-form";
import type { z } from "zod";
import { toast } from "neev";
import { useSession } from "@/hooks/use-session";
import { AreaField, DateField, FormDialog, FormGrid, NumberInput, PhoneField, PickerField, SelectField, TextField, toOptions } from "@/components/ui/form";
import { useBranchId, useList, useLookup, useSettings } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { bookAppointment, editAppointment } from "@/lib/services/appointments";
import { dayState } from "@/lib/scheduling";
import { addDays, today } from "@/lib/utils/dates";
import { fmtTime, fmtWeekday } from "@/lib/utils/format";
import { appointmentSchema } from "@/lib/validations";
import type { AppointmentDefaults } from "@/store/ui";
import { useUi } from "@/store/ui";
import type { Appointment } from "@/types";
import { SlotPicker } from "./slot-picker";

type Values = z.input<typeof appointmentSchema>;

export function AppointmentForm({ appointment, defaults, onClose }: { appointment?: Appointment; defaults?: AppointmentDefaults; onClose: () => void }) {
  const open = useUi((s) => s.open);
  const { allowOnline } = useSettings().appointments;
  const patient = useLookup("patients")(defaults?.patientId);
  const me = useSession()?.user.doctorId;
  const doctor = useLookup("doctors")(defaults?.doctorId ?? me);
  const start = appointment
    ? { ...appointment }
    : {
        patientId: patient?.id ?? "", patientName: patient?.name ?? "", phone: patient?.phone ?? "", age: patient?.age, gender: patient?.gender ?? "",
        departmentId: doctor?.departmentId ?? defaults?.departmentId ?? "", doctorId: doctor?.id ?? "", date: defaults?.date ?? today(), time: defaults?.time ?? "",
        type: "In-person", reason: "", source: "Reception", status: "Confirmed",
      };

  return (
    <FormDialog
      open
      onClose={onClose}
      title={appointment ? `Edit ${appointment.id}` : "Book an appointment"}
      description={appointment ? "The patient is not told about changes in this demo." : "New patients are registered as you book."}
      schema={appointmentSchema}
      defaults={start as Values}
      submitLabel={appointment ? "Save changes" : "Book appointment"}
      onSubmit={async (v) => {
        if (appointment) {
          await editAppointment(appointment.id, v);
          toast.success("Changes saved", { description: appointment.id });
          return;
        }
        const saved = await bookAppointment(v);
        if (defaults?.followUpId) await api.followUps.update(defaults.followUpId, { status: "Booked" });
        toast.success(`Booked ${saved.patientName}`, { description: `${saved.id}, ${fmtWeekday(saved.date)} at ${fmtTime(saved.time)}`, action: { label: "View", onClick: () => open({ kind: "view-appointment", id: saved.id }) } });
      }}
    >
      {!appointment && <PatientPicker />}
      <FormGrid>
        <TextField name="patientName" label="Patient name" autoComplete="off" />
        <PhoneField name="phone" label="Phone number" />
        <NumberInput name="age" label="Age" />
        <SelectField name="gender" label="Gender" placeholder="Choose" options={["Female", "Male", "Other"]} />
        <VisitFields ignoreId={appointment?.id} />
        <SelectField name="type" label="Appointment type" options={allowOnline || appointment?.type === "Online" ? ["In-person", "Online"] : ["In-person"]} description={allowOnline ? undefined : "Online visits are off in settings."} />
        <SelectField name="source" label="Booking source" options={["Reception", "WhatsApp", "Website", "AI Agent"]} />
        <SelectField name="status" label="Status" options={appointment ? ["Pending", "Confirmed", "Checked in", "Completed", "Cancelled", "No-show"] : ["Confirmed", "Pending"]} />
        <AreaField name="reason" label="Reason for visit" wide />
      </FormGrid>
    </FormDialog>
  );
}

function PatientPicker() {
  const patients = useList("patients");
  const { setValue } = useFormContext<Values>();
  return (
    <PickerField
      name="patientId"
      label="Registered patient (optional)"
      placeholder="Search by name or phone number"
      options={patients.map((p) => ({ value: p.id, label: p.name, description: `${p.phone} · ${p.id}` }))}
      onPick={(id) => {
        const p = patients.find((x) => x.id === id);
        if (!p) return;
        const fill = { shouldValidate: false, shouldDirty: true };
        setValue("patientName", p.name, fill);
        setValue("phone", p.phone, fill);
        setValue("age", p.age, fill);
        setValue("gender", p.gender, fill);
      }}
    />
  );
}

/** Department, doctor, date and slot. Each choice narrows the next one. */
function VisitFields({ ignoreId }: { ignoreId?: string }) {
  const [departments, doctors, branches] = [useList("departments"), useList("doctors"), useList("branches")];
  const settings = useSettings();
  const branchId = useBranchId();
  const session = useSession();
  const { control, setValue } = useFormContext<Values>();
  const [departmentId, doctorId, date] = useWatch({ control, name: ["departmentId", "doctorId", "date"] });
  const { field, fieldState } = useController({ control, name: "time" });
  const doctor = doctors.find((d) => d.id === doctorId);
  const choices = doctors
    .filter((d) => (session?.scope !== "own-patients" || d.id === session.user.doctorId) && (!departmentId || d.departmentId === departmentId) && (branchId === "all" || d.branchId === branchId || d.id === doctorId))
    .map((d) => ({ value: d.id, label: `${d.name}, ${branches.find((b) => b.id === d.branchId)?.city}` }));
  const clearTime = () => setValue("time", "");

  return (
    <>
      <SelectField name="departmentId" label="Department" placeholder="Choose a department" options={toOptions(departments.filter((d) => d.status === "Active"))} onPick={() => { setValue("doctorId", ""); clearTime(); }} />
      <SelectField name="doctorId" label="Doctor" placeholder={choices.length ? "Choose a doctor" : "No doctor here for this department"} options={choices} onPick={(id) => { const d = doctors.find((x) => x.id === id); if (d) setValue("departmentId", d.departmentId); clearTime(); }} />
      <DateField name="date" label="Date" min={ignoreId ? undefined : today()} max={addDays(today(), settings.appointments.advanceDays)} isDisabled={doctor ? (d) => !dayState(doctor, d).open : undefined} onPick={clearTime} />
      <div className="wide grid gap-2">
        <span className="font-medium">Time slot</span>
        <SlotPicker doctor={doctor} date={date} value={field.value} onChange={(t) => field.onChange(t)} onDate={(d, t) => { setValue("date", d, { shouldDirty: true }); field.onChange(t); }} ignoreId={ignoreId} />
        {fieldState.error && <p className="m-0 text-sm text-danger" role="alert">{fieldState.error.message}</p>}
      </div>
    </>
  );
}
