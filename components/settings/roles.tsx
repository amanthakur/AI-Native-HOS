"use client";

import { useState } from "react";
import { Button, Checkbox, Icon, Lozenge, SectionMessage, SegmentedControl, Table, toast, useConfirm } from "neev";
import { FormDialog, SelectField, TextField, toOptions } from "@/components/ui/form";
import { Section } from "@/components/ui/layout";
import { useList } from "@/hooks/use-data";
import { useCan } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { grantable, HOSPITAL_PERMISSIONS, PERMISSION_GROUPS, PLATFORM_PERMISSIONS, type Permission } from "@/lib/permissions/permissions";
import { HOSPITAL_ROLES, roleOf, type BaseRole } from "@/lib/permissions/roles";
import { plural } from "@/lib/utils/format";
import { roleSchema } from "@/lib/validations";

type Row = { id: string; name: string; description: string; base: BaseRole; permissions: Permission[]; custom: boolean };
/** The patient portal is not a job at the hospital, so its role is not in the matrix. */
const BUILT_IN: Row[] = HOSPITAL_ROLES.filter((r) => r.id !== "patient").map((r) => ({ ...r, base: r.id, custom: false }));

export function RoleSettings() {
  const manage = useCan()("users.assign_roles");
  const custom = useList("roles");
  const users = useList("users");
  const roles: Row[] = [...BUILT_IN, ...custom.map((r) => ({ ...r, custom: true }))];
  const [view, setView] = useState("matrix");
  const [id, setId] = useState<string>("receptionist");
  const [adding, setAdding] = useState<BaseRole | null>(null);
  const [confirm, dialog] = useConfirm();
  const role = roles.find((r) => r.id === id) ?? roles[0];
  const people = (r: Row) => users.filter((u) => (r.custom ? u.customRoleId === r.id : u.roleId === r.id && !u.customRoleId)).length;
  const set = (p: Permission, on: boolean) => void api.roles.update(role.id, { permissions: on ? [...role.permissions, p] : role.permissions.filter((x) => x !== p) });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl label="Show" value={view} onValueChange={setView} options={[{ value: "matrix", label: "Permission matrix" }, { value: "role", label: "One role" }]} />
        {manage && <Button icon="plus" onClick={() => setAdding("receptionist")}>New custom role</Button>}
      </div>
      {view === "matrix" ? <Matrix roles={roles} onPick={(r) => { setId(r); setView("role"); }} /> : (
        <div className="grid gap-8 xl:grid-cols-[15rem_minmax(0,1fr)]">
          <ul className="m-0 grid content-start list-none gap-1 p-0">
            {roles.map((r) => (
              <li key={r.id}><button type="button" aria-pressed={r.id === role.id} onClick={() => setId(r.id)} className={`grid w-full cursor-pointer rounded-md border-0 px-3 py-2 text-start text-ink ${r.id === role.id ? "bg-[var(--nv-selected)]" : "bg-transparent hover:bg-[var(--nv-hover)]"}`}><span className="font-medium">{r.name}</span><small className="quiet">{r.custom ? "Custom, " : ""}{plural(people(r), "person", "people")}</small></button></li>
            ))}
          </ul>
          <Section title={role.name} description={role.description} action={manage && (role.custom ? <Button size="sm" variant="ghost" onClick={async () => {
            if (people(role)) return void toast.warning(`${plural(people(role), "person has", "people have")} this role`, { description: "Give them another role first." });
            if (await confirm({ title: `Delete the ${role.name} role?`, confirmLabel: "Delete role", tone: "danger" })) { await api.roles.remove(role.id); setId("receptionist"); toast(`Deleted ${role.name}`); }
          }}>Delete role</Button> : <Button size="sm" onClick={() => setAdding(role.base)}>Copy to customise</Button>)}>
            {!role.custom && <SectionMessage tone="info" title="Built-in roles do not change">Copy this one to make your own version of it.</SectionMessage>}
            {role.custom && <p className="quiet m-0">Uses the {roleOf(role.base).name} sidebar, dashboard and record limits. Changes save at once and apply to everyone with this role.</p>}
            <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
              {PERMISSION_GROUPS.map((g) => (
                <fieldset key={g.title} disabled={!manage || !role.custom} className="m-0 grid content-start gap-2 border-0 p-0">
                  <legend className="mb-1.5 p-0 font-medium">{g.title}</legend>
                  {g.items.map(([p, label]) => <Checkbox key={p} label={label} disabled={!manage || !role.custom} checked={role.permissions.includes(p)} onChange={(e) => set(p, e.target.checked)} />)}
                </fieldset>
              ))}
            </div>
          </Section>
        </div>
      )}
      <Section title="Protected platform permissions" description="Only Hospital OS staff can hold these. No hospital role can include them.">
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">{PLATFORM_PERMISSIONS.map(([p, label]) => <li key={p}><Lozenge><Icon name="lock" /> {label}</Lozenge></li>)}</ul>
      </Section>
      <p className="quiet m-0">The app hides what a role cannot use. That helps people, but it is not security: a real server must check every request.</p>
      {adding && <NewRole from={adding} onClose={() => setAdding(null)} onSaved={(r) => { setId(r); setView("role"); }} />}
      {dialog}
    </>
  );
}

function Matrix({ roles, onPick }: { roles: Row[]; onPick: (id: string) => void }) {
  return (
    <Table label="Permission matrix" className="matrix">
      <thead><tr><th scope="col">Permission</th>{roles.map((r) => <th key={r.id} scope="col"><button type="button" className="records__open hover:text-accent" onClick={() => onPick(r.id)}>{r.name.replace("Hospital ", "")}</button></th>)}</tr></thead>
      {PERMISSION_GROUPS.map((g) => (
        <tbody key={g.title}>
          <tr><th scope="rowgroup" colSpan={roles.length + 1} className="matrix__group">{g.title}</th></tr>
          {g.items.map(([p, label]) => <tr key={p}><td>{label}</td>{roles.map((r) => <td key={r.id}>{r.permissions.includes(p) ? <Icon name="check" className="text-success" label="Yes" /> : <span className="text-ink-3" aria-label="No">–</span>}</td>)}</tr>)}
        </tbody>
      ))}
    </Table>
  );
}

function NewRole({ from, onClose, onSaved }: { from: BaseRole; onClose: () => void; onSaved: (id: string) => void }) {
  return (
    <FormDialog open onClose={onClose} size="md" title="New custom role" schema={roleSchema} submitLabel="Create role" defaults={{ name: "", description: "", base: from as string }}
      onSubmit={async (v) => {
        const base = v.base as BaseRole;
        const saved = await api.roles.create({ name: v.name, description: v.description, base, permissions: grantable(roleOf(base).permissions).filter((p) => (HOSPITAL_PERMISSIONS as Permission[]).includes(p)) });
        onSaved(saved.id);
        toast.success(`Created ${saved.name}`, { description: "Now choose its permissions." });
      }}>
      <TextField name="name" label="Name" placeholder="Night receptionist" />
      <TextField name="description" label="What it is for" />
      <SelectField name="base" label="Start from" options={toOptions(BUILT_IN)} description="Sets the sidebar, the dashboard and which records they see." />
    </FormDialog>
  );
}
