"use client";

import { useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";
import { AccessDenied } from "@/components/auth/access-denied";
import { PageSkeleton } from "@/components/ui/layout";
import { useSession } from "@/hooks/use-session";
import type { Area } from "@/lib/permissions/roles";
import { findRoute, mayOpen } from "@/lib/routes/registry";
import { SCREENS } from "@/lib/routes/screens";
import { useSessionStore } from "@/store/session";

/** The guard. It decides whether the signed-in person may open this address, before the page's code is even fetched. */
export function AreaScreen({ area, path }: { area: Area; path: string }) {
  const router = useRouter();
  const session = useSession();
  const checked = useSessionStore((s) => s.checked);
  const route = findRoute(area, path);
  const away = checked && !session ? "/login" : session && !path && session.area === area ? session.home : undefined;
  useEffect(() => {
    if (!away) return;
    // The whole address goes along, so sign-in can come back to it.
    router.replace(away === "/login" ? `/login?next=${encodeURIComponent(`/${area}/${path}${window.location.search}`)}` : away);
  }, [away, router, area, path]);

  if (!session || away) return <PageSkeleton />;
  if (!route || session.area !== area || !mayOpen(route, session.base, session.can)) return <AccessDenied key={path} path={`${area}/${path}`} />;
  const Screen = SCREENS[route.screen];
  return <Suspense fallback={<PageSkeleton />}><Screen path={path} /></Suspense>;
}
