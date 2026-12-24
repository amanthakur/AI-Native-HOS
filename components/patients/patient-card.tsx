"use client";

import { useRouter } from "next/navigation";
import { Avatar, Button, Tag, TagGroup } from "neev";
import { Facts } from "@/components/ui/layout";
import { useLookup } from "@/hooks/use-data";
import { useUi } from "@/store/ui";
import type { Patient } from "@/types";

/** One patient at a glance, with the two things people do next. */
export function PatientCard({ patient: p }: { patient: Patient }) {
  const router = useRouter();
  const open = useUi((s) => s.open);
  const branch = useLookup("branches")(p.branchId);
  return (
    <article className="grid gap-5" aria-label={p.name}>
      <div className="grid justify-items-center gap-1 text-center">
        <Avatar name={p.name} size="xl" decorative />
        <strong className="mt-1 font-medium">{p.name}</strong>
        <span className="quiet num">{p.phone}</span>
      </div>
      <div className="flex justify-center gap-2">
        <Button size="sm" onClick={() => router.push(`/patients/profile?id=${p.id}`)}>Open profile</Button>
        <Button size="sm" icon="plus" onClick={() => open({ kind: "new-appointment", defaults: { patientId: p.id } })}>Book visit</Button>
      </div>
      <Facts items={[["Patient ID", p.id], ["Age and gender", `${p.age}, ${p.gender}`], ["Home branch", branch?.name]]} />
      {p.allergies.length > 0 && <TagGroup label="Allergies">{p.allergies.map((a) => <Tag key={a} tone="warning">{`Allergy: ${a}`}</Tag>)}</TagGroup>}
    </article>
  );
}
