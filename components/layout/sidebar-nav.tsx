"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CounterLabel, Sidebar, SidebarGroupLabel, SidebarHeader, SidebarItem, SidebarNav, SidebarTrigger } from "neev";
import { Fragment } from "react";
import { useBranchList } from "@/hooks/use-data";
import { stockStatus } from "@/lib/inventory";
import { useList } from "@/hooks/use-data";
import { BrandMark } from "./brand";
import { NAV, activeItem } from "./nav";

export function AppSidebar() {
  const active = activeItem(usePathname());
  const conversations = useBranchList("conversations");
  const activities = useBranchList("activities");
  const products = useList("products");
  const counts = {
    handoffs: conversations.filter((c) => c.status === "Human handoff").length,
    approvals: activities.filter((a) => a.approval === "Pending").length,
    stock: products.filter((p) => stockStatus(p) !== "In stock").length,
  };
  const words = { handoffs: "conversations need a person", approvals: "actions need approval", stock: "products are low" };
  return (
    <Sidebar label="Hospital OS">
      <SidebarHeader>
        <Link className="brand" href="/dashboard" aria-label="Hospital OS, dashboard">
          <BrandMark />
          <span className="nv-sidebar__hide-on-rail">Hospital OS</span>
        </Link>
        <SidebarTrigger />
      </SidebarHeader>
      <SidebarNav>
        {NAV.map((g) => (
          <Fragment key={g.title}>
            <SidebarGroupLabel>{g.title}</SidebarGroupLabel>
            {g.items.map((i) => (
              <SidebarItem key={i.href} as={Link} href={i.href} icon={i.icon} active={active === i} end={i.count && counts[i.count] > 0 ? <CounterLabel count={counts[i.count]} label={words[i.count]} /> : undefined}>
                {i.label}
              </SidebarItem>
            ))}
          </Fragment>
        ))}
      </SidebarNav>
    </Sidebar>
  );
}
