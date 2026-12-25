"use client";

import type { ReactNode } from "react";
import { SectionMessage, SidebarInset, SidebarLayout } from "neev";
import { useSession } from "@/hooks/use-session";
import { useDb } from "@/store/db";
import { AssistantDock } from "@/components/assistant/panel";
import { useOnAskPage } from "@/hooks/use-assistant";
import { useAssistant } from "@/store/assistant";
import { TabBar } from "./tab-bar";
import { DataGate } from "./data-gate";
import { GlobalPanels } from "./global-panels";
import { AppSidebar } from "./sidebar-nav";
import { TopLine } from "./top-line";

export function AppShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const full = useOnAskPage();
  const docked = useAssistant((s) => s.open) && !full;
  return (
    <div className="app" data-docked={session && docked ? "" : undefined} data-ask={session && full ? "" : undefined}>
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
            {session && <AssistantDock key={`${session.user.id} ${session.hospitalId}`} />}
          </DataGate>
        </main>
      </SidebarInset>
    </SidebarLayout>
    {session && <TabBar session={session} />}
    </div>
  );
}

/** A message from Hospital OS, written in System Settings. */
function PlatformNotice() {
  const notice = useDb((s) => s.platformSettings.notice);
  return notice ? <div className="page pb-0"><SectionMessage tone="info" title="From Hospital OS">{notice}</SectionMessage></div> : null;
}
