"use client";

import { useState } from "react";
import { Button, Icon } from "neev";
import { building } from "neev/icons";
import { HospitalLogo } from "@/components/layout/hospital-logo";
import { placesOf } from "@/lib/auth";
import type { AppUser } from "@/types";

/** Hospital first, then branch. Lists only what the person is assigned to. */
export function PlacePicker({ user, start, submitLabel, busy, onPick }: { user: AppUser; start?: { hospitalId: string; branchId: string }; submitLabel: string; busy?: boolean; onPick: (hospitalId: string, branchId: string) => void }) {
  const places = placesOf(user);
  const [hospitalId, setHospital] = useState(start?.hospitalId ?? places[0]?.hospital.id ?? "");
  const [branchId, setBranch] = useState(start?.branchId ?? "all");
  const branches = places.find((p) => p.hospital.id === hospitalId)?.branches ?? [];
  const choices = [...(branches.length > 1 ? [{ id: "all", name: "All my branches", city: `${branches.length} branches together` }] : []), ...branches];
  const current = choices.some((c) => c.id === branchId) ? branchId : choices[0]?.id ?? "all";
  return (
    <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); onPick(hospitalId, current); }}>
      {places.length > 1 && <Choices legend="Hospital" name="hospital" value={hospitalId} onChange={(id) => { setHospital(id); setBranch("all"); }} options={places.map((p) => ({ id: p.hospital.id, name: p.hospital.name, detail: p.hospital.city, logo: true }))} />}
      <Choices legend="Branch" name="branch" value={current} onChange={setBranch} options={choices.map((c) => ({ id: c.id, name: c.name, detail: c.city }))} />
      <Button type="submit" variant="primary" loading={busy}>{submitLabel}</Button>
    </form>
  );
}

function Choices({ legend, name, value, onChange, options }: { legend: string; name: string; value: string; onChange: (id: string) => void; options: { id: string; name: string; detail: string; logo?: boolean }[] }) {
  return (
    <fieldset className="m-0 grid gap-2 border-0 p-0">
      <legend className="mb-2 p-0 font-medium">{legend}</legend>
      {options.map((o) => (
        <label key={o.id} className="choice">
          <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} />
          {o.logo ? <HospitalLogo id={o.id} size={32} /> : <Icon name={o.id === "all" ? "grid" : building} className="text-ink-3" />}
          <span className="grid min-w-0"><strong>{o.name}</strong><small>{o.detail}</small></span>
        </label>
      ))}
    </fieldset>
  );
}
