"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CounterLabel, Sidebar, SidebarFooter, SidebarGroupLabel, SidebarHeader, SidebarItem, SidebarNav, SidebarTrigger } from "neev";
import { Fragment } from "react";
import { useBranchList, useList } from "@/hooks/use-data";
import { stockStatus } from "@/lib/inventory";
import { AREAS, mayOpen, type Route } from "@/lib/routes/registry";
import type { Session } from "@/store/session";
import { AgentsAtWork } from "@/components/ai/agents-at-work";
import { BrandMark } from "./brand";
import { currentRoute } from "./crumbs";

const WORDS: Record<NonNullable<Route["count"]>, string> = { handoffs: "conversations need a person", approvals: "actions need approval", stock: "products are low", refunds: "refunds need a decision", requests: "stock requests are waiting" };

/** The links of this person's area, without the ones they may not open. */
export function AppSidebar({ session }: { session: Session }) {
  const active = currentRoute(usePathname(), true);
  const conversations = useBranchList("conversations");
  const activities = useBranchList("activities");
  const products = useList("products");
  const refunds = useBranchList("refunds");
  const requests = useList("stockRequests");
  const counts = {
    handoffs: conversations.filter((c) => c.status === "Human handoff").length,
    approvals: activities.filter((a) => a.approval === "Pending").length,
    stock: products.filter((p) => stockStatus(p) !== "In stock").length,
    refunds: refunds.filter((r) => r.status === "Requested").length,
    requests: requests.filter((r) => r.status === "Pending").length,
  };
  return (
    <Sidebar label="Hospital OS">
      <SidebarHeader>
        <Link className="brand" href={session.home} aria-label="Hospital OS, dashboard">
          <BrandMark />
          <span className="nv-sidebar__hide-on-rail">Hospital OS</span>
        </Link>
        <SidebarTrigger />
      </SidebarHeader>
      <SidebarNav>
        {AREAS[session.area].map((g) => {
          const links = g.routes.filter((r) => r.icon && mayOpen(r, session.base, session.can));
          if (!links.length) return null;
          return (
            <Fragment key={g.title}>
              <SidebarGroupLabel>{g.title}</SidebarGroupLabel>
              {links.map((r) => (
                <SidebarItem key={r.path} as={Link} href={`/${session.area}/${r.path}`} icon={r.icon} active={active?.path === r.path} end={r.count && counts[r.count] > 0 ? <CounterLabel count={counts[r.count]} label={WORDS[r.count]} /> : undefined}>
                  {r.title}
                </SidebarItem>
              ))}
            </Fragment>
          );
        })}
      </SidebarNav>
      {session.can("ai.view") && session.can("dashboard.view") && <SidebarFooter><AgentsAtWork /></SidebarFooter>}
    </Sidebar>
  );
}
