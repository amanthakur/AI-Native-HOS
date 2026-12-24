"use client";

import type { ReactNode } from "react";
import { SectionMessage, SidebarInset, SidebarLayout } from "neev";
import { useSession } from "@/hooks/use-session";
import { useDb } from "@/store/db";
import { DataGate } from "./data-gate";
import { GlobalPanels } from "./global-panels";
import { AppSidebar } from "./sidebar-nav";
import { TopLine } from "./top-line";

export function AppShell({ children }: { children: ReactNode }) {
  const session = useSession();
  return (
    <SidebarLayout>
      <a className="skip" href="#main">Skip to content</a>
      {session && <AppSidebar session={session} />}
      <SidebarInset>
        {session && <TopLine session={session} />}
        <main id="main" tabIndex={-1} className="outline-none">
          <DataGate>
            <PlatformNotice />
            {children}
            {session && <GlobalPanels />}
          </DataGate>
        </main>
      </SidebarInset>
    </SidebarLayout>
  );
}

/** A message from Hospital OS, written in System Settings. */
function PlatformNotice() {
  const notice = useDb((s) => s.platformSettings.notice);
  return notice ? <div className="page pb-0"><SectionMessage tone="info" title="From Hospital OS">{notice}</SectionMessage></div> : null;
}
