import type { IconSource } from "neev";
import { agents, bed, building, calendarDays, chats, clipboardList, gauge, invoice, permission, pill, stethoscope, team, workflow } from "./nav-icons";

export type NavItem = { href: string; label: string; icon: IconSource; /** A live count beside the link. */ count?: "handoffs" | "approvals" | "stock" };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  { title: "Overview", items: [
    { href: "/dashboard", label: "Dashboard", icon: "grid" },
    { href: "/ai-command-centre", label: "AI Command Centre", icon: gauge, count: "approvals" },
  ] },
  { title: "Patient Operations", items: [
    { href: "/appointments", label: "Appointments", icon: clipboardList },
    { href: "/calendar", label: "Calendar", icon: calendarDays },
    { href: "/patients", label: "Patients", icon: "users" },
    { href: "/doctors", label: "Doctors", icon: stethoscope },
    { href: "/departments", label: "Departments", icon: bed },
  ] },
  { title: "AI Workforce", items: [
    { href: "/ai-receptionist", label: "AI Receptionist", icon: "spark" },
    { href: "/ai-agents", label: "AI Agents", icon: agents },
    { href: "/conversations", label: "Conversations", icon: chats, count: "handoffs" },
    { href: "/workflows", label: "Automation Workflows", icon: workflow },
  ] },
  { title: "Hospital Operations", items: [
    { href: "/inventory", label: "Pharmacy & Inventory", icon: pill, count: "stock" },
    { href: "/staff", label: "Staff Management", icon: team },
    { href: "/billing", label: "Billing & Payments", icon: "rupee" },
    { href: "/services", label: "Services & Procedures", icon: invoice },
  ] },
  { title: "Insights", items: [{ href: "/analytics", label: "Analytics & Reports", icon: "chart" }] },
  { title: "Administration", items: [
    { href: "/settings", label: "Hospital Settings", icon: "settings" },
    { href: "/settings/branches", label: "Branch Management", icon: building },
    { href: "/settings/roles", label: "Roles & Permissions", icon: permission },
    { href: "/settings/integrations", label: "Integrations", icon: "plug" },
  ] },
];

/** Settings pages that are not in the sidebar themselves. */
export const SETTINGS_PAGES: { id: string; label: string }[] = [
  { id: "hospital", label: "Hospital profile" }, { id: "branches", label: "Branches" }, { id: "departments", label: "Departments" }, { id: "appointments", label: "Appointments" },
  { id: "hours", label: "Working hours" }, { id: "notifications", label: "Notifications" }, { id: "roles", label: "Roles and permissions" }, { id: "whatsapp", label: "WhatsApp" },
  { id: "ai", label: "AI agents" }, { id: "billing", label: "Billing" }, { id: "integrations", label: "Integrations" },
];

const clean = (path: string) => path.replace(/\/$/, "") || "/";

/** The sidebar link for a path: the longest one that starts it. */
export function activeItem(pathname: string): NavItem | undefined {
  const path = clean(pathname);
  return NAV.flatMap((g) => g.items).filter((i) => path === i.href || path.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
}

export function crumbsFor(pathname: string): { label: string; href?: string }[] {
  const path = clean(pathname);
  const item = activeItem(path);
  if (!item) return [];
  const group = NAV.find((g) => g.items.includes(item))!;
  const crumbs: { label: string; href?: string }[] = [{ label: group.title }, { label: item.label, href: item.href }];
  if (path === item.href) return crumbs;
  const last = path.split("/").at(-1)!;
  const settings = item.href === "/settings" && SETTINGS_PAGES.find((p) => p.id === last);
  crumbs.push({ label: settings ? settings.label : last === "profile" ? "Profile" : "Details" });
  return crumbs;
}
