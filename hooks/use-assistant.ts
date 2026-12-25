"use client";

import { usePathname } from "next/navigation";
import { useCallback, useMemo } from "react";
import type { Mention } from "neev";
import { currentRoute } from "@/components/layout/crumbs";
import { makeContext } from "@/lib/assistant/context";
import { useAssistant } from "@/store/assistant";
import { useDb } from "@/store/db";
import { useGo, useSession } from "./use-session";

/** True on the page that shows the chat at full size. The narrow panel stays closed there. */
export const useOnAskPage = () => currentRoute(usePathname())?.screen === "ask";

/** Hands a message to the assistant. Away from the Ask page it opens the panel beside the page. */
export function useAsk() {
  const ask = useAssistant((s) => s.ask);
  const go = useGo();
  const full = useOnAskPage();
  return useCallback((text: string, picked: { about?: string; names?: string[] } = {}) => void ask(text, { panel: !full, ...picked }).then((r) => r?.go && go(r.go.screen, r.go.params)), [ask, go, full]);
}

/** What the assistant can see right now, for briefings and hints. */
export function useAssistantContext() {
  const session = useSession();
  const db = useDb();
  return useMemo(() => (session && db.ready ? makeContext(session, db) : null), [session, db]);
}

/** What “@” offers: the patients, doctors, products and hospitals this person may see. */
export function useMentions(): Mention[] {
  const c = useAssistantContext();
  return useMemo(() => {
    if (!c || c.session.base === "patient") return [];
    const out: Mention[] = [];
    if (c.can("patients.view")) out.push(...c.list("patients").map((p) => ({ id: p.id, label: p.name, meta: `${p.age}, ${p.id}`, icon: "user" as const, group: "Patients" })));
    if (c.can("doctors.view") && c.session.base !== "doctor") out.push(...c.list("doctors").map((d) => ({ id: d.id, label: d.name, meta: d.specialization, icon: "star" as const, group: "Doctors" })));
    if (c.can("billing.view") && !c.can("patients.view")) out.push(...c.list("invoices").map((i) => ({ id: i.id, label: i.id, meta: i.patientName, icon: "rupee" as const, group: "Invoices" })));
    if (c.can("inventory.view")) out.push(...c.list("products").map((p) => ({ id: p.id, label: p.name.split(",")[0], meta: `${p.quantity} left`, icon: "box" as const, group: "Products" })));
    if (c.can("platform.view")) out.push(...c.list("tenants").map((t) => ({ id: t.id, label: t.name, meta: t.city, icon: "home" as const, group: "Hospitals" })));
    return out;
  }, [c]);
}
