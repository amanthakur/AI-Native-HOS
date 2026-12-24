"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useDb } from "@/store/db";
import { buildSession, useSessionStore, type Session } from "@/store/session";
import { findRoute, mayOpen, pathFor, type ScreenLink } from "@/lib/routes/registry";

/** The signed-in person, or null. */
export function useSession(): Session | null {
  const { userId, hospitalId, branchId } = useSessionStore();
  const users = useDb((s) => s.users);
  const roles = useDb((s) => s.roles);
  const branches = useDb((s) => s.branches);
  return useMemo(() => {
    const user = users?.find((u) => u.id === userId);
    return user && user.status === "Active" ? buildSession(user, hospitalId, branchId, { roles, branches }) : null;
  }, [users, roles, branches, userId, hospitalId, branchId]);
}

const nobody = () => false;
/** `const can = useCan()`, then `can("billing.refund") && <Button…>`. */
export const useCan = () => useSession()?.can ?? nobody;

/** Turns a screen into an address in this person's own area. Undefined when they may not open it. */
export function useLink() {
  const session = useSession();
  return useCallback(
    (screen: ScreenLink["screen"], params?: ScreenLink["params"]) => {
      if (!session) return undefined;
      const path = pathFor(session.area, { screen, params });
      const route = path && (findRoute(session.area, path.split("?")[0].split("/").slice(2).join("/")));
      return route && mayOpen(route, session.base, session.can) ? path : undefined;
    },
    [session],
  );
}

/** Opens a screen, if this person may. */
export function useGo() {
  const link = useLink();
  const router = useRouter();
  return useCallback((screen: ScreenLink["screen"], params?: ScreenLink["params"]) => {
    const path = link(screen, params);
    if (path) router.push(path);
  }, [link, router]);
}
