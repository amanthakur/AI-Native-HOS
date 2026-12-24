"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar, Breadcrumbs, Button, Icon, KeybindingHint, Lozenge, MenuItem, MenuSection, NotificationList, Popup, Select, SidebarTrigger, ThemeToggle, Tooltip } from "neev";
import { useList } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { fmtStamp } from "@/lib/utils/format";
import { ME, useUi } from "@/store/ui";
import { GlobalSearch } from "./global-search";
import { crumbsFor } from "./nav";

export function TopLine() {
  const router = useRouter();
  const pathname = usePathname();
  const [searching, setSearching] = useState(false);
  const crumbs = crumbsFor(pathname);
  return (
    <header className="topline">
      <SidebarTrigger />
      <div className="topline__crumbs">
        <Breadcrumbs items={crumbs.map((c, i) => (c.href && i < crumbs.length - 1 ? { label: c.label, onClick: () => router.push(c.href!) } : { label: c.label }))} />
      </div>
      <Tooltip content="Every name, number and record here is made up.">
        <span tabIndex={0}><Lozenge tone="warning">Demo</Lozenge></span>
      </Tooltip>
      <button type="button" className="topline__search" onClick={() => setSearching(true)}>
        <Icon name="search" />
        <span>Search</span>
        <KeybindingHint keys="Mod+K" size="sm" />
      </button>
      <Button className="topline__search-icon" variant="ghost" size="icon" icon="search" aria-label="Search" onClick={() => setSearching(true)} />
      <BranchSelect className="topline__branch" />
      <Notifications />
      <Account />
      <GlobalSearch open={searching} onOpenChange={setSearching} />
    </header>
  );
}

export function BranchSelect({ className }: { className?: string }) {
  const branches = useList("branches");
  const { branchId, setBranch } = useUi();
  return (
    <Select className={className} aria-label="Branch" value={branchId} onChange={(e) => setBranch(e.target.value)}>
      <option value="all">All branches</option>
      {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
    </Select>
  );
}

function Notifications() {
  const router = useRouter();
  const items = useList("notifications");
  const unread = items.filter((n) => n.unread);
  const read = (id: string) => void api.notifications.update(id, { unread: false });
  return (
    <Popup
      label="Notifications"
      placement={{ side: "bottom", align: "end" }}
      trigger={(p) => (
        <span className="bell">
          <Button {...p} variant="ghost" size="icon" icon="bell" aria-label={unread.length ? `Notifications, ${unread.length} unread` : "Notifications"} />
          {unread.length > 0 && <span className="bell__dot" aria-hidden="true" />}
        </span>
      )}
    >
      {(close) => (
        <div className="w-[min(23rem,calc(100vw-2rem))]">
          <NotificationList
            items={items.map((n) => ({
              id: n.id, title: n.title, body: n.body, time: fmtStamp(n.at), unread: n.unread, tone: n.tone, icon: n.tone === "danger" ? "alert-circle" : n.tone === "warning" ? "alert" : "bell",
              onClick: () => { close(); router.push(n.href); },
            }))}
            onOpen={read}
            onMarkAllRead={() => unread.forEach((n) => read(n.id))}
          />
        </div>
      )}
    </Popup>
  );
}

function Account() {
  const router = useRouter();
  return (
    <Popup
      label="Your account"
      placement={{ side: "bottom", align: "end" }}
      trigger={(p) => <button {...p} type="button" className="avatar-button" aria-label={`Account, ${ME.name}`}><Avatar name={ME.name} size="sm" decorative /></button>}
    >
      {(close) => {
        const go = (href: string) => () => { close(); router.push(href); };
        return (
          <div className="grid w-64 gap-3 p-2">
            <div className="grid px-2 pt-1">
              <strong className="font-medium">{ME.name}</strong>
              <span className="text-sm text-ink-3">{ME.role}</span>
            </div>
            <div className="px-2 min-[761px]:hidden"><BranchSelect /></div>
            <div className="px-2"><ThemeToggle showLabels /></div>
            <MenuSection>
              <MenuItem icon="settings" onClick={go("/settings")}>Hospital settings</MenuItem>
              <MenuItem icon="bell" onClick={go("/settings/notifications")}>Notification settings</MenuItem>
              <MenuItem icon="logout" onClick={go("/login")}>Sign out</MenuItem>
            </MenuSection>
          </div>
        );
      }}
    </Popup>
  );
}
