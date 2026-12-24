"use client";

import { useRouter } from "next/navigation";
import { toast } from "neev";
import { ChipsField, FormDialog, FormGrid, NumberInput, PhoneField, SelectField, TextField, TimeField, toOptions } from "@/components/ui/form";
import { useList, useSettings } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { DAYS_SHORT } from "@/lib/utils/dates";
import { doctorSchema } from "@/lib/validations";
import type { Doctor } from "@/types";

const DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: String(d), label: DAYS_SHORT[d] }));
export const SLOT_OPTIONS = ["10", "15", "20", "30", "45", "60"].map((m) => ({ value: m, label: `${m} minutes` }));

/** Working days, hours, break and slot length. Shared by the doctor form and the schedule tab. */
export const HoursFields = () => (
  <>
    <ChipsField name="workingDays" label="Working days" options={DAY_OPTIONS} wide />
    <TimeField name="start" label="Starts" />
    <TimeField name="end" label="Ends" />
    <TimeField name="breakStart" label="Break starts" />
    <TimeField name="breakEnd" label="Break ends" />
    <SelectField name="slotMinutes" label="Appointment length" options={SLOT_OPTIONS} />
  </>
);
export const hoursOf = (d?: Doctor, slotMinutes = 20) => ({ workingDays: (d?.workingDays ?? [1, 2, 3, 4, 5, 6]).map(String), start: d?.start ?? "10:00", end: d?.end ?? "17:00", breakStart: d?.breakStart ?? "13:00", breakEnd: d?.breakEnd ?? "14:00", slotMinutes: String(d?.slotMinutes ?? slotMinutes) });

export function DoctorForm({ doctor: d, onClose }: { doctor?: Doctor; onClose: () => void }) {
  const router = useRouter();
  const { slotMinutes } = useSettings().appointments;
  const [departments, branches] = [useList("departments"), useList("branches")];
  return (
    <FormDialog
      open onClose={onClose} title={d ? `Edit ${d.name}` : "Add a doctor"} schema={doctorSchema} submitLabel={d ? "Save changes" : "Add doctor"}
      defaults={{
        name: d?.name ?? "Dr. ", gender: d?.gender as Doctor["gender"], specialization: d?.specialization ?? "", departmentId: d?.departmentId ?? "", branchId: d?.branchId ?? "", qualification: d?.qualification ?? "",
        experience: d?.experience as number, fee: d?.fee as number, phone: d?.phone ?? "", email: d?.email ?? "", status: d?.status ?? "Available", ...hoursOf(d, slotMinutes),
      }}
      onSubmit={async (v) => {
        const values = { ...v, workingDays: v.workingDays.map(Number), slotMinutes: Number(v.slotMinutes) };
        if (d) {
          await api.doctors.update(d.id, values);
          toast.success("Changes saved", { description: v.name });
        } else {
          const saved = await api.doctors.create({ ...values, languages: ["English", "Hindi"], leaves: [] });
          toast.success(`Added ${saved.name}`, { action: { label: "Open profile", onClick: () => router.push(`/doctors/profile?id=${saved.id}`) } });
        }
      }}
    >
      <FormGrid>
        <TextField name="name" label="Name" />
        <SelectField name="gender" label="Gender" placeholder="Choose" options={["Female", "Male", "Other"]} />
        <SelectField name="departmentId" label="Department" placeholder="Choose" options={toOptions(departments)} />
        <TextField name="specialization" label="Specialization" />
        <TextField name="qualification" label="Qualification" placeholder="MBBS, MD" />
        <NumberInput name="experience" label="Experience, in years" />
        <NumberInput name="fee" label="Consultation fee, in ₹" />
        <SelectField name="branchId" label="Branch" placeholder="Choose" options={toOptions(branches)} />
        <PhoneField name="phone" label="Contact number" />
        <TextField name="email" label="Email" type="email" />
        <SelectField name="status" label="Availability" options={["Available", "Unavailable"]} />
        <HoursFields />
      </FormGrid>
    </FormDialog>
  );
}
