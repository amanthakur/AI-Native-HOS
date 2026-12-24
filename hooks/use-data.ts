"use client";

import { useMemo } from "react";
import type { Collections, CollectionName } from "@/types";
import { seedHistory } from "@/lib/mock-data/history";
import { today } from "@/lib/utils/dates";
import { useDb } from "@/store/db";
import { useUi } from "@/store/ui";

/** A whole list, whatever branch is chosen. */
export const useList = <K extends CollectionName>(name: K) => useDb((s) => s[name]) as Collections[K][];

type WithBranch = { [K in CollectionName]: Collections[K] extends { branchId: string } ? K : never }[CollectionName];

/** A list narrowed to the branch chosen in the top bar. */
export function useBranchList<K extends WithBranch>(name: K): Collections[K][] {
  const list = useList(name);
  const branchId = useUi((s) => s.branchId);
  return useMemo(() => (branchId === "all" ? list : list.filter((x) => (x as { branchId: string }).branchId === branchId)), [list, branchId]);
}

/** Finds records by ID: `const doctor = useLookup("doctors")`, then `doctor(id)?.name`. */
export function useLookup<K extends CollectionName>(name: K) {
  const list = useList(name);
  return useMemo(() => {
    const map = new Map(list.map((x) => [x.id, x]));
    return (id: string | undefined) => (id ? map.get(id) : undefined);
  }, [list]);
}

export const useSettings = () => useDb((s) => s.settings);

/** Daily totals before today, for the chosen branch. A real API would serve these from /analytics/daily. */
export function useHistory() {
  const branchId = useUi((s) => s.branchId);
  const all = useMemo(() => seedHistory(today()), []);
  return useMemo(() => (branchId === "all" ? all : all.filter((d) => d.branchId === branchId)), [all, branchId]);
}
