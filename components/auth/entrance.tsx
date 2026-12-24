"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { DataGate } from "@/components/layout/data-gate";
import { PageSkeleton } from "@/components/ui/layout";
import { useSession } from "@/hooks/use-session";
import { useSessionStore } from "@/store/session";

/** The bare address: to the person's own dashboard, or to sign-in. */
export function Entrance() {
  const router = useRouter();
  const session = useSession();
  const checked = useSessionStore((s) => s.checked);
  const to = checked ? session?.home ?? "/login" : undefined;
  useEffect(() => {
    if (to) router.replace(to);
  }, [to, router]);
  return <main><DataGate><PageSkeleton /></DataGate></main>;
}
