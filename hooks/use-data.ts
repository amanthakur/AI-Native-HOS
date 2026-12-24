"use client";

import { useMemo } from "react";
import type { Appointment, Collections, CollectionName } from "@/types";
import { seedHistory } from "@/lib/mock-data/history";
import { busyTimes, visible } from "@/lib/permissions/scope";
import { today } from "@/lib/utils/dates";
import { useDb } from "@/store/db";
import { isKind } from "@/lib/utils/kind";
import { useLink, useSession } from "./use-session";

/** A list, holding only what this person may see: their hospital, their branches, their role's records. */
export function useList<K extends CollectionName>(name: K): Collections[K][] {
  const session = useSession();
  const list = useDb((s) => s[name]) as Collections[K][];
  // Role limits are worked out from these three lists.
  const patients = useDb((s) => s.patients);
  const appointments = useDb((s) => s.appointments);
  const products = useDb((s) => s.products);
  return useMemo(() => visible(name, list, session, { ...useDb.getState(), patients, appointments, products }), [name, list, session, patients, appointments, products]);
}

/** Bookings for working out free slots. Other people's are there, without their names. */
export function useBusy(): Appointment[] {
  const session = useSession();
  const patients = useDb((s) => s.patients);
  const appointments = useDb((s) => s.appointments);
  return useMemo(() => busyTimes(session, { ...useDb.getState(), patients, appointments }), [session, patients, appointments]);
}

type WithBranch = { [K in CollectionName]: Collections[K] extends { branchId: string } ? K : never }[CollectionName];

/** The branch chosen in the top bar, or "all". */
export const useBranchId = () => useSession()?.branchId ?? "all";

/** A list narrowed to the branch chosen in the top bar. */
export function useBranchList<K extends WithBranch>(name: K): Collections[K][] {
  const list = useList(name);
  const session = useSession();
  const branchId = session?.branchId ?? "all";
  return useMemo(() => {
    const at = (x: Collections[K]) => (x as { branchId: string }).branchId;
    if (branchId !== "all") return list.filter((x) => at(x) === branchId);
    // Someone at two of three branches sees those two, unless a role limit already chose the records.
    return session && session.scope === "all" ? list.filter((x) => session.branchIds.includes(at(x))) : list;
  }, [list, branchId, session]);
}

/** Finds records by ID: `const doctor = useLookup("doctors")`, then `doctor(id)?.name`. */
export function useLookup<K extends CollectionName>(name: K) {
  const list = useList(name);
  return useMemo(() => {
    const map = new Map(list.map((x) => [x.id, x]));
    return (id: string | undefined) => (id ? map.get(id) : undefined);
  }, [list]);
}

export function useSettings() {
  const hospitalId = useSession()?.hospitalId ?? "";
  return useDb((s) => s.settings[hospitalId] ?? Object.values(s.settings)[0]);
}

/** Daily totals before today, for the chosen branches. A real API would serve these from /analytics/daily. */
export function useHistory() {
  const session = useSession();
  const all = useMemo(() => seedHistory(today()), []);
  return useMemo(() => {
    if (!session) return [];
    const wanted = session.branchId === "all" ? session.branchIds : [session.branchId];
    return all.filter((d) => wanted.includes(d.branchId));
  }, [all, session]);
}

/** One of the hospital's agents, by kind: `useAgent("AG-1")` is its AI Receptionist. */
export function useAgent(kind: string) {
  return useList("agents").find((a) => isKind(a.id, kind));
}

/** Notices this person can act on. */
export function useNotices() {
  const link = useLink();
  return useList("notifications").filter((n) => link(n.link.screen, n.link.params));
}
