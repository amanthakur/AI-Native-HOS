"use client";

import type { ReactNode } from "react";
import { SidebarInset, SidebarLayout } from "neev";
import { GlobalPanels } from "./global-panels";
import { DataGate } from "./data-gate";
import { AppSidebar } from "./sidebar-nav";
import { TopLine } from "./top-line";
import { useDb } from "@/store/db";

export function AppShell({ children }: { children: ReactNode }) {
  const ready = useDb((s) => s.ready);
  return (
    <SidebarLayout>
      <a className="skip" href="#main">Skip to content</a>
      {ready && <AppSidebar />}
      <SidebarInset>
        {ready && <TopLine />}
        <main id="main" tabIndex={-1} className="outline-none">
          <DataGate>
            {children}
            <GlobalPanels />
          </DataGate>
        </main>
      </SidebarInset>
    </SidebarLayout>
  );
}
