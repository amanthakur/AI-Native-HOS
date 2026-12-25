"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar, Breadcrumbs, Button, Dialog, DialogContent, Icon, KeybindingHint, Lozenge, MenuItem, MenuSection, NotificationList, Popup, Select, SidebarTrigger, ThemeToggle, Tooltip, toast, type NotificationItem } from "neev";
import { building } from "neev/icons";
import { PlacePicker } from "@/components/auth/place-picker";
import { useList, useNotices, useSettings } from "@/hooks/use-data";
import { useGo } from "@/hooks/use-session";
import { api, audit } from "@/lib/api";
import { placesOf, signOut } from "@/lib/auth";
import { addDays, today } from "@/lib/utils/dates";
import { fmtStamp, fmtTime, fmtWeekday } from "@/lib/utils/format";
import { switchPlace, useSessionStore, type Session } from "@/store/session";
import { AssistantMark } from "@/components/assistant/mark";
import { useOnAskPage } from "@/hooks/use-assistant";
import { useAssistant, useTurns } from "@/store/assistant";
import { GlobalSearch } from "./global-search";
import { crumbsFor } from "./crumbs";

export function TopLine({ session }: { session: Session }) {
  const router = useRouter();
  const pathname = usePathname();
  const [searching, setSearching] = useState(false);
  const [switching, setSwitching] = useState(false);
  const crumbs = crumbsFor(pathname);
  const places = placesOf(session.user);
  const inHospital = !["super_admin", "patient"].includes(session.base);
  return (
    <header className="topline">
      <SidebarTrigger />
      <div className="topline__crumbs">
        <Breadcrumbs items={crumbs.map((c, i) => (c.href && i < crumbs.length - 1 ? { label: c.label, onClick: () => router.push(c.href!) } : { label: c.label }))} />
      </div>
      <Tooltip content="Every name, number and record here is made up. Demo sign-in is not real security.">
        <span tabIndex={0}><Lozenge tone="warning">Demo</Lozenge></span>
      </Tooltip>
      <AskButton />
      <button type="button" className="topline__search" onClick={() => setSearching(true)}>
        <Icon name="search" />
        <span>Search or ask</span>
        <KeybindingHint keys="Mod+K" size="sm" />
      </button>
      <Button className="topline__search-icon" variant="ghost" size="icon" icon="search" aria-label="Search" onClick={() => setSearching(true)} />
      {inHospital && places.length > 1 && <HospitalButton onOpen={() => setSwitching(true)} />}
      {inHospital && <BranchSelect className="topline__branch" session={session} />}
      {session.base !== "super_admin" && <Notifications session={session} />}
      <Account session={session} onSwitch={places.length > 1 ? () => setSwitching(true) : undefined} />
      <GlobalSearch open={searching} onOpenChange={setSearching} session={session} />
      <Dialog open={switching} onOpenChange={setSwitching}>
        {switching && (
          <DialogContent size="sm" title="Switch hospital or branch" description="Only the places you are assigned to.">
            <PlacePicker user={session.user} start={{ hospitalId: session.hospitalId, branchId: session.branchId }} submitLabel="Switch" onPick={(hospitalId, branchId) => {
              setSwitching(false);
              if (hospitalId !== session.hospitalId) {
                router.push(session.home);
                void audit("Switched hospital", hospitalId, "Access");
              }
              switchPlace(hospitalId, branchId);
              toast.success("Switched", { description: places.find((p) => p.hospital.id === hospitalId)?.hospital.name });
            }} />
          </DialogContent>
        )}
      </Dialog>
    </header>
  );
}

function AskButton() {
  const { open, setOpen } = useAssistant();
  const turns = useTurns();
  if (useOnAskPage()) return null;
  return (
    <Tooltip content="Assistant, Ctrl or ⌘ and J">
      <button type="button" className="ask-button" aria-expanded={open} aria-label="Assistant" onClick={() => setOpen(!open)}><AssistantMark size={24} busy={turns.at(-1)?.done === false} /><span>Ask</span></button>
    </Tooltip>
  );
}

function HospitalButton({ onOpen }: { onOpen: () => void }) {
  const { name } = useSettings().hospital;
  return <Button className="topline__hospital" icon={building} iconEnd="chevron-down" onClick={onOpen} aria-label={`Hospital: ${name}. Switch`}>{name}</Button>;
}

