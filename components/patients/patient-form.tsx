"use client";

import { useRouter } from "next/navigation";
import { toast } from "neev";
import { FormDialog, FormGrid, NumberInput, PhoneField, SelectField, TextField, toOptions } from "@/components/ui/form";
import { useList } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { today } from "@/lib/utils/dates";
import { patientSchema } from "@/lib/validations";
import { useUi } from "@/store/ui";
import type { Patient } from "@/types";

export const BLOOD_GROUPS = ["Not recorded", "A+", "A−", "B+", "B−", "AB+", "AB−", "O+", "O−"];

export function PatientForm({ patient, onClose }: { patient?: Patient; onClose: () => void }) {
  const router = useRouter();
  const branches = useList("branches");
  const branchId = useUi((s) => s.branchId);
  const p = patient;
  return (
    <FormDialog
      open onClose={onClose}
      title={p ? `Edit ${p.name}` : "Register a patient"}
      description={p ? undefined : "Demo only. Please do not enter a real person’s details."}
      schema={patientSchema}
      defaults={{
        name: p?.name ?? "", phone: p?.phone ?? "", email: p?.email ?? "", age: p?.age as number, gender: p?.gender as Patient["gender"], bloodGroup: p?.bloodGroup ?? "Not recorded", address: p?.address ?? "", city: p?.city ?? "",
        branchId: p?.branchId ?? (branchId === "all" ? branches[0].id : branchId), registeredVia: p?.registeredVia ?? "Reception",
        contactName: p?.emergencyContact.name ?? "", contactRelation: p?.emergencyContact.relation ?? "", contactPhone: p?.emergencyContact.phone ?? "",
      }}
      submitLabel={p ? "Save changes" : "Register patient"}
      onSubmit={async ({ contactName, contactRelation, contactPhone, email, ...v }) => {
        const values = { ...v, email: email || undefined, emergencyContact: { name: contactName, relation: contactRelation, phone: contactPhone } };
        if (p) {
          await api.patients.update(p.id, values);
          toast.success("Changes saved", { description: v.name });
          return;
        }
        const saved = await api.patients.create({ ...values, registeredOn: today(), conditions: [], allergies: [], medications: [], documents: [] });
        toast.success(`Registered ${saved.name}`, { description: `Patient ID ${saved.id}`, action: { label: "Open profile", onClick: () => router.push(`/patients/profile?id=${saved.id}`) } });
      }}
    >
      <FormGrid>
        <TextField name="name" label="Full name" wide />
        <PhoneField name="phone" label="Phone number" />
        <TextField name="email" label="Email (optional)" type="email" />
        <NumberInput name="age" label="Age" />
        <SelectField name="gender" label="Gender" placeholder="Choose" options={["Female", "Male", "Other"]} />
        <SelectField name="bloodGroup" label="Blood group" options={BLOOD_GROUPS} />
        <SelectField name="branchId" label="Home branch" options={toOptions(branches)} />
        <TextField name="address" label="Address (optional)" />
        <TextField name="city" label="City" />
        <TextField name="contactName" label="Emergency contact (optional)" />
        <TextField name="contactRelation" label="Relation (optional)" />
        <PhoneField name="contactPhone" label="Contact’s phone (optional)" />
        <SelectField name="registeredVia" label="Registered through" options={["Reception", "WhatsApp", "Website"]} />
      </FormGrid>
    </FormDialog>
  );
}
