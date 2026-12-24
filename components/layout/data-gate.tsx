"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button, EmptyState } from "neev";
import { PageSkeleton } from "@/components/ui/layout";
import { loadAll } from "@/lib/api";
import { useDb } from "@/store/db";

/** Loads the data once, and says so plainly when it can't. */
export function DataGate({ children }: { children: ReactNode }) {
  const ready = useDb((s) => s.ready);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => loadAll().catch(() => setFailed(true)), []);
  useEffect(() => {
    if (!useDb.getState().ready) void load();
  }, [load]);

  if (ready) return children;
  if (failed)
    return (
      <div className="page">
        <EmptyState icon="cloud" title="The hospital’s data could not be loaded" description="Check the connection, then try again. Nothing was changed." action={<Button variant="primary" onClick={() => { setFailed(false); void load(); }}>Try again</Button>} />
      </div>
    );
  return <PageSkeleton />;
}