export function BranchSelect({ className, session }: { className?: string; session: Session }) {
  const branches = useList("branches");
  const setBranch = useSessionStore((s) => s.setBranch);
  return (
    <Select className={className} aria-label="Branch" value={branches.length > 1 ? session.branchId : branches[0]?.id} onChange={(e) => setBranch(e.target.value)} disabled={branches.length < 2}>
      {branches.length > 1 && <option value="all">All my branches</option>}
      {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
    </Select>
  );
}

/** The hospital's notices, or this person's own reminders when they only see some records. */
function useBell(session: Session, close: () => void): { items: NotificationItem[]; read: (id: string) => void } {
  const go = useGo();
  const notices = useNotices();
  const visits = useList("appointments");
  const tasks = useList("clinicalTasks");
  const open = (...to: Parameters<typeof go>) => () => { close(); go(...to); };
  if (session.base === "patient")
    return { read: () => {}, items: visits.filter((a) => a.date >= today() && a.date <= addDays(today(), 7) && (a.status === "Confirmed" || a.status === "Pending")).map((a) => ({ id: a.id, icon: "calendar", tone: "info", unread: true, title: `Visit on ${fmtWeekday(a.date)}`, body: `${fmtTime(a.time)}. Reference ${a.id}.`, time: "Reminder", onClick: open("portal-appointments") })) };
  if (session.base === "doctor" || session.base === "nurse")
    return { read: () => {}, items: tasks.filter((t) => !t.done && [session.user.doctorId, session.user.staffId].includes(t.assigneeId)).map((t) => ({ id: t.id, icon: "check-circle", tone: t.priority === "Urgent" ? "warning" : "neutral", unread: t.priority === "Urgent", title: t.title, body: `Due ${fmtStamp(t.dueAt)}`, time: "Task", onClick: open("clinical-tasks") })) };
  return {
    read: (id) => void api.notifications.update(id, { unread: false }),
    items: notices.map((n) => ({ id: n.id, title: n.title, body: n.body, time: fmtStamp(n.at), unread: n.unread, tone: n.tone, icon: n.tone === "danger" ? "alert-circle" : n.tone === "warning" ? "alert" : "bell", onClick: open(n.link.screen, n.link.params) })),
  };
}

function Bell({ session, close }: { session: Session; close: () => void }) {
  const { items, read } = useBell(session, close);
  return (
    <div className="w-[min(22rem,calc(100vw-3rem))]">
      <NotificationList items={items} onOpen={read} onMarkAllRead={() => items.filter((n) => n.unread).forEach((n) => read(n.id))} />
    </div>
  );
}

function Notifications({ session }: { session: Session }) {
  const unread = useBell(session, () => {}).items.filter((n) => n.unread).length;
  return (
    <Popup
      label="Notifications"
      placement={{ side: "bottom", align: "end" }}
      trigger={(p) => (
        <span className="bell">
          <Button {...p} variant="ghost" size="icon" icon="bell" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} />
          {unread > 0 && <span className="bell__dot" aria-hidden="true" />}
        </span>
      )}
    >
      {(close) => <Bell session={session} close={close} />}
    </Popup>
  );
}

function Account({ session, onSwitch }: { session: Session; onSwitch?: () => void }) {
  const router = useRouter();
  const go = useGo();
  const { user, base } = session;
  return (
    <Popup
      label="Your account"
      placement={{ side: "bottom", align: "end" }}
      trigger={(p) => (
        <button {...p} type="button" className="avatar-button" aria-label={`Account, ${user.name}, ${session.roleName}`}>
          <Avatar name={user.name.replace("Dr. ", "")} src={user.photo} size="sm" decorative />
          <span className="avatar-button__name">{user.name}</span>
          <Icon name="chevron-down" />
        </button>
      )}
    >
      {(close) => {
        const then = (run: () => void) => () => { close(); run(); };
        return (
          <div className="grid w-max min-w-64 max-w-full gap-3 py-1">
            <Link className="account__me" href={`/${session.area}/profile`} onClick={close}>
              <Avatar name={user.name.replace("Dr. ", "")} src={user.photo} size="lg" decorative />
              <span><strong>{user.name}</strong><small>{session.roleName}</small><em>View profile</em></span>
              <Icon name="chevron-right" />
            </Link>
            {base !== "super_admin" && base !== "patient" && <div className="px-2 min-[761px]:hidden"><BranchSelect session={session} /></div>}
            <div className="account__theme px-2 max-[359px]:px-0"><ThemeToggle showLabels /></div>
            <MenuSection>
              {onSwitch && <MenuItem icon="refresh" onClick={then(onSwitch)}>Switch hospital</MenuItem>}
              {session.can("settings.view") && <MenuItem icon="settings" onClick={then(() => go("settings"))}>Hospital settings</MenuItem>}
              <MenuItem icon="logout" onClick={then(() => { signOut(); router.push("/login"); })}>Sign out</MenuItem>
            </MenuSection>
          </div>
        );
      }}
    </Popup>
  );
}
