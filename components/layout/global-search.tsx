"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CommandMenu, type CommandGroup } from "neev";
import { matches } from "@/components/ui/toolbar";
import { useList, useLookup } from "@/hooks/use-data";
import { fmtTime, fmtWeekday } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import { NAV, SETTINGS_PAGES } from "./nav";

/** Pages, actions, patients, doctors and bookings, from anywhere with Ctrl or ⌘ and K. */
export function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const show = useUi((s) => s.open);
  const [query, setQuery] = useState("");
  const [patients, doctors, appointments] = [useList("patients"), useList("doctors"), useList("appointments")];
  const doctor = useLookup("doctors");

  const groups = useMemo<CommandGroup[]>(() => {
    const go = (href: string) => () => router.push(href);
    const actions = [
      { id: "new-appt", label: "Book an appointment", icon: "plus" as const, onSelect: () => show({ kind: "new-appointment" }) },
      { id: "new-patient", label: "Register a patient", icon: "user" as const, onSelect: () => show({ kind: "register-patient" }) },
      { id: "try-ai", label: "Try the AI Receptionist", icon: "spark" as const, onSelect: go("/ai-receptionist") },
    ];
    const pages = [...NAV.flatMap((g) => g.items).map((i) => ({ id: i.href, label: i.label, icon: i.icon, onSelect: go(i.href) })), ...SETTINGS_PAGES.map((p) => ({ id: `s-${p.id}`, label: `Settings: ${p.label}`, icon: "settings" as const, onSelect: go(`/settings/${p.id}`) }))];
    const found: CommandGroup[] = [{ title: "Actions", items: actions.filter((a) => matches(query, a.label)) }];
    if (query.trim()) {
      found.push(
        { title: "Patients", items: patients.filter((p) => matches(query, p.name, p.phone, p.id)).slice(0, 5).map((p) => ({ id: p.id, label: p.name, description: `${p.id} · ${p.phone}`, icon: "user" as const, onSelect: go(`/patients/profile?id=${p.id}`) })) },
        { title: "Doctors", items: doctors.filter((d) => matches(query, d.name, d.specialization)).slice(0, 4).map((d) => ({ id: d.id, label: d.name, description: d.specialization, icon: "star" as const, onSelect: go(`/doctors/profile?id=${d.id}`) })) },
        { title: "Appointments", items: appointments.filter((a) => matches(query, a.id, a.patientName, a.phone)).slice(0, 5).map((a) => ({ id: a.id, label: `${a.id}, ${a.patientName}`, description: `${doctor(a.doctorId)?.name}, ${fmtWeekday(a.date)} at ${fmtTime(a.time)}`, icon: "calendar" as const, onSelect: () => show({ kind: "view-appointment", id: a.id }) })) },
      );
    }
    found.push({ title: "Pages", items: pages.filter((p) => matches(query, p.label)) });
    return found.filter((g) => g.items.length);
  }, [query, patients, doctors, appointments, doctor, router, show]);

  return (
    <CommandMenu
      groups={groups}
      open={open}
      onOpenChange={(o) => { onOpenChange(o); setQuery(""); }}
      onSearch={setQuery}
      label="Search Hospital OS"
      placeholder="Search patients, doctors, bookings and pages"
      empty={(q) => `Nothing matches “${q}”. Try a name, a phone number or a booking reference.`}
    />
  );
}
