"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CommandMenu, type CommandGroup } from "neev";
import { matches } from "@/components/ui/toolbar";
import { useList, useLookup } from "@/hooks/use-data";
import { fmtTime, fmtWeekday } from "@/lib/utils/format";
import { useUi } from "@/store/ui";
import { useAsk } from "@/hooks/use-assistant";
import { useLink } from "@/hooks/use-session";
import { mayOpen, routesOf } from "@/lib/routes/registry";
import type { Session } from "@/store/session";

/** Pages, actions, patients, doctors and bookings, from anywhere with Ctrl or ⌘ and K. It finds only what this person may see. */
export function GlobalSearch({ open, onOpenChange, session }: { open: boolean; onOpenChange: (open: boolean) => void; session: Session }) {
  const router = useRouter();
  const link = useLink();
  const ask = useAsk();
  const show = useUi((s) => s.open);
  const [query, setQuery] = useState("");
  const [patients, doctors, appointments] = [useList("patients"), useList("doctors"), useList("appointments")];
  const doctor = useLookup("doctors");

  const groups = useMemo<CommandGroup[]>(() => {
    const { can, area } = session;
    const to = (href: string | undefined) => (href ? () => router.push(href) : undefined);
    const actions: CommandGroup["items"] = [
      ...(can("appointments.create") ? [{ id: "new-appt", label: "Book an appointment", icon: "plus" as const, onSelect: () => show({ kind: "new-appointment" }) }] : []),
      ...(can("patients.create") ? [{ id: "new-patient", label: "Register a patient", icon: "user" as const, onSelect: () => show({ kind: "register-patient" }) }] : []),
      ...(link("receptionist") ? [{ id: "try-ai", label: "Try the AI Receptionist", icon: "spark" as const, onSelect: () => router.push(link("receptionist")!) }] : []),
    ];
    const pages = routesOf(area).filter((r) => (r.icon || r.own || r.screen === "settings") && mayOpen(r, session.base, can)).map((r) => ({ id: r.path, label: r.icon || r.own ? r.title : `Settings: ${r.title}`, icon: r.icon ?? (r.own ? ("user" as const) : ("settings" as const)), onSelect: () => router.push(`/${area}/${r.path}`) }));
    const found: CommandGroup[] = [...(query.trim().length > 2 ? [{ title: "Assistant", items: [{ id: "ask", label: `Ask: “${query.trim()}”`, icon: "spark" as const, onSelect: () => ask(query) }] }] : []), { title: "Actions", items: actions.filter((a) => matches(query, a.label)) }];
    if (query.trim() && session.base !== "patient") {
      found.push(
        { title: "Patients", items: !link("patient-profile") ? [] : patients.filter((p) => matches(query, p.name, p.phone, p.id)).slice(0, 5).map((p) => ({ id: p.id, label: p.name, description: `${p.id} · ${p.phone}`, icon: "user" as const, onSelect: to(link("patient-profile", { id: p.id }))! })) },
        { title: "Doctors", items: !link("doctors") ? [] : doctors.filter((d) => matches(query, d.name, d.specialization)).slice(0, 4).map((d) => ({ id: d.id, label: d.name, description: d.specialization, icon: "star" as const, onSelect: to(link("doctor-profile", { id: d.id }))! })) },
        { title: "Appointments", items: !can("appointments.view") ? [] : appointments.filter((a) => matches(query, a.id, a.patientName, a.phone)).slice(0, 5).map((a) => ({ id: a.id, label: `${a.id}, ${a.patientName}`, description: `${doctor(a.doctorId)?.name}, ${fmtWeekday(a.date)} at ${fmtTime(a.time)}`, icon: "calendar" as const, onSelect: () => show({ kind: "view-appointment", id: a.id }) })) },
      );
    }
    found.push({ title: "Pages", items: pages.filter((p) => matches(query, p.label)) });
    return found.filter((g) => g.items.length);
  }, [query, patients, doctors, appointments, doctor, router, show, link, session, ask]);

  return (
    <CommandMenu
      groups={groups}
      open={open}
      onOpenChange={(o) => { onOpenChange(o); setQuery(""); }}
      onSearch={setQuery}
      label="Search Hospital OS"
      placeholder="Search, or type a question for the assistant"
      empty={(q) => `Nothing matches “${q}”. Try a name, a phone number or a booking reference.`}
    />
  );
}
