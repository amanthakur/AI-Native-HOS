"use client";

import type { ReactNode } from "react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, SearchField, Select, type IconSource } from "neev";

/** Search and filters above a list. `onClear` shows a button once a filter is on. */
export function Toolbar({ search, onSearch, placeholder, children, onClear }: { search: string; onSearch: (v: string) => void; placeholder: string; children?: ReactNode; onClear?: () => void }) {
  return (
    <div className="toolbar" role="search">
      <SearchField className="toolbar__search" value={search} onChange={onSearch} label={placeholder} placeholder={placeholder} />
      {children}
      {onClear && <Button variant="ghost" onClick={onClear}>Clear filters</Button>}
    </div>
  );
}

export type Option = string | { value: string; label: string };

/** A filter with an "all" choice first. An empty value means no filter. */
export function FilterSelect({ label, all, value, onChange, options }: { label: string; all: string; value: string; onChange: (v: string) => void; options: readonly Option[] }) {
  return (
    <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all}</option>
      {options.map((o) => (typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </Select>
  );
}

export type RowAction = { label: string; icon?: IconSource; onSelect: () => void; danger?: boolean; disabled?: boolean; /** False leaves the action out: the person has no permission for it. */ allow?: boolean } | "-";

/** The ••• menu at the end of a row. Nothing shows when the person may do none of it. */
export function RowMenu({ label, actions }: { label: string; actions: RowAction[] }) {
  const shown = actions.filter((a) => a === "-" || a.allow !== false).filter((a, i, list) => a !== "-" || (i > 0 && i < list.length - 1));
  if (!shown.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger variant="ghost" size="icon-sm" icon="more" aria-label={label} />
      <DropdownMenuContent align="end">
        {shown.map((a, i) => (a === "-" ? <DropdownMenuSeparator key={i} /> : <DropdownMenuItem key={a.label} icon={a.icon} tone={a.danger ? "danger" : "default"} disabled={a.disabled} onSelect={a.onSelect}>{a.label}</DropdownMenuItem>))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** True when any of the texts holds every word typed. */
export function matches(query: string, ...texts: (string | undefined)[]) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const all = texts.join(" ").toLowerCase();
  const digits = all.replace(/\D/g, "");
  return words.every((w) => all.includes(w)) || (/^[\d\s+]+$/.test(query) && digits.includes(query.replace(/\D/g, "")));
}
