"use client";

import { useEffect } from "react";
import { Button, EmptyState, toast } from "neev";
import { useRouter } from "next/navigation";
import { useSession } from "@/hooks/use-session";
import { audit } from "@/lib/api";

/** What someone sees at an address their role may not open. The page behind it is never loaded. */
export function AccessDenied({ path }: { path?: string }) {
  const router = useRouter();
  const session = useSession();
  const home = session?.home ?? "/login";
  useEffect(() => {
    if (!path) return;
    toast.error("Access denied", { description: "Your role does not include that page." });
    // Only the page is written down, never the record in the address.
    void audit("Refused a page", path, "Access");
  }, [path]);
  return (
    <div className="page">
      <EmptyState
        icon="lock" headingLevel={2} title="You don’t have access to this page"
        description={session ? `You are signed in as ${session.user.name}, ${session.roleName}. If you need this page for your work, ask your administrator.` : "Sign in with an account that includes it."}
        action={<Button variant="primary" onClick={() => router.push(home)}>{session ? "Go to my dashboard" : "Sign in"}</Button>}
      />
    </div>
  );
}
