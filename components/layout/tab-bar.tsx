"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "neev";
import { mayOpen, routesOf, type ScreenId } from "@/lib/routes/registry";
import type { Session } from "@/store/session";
import { currentRoute } from "./crumbs";

/** Ask, and the four pages each role opens most, under the thumb. The sidebar has the rest. */
const FIRST: Partial<Record<Session["area"], ScreenId[]>> = {
  hospital: ["ask", "owner-dashboard", "operations-dashboard", "appointments", "patients", "conversations"], reception: ["ask", "reception-dashboard", "appointments", "patients", "conversations"],
  patient: ["ask", "portal-dashboard", "portal-book", "portal-appointments", "portal-messages"], doctor: ["ask", "doctor-dashboard", "appointments", "patients", "clinical-tasks"], nurse: ["ask", "nurse-dashboard", "patients", "vitals", "clinical-tasks"],
};
const SHORT: Partial<Record<ScreenId, string>> = { "portal-book": "Book", "portal-appointments": "Visits", "portal-messages": "Messages", appointments: "Visits", patients: "Patients", "clinical-tasks": "Tasks", conversations: "Chats", products: "Products", batches: "Expiry", movements: "Movements", tenants: "Hospitals", subscriptions: "Plans", "platform-users": "Users", "stock-levels": "Stock" };

export function TabBar({ session }: { session: Session }) {
  const active = currentRoute(usePathname(), true);
  const open = routesOf(session.area).filter((r) => r.icon && mayOpen(r, session.base, session.can));
  const wanted = FIRST[session.area];
  const tabs = (wanted ? open.filter((r) => wanted.includes(r.screen)) : open).slice(0, 5);
  return (
    <nav className="tabbar" aria-label="Main pages">
      {tabs.map((r) => <Link key={r.path} href={`/${session.area}/${r.path}`} aria-current={active?.path === r.path ? "page" : undefined}><Icon name={r.icon!} /><span>{r.path === "dashboard" || r.path === "operations" ? "Home" : SHORT[r.screen] ?? r.title}</span></Link>)}
    </nav>
  );
}
