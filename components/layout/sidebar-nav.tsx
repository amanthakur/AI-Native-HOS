"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CounterLabel, Sidebar, SidebarFooter, SidebarGroupLabel, SidebarHeader, SidebarItem, SidebarNav, SidebarTrigger } from "neev";
import { Fragment } from "react";
import { useBranchList, useList } from "@/hooks/use-data";
import { stockStatus } from "@/lib/inventory";
import { AREAS, mayOpen, type Route } from "@/lib/routes/registry";
import type { Session } from "@/store/session";
import { useOnAskPage } from "@/hooks/use-assistant";
import { useAssistant } from "@/store/assistant";
import { AgentsAtWork } from "@/components/ai/agents-at-work";
import { BrandMark } from "./brand";
import { PlaceCard } from "./place-card";
import { currentRoute } from "./crumbs";

const WORDS: Record<NonNullable<Route["count"]>, string> = { handoffs: "conversations need a person", approvals: "actions need approval", stock: "products are low", refunds: "refunds need a decision", requests: "stock requests are waiting" };

/** The links of this person's area, without the ones they may not open. */
export function AppSidebar({ session }: { session: Session }) {
  const active = currentRoute(usePathname(), true);
  const start = useAssistant((s) => s.start);
  const chatting = useAssistant((s) => s.current !== null);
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
        <Link className="brand" href={session.home} aria-label="Hospital OS, start page">
          <BrandMark />
          <span className="nv-sidebar__hide-on-rail">Hospital OS</span>
        </Link>
        <SidebarTrigger />
      </SidebarHeader>
      {session.base !== "super_admin" && <PlaceCard session={session} />}
      <SidebarNav>
        <RecentChats home={`/${session.area}/ask`} />
        {AREAS[session.area].map((g) => {
          const links = g.routes.filter((r) => r.icon && mayOpen(r, session.base, session.can));
          if (!links.length) return null;
          return (
            <Fragment key={g.title}>
              <SidebarGroupLabel>{g.title}</SidebarGroupLabel>
              {links.map((r) => (
                <SidebarItem key={r.path} as={Link} href={`/${session.area}/${r.path}`} icon={r.icon} active={active?.path === r.path && !(r.screen === "ask" && chatting)} onClick={r.screen === "ask" ? start : undefined} end={r.count && counts[r.count] > 0 ? <CounterLabel count={counts[r.count]} label={WORDS[r.count]} tone="accent" /> : undefined}>
                  {r.short ?? r.title}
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

/** Chats of this visit. They are kept in memory only, so signing out or reloading clears them. */
function RecentChats({ home }: { home: string }) {
  const { chats, current, pick } = useAssistant();
  const router = useRouter();
  const full = useOnAskPage();
  if (!chats.length) return null;
  const open = (e: { preventDefault: () => void }, id: number) => { e.preventDefault(); pick(id); router.push(home); };
  return (
    <>
      <SidebarGroupLabel>Chats</SidebarGroupLabel>
      {chats.slice(0, 5).map((c) => <SidebarItem key={c.id} className="recent" href={home} icon="chat" active={full && c.id === current} onClick={(e) => open(e, c.id)}>{c.title}</SidebarItem>)}
    </>
  );
}
