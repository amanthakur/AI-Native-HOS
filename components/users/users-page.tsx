"use client";

import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Button, Checkbox, Drawer, EmptyState, Lozenge, SectionMessage, toast, useConfirm } from "neev";
import { ChipsField, FormDialog, FormGrid, PhoneField, PickerField, SelectField, TextField, toOptions } from "@/components/ui/form";
import { Facts, Kpis, Page, Person, Section } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect, matches, RowMenu, Toolbar, type RowAction } from "@/components/ui/toolbar";
import { useList, useLookup } from "@/hooks/use-data";
import { useCan, useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { grantable, PERMISSION_GROUPS, type Permission } from "@/lib/permissions/permissions";
import { HOSPITAL_ROLES, ROLES, roleOf, type BaseRole } from "@/lib/permissions/roles";
import { saveUser } from "@/lib/services/people";
import { fmtDateTime, num, plural } from "@/lib/utils/format";
import { userSchema } from "@/lib/validations";
import { useDb } from "@/store/db";
import type { AppUser } from "@/types";

/** One page for both jobs: an owner manages their hospital's people, Hospital OS staff manage every account. */
export function UsersPage() {
  const session = useSession()!;
  const can = useCan();
  const platform = session.base === "super_admin";
  const users = useList("users");
  const tenants = useDb((s) => s.tenants);
  const allBranches = useDb((s) => s.branches);
  const department = useLookup("departments");
  const customRoles = useDb((s) => s.roles);
  const [query, setQuery] = useState("");
  const [f, setF] = useState({ role: "", status: "", hospital: "" });
  const [editing, setEditing] = useState<AppUser | "new" | null>(null);
  const [openId, setOpenId] = useState<string>();
  const [confirm, dialog] = useConfirm();
  const roleName = (u: AppUser) => customRoles.find((r) => r.id === u.customRoleId)?.name ?? roleOf(u.roleId).name;
  const hospitals = (u: AppUser) => tenants.filter((t) => u.hospitalIds.includes(t.id) && (platform || t.id === session.hospitalId)).map((t) => t.name).join(", ");
  const branches = (u: AppUser) => allBranches.filter((b) => u.branchIds.includes(b.id) && (platform || b.hospitalId === session.hospitalId)).map((b) => b.city).join(", ");
  const last = (u: AppUser) => u.logins.find((l) => l.ok)?.at ?? "";
  const rows = users.filter((u) => matches(query, u.name, u.email, u.phone) && (!f.role || u.roleId === f.role) && (!f.status || u.status === f.status) && (!f.hospital || u.hospitalIds.includes(f.hospital)));
  const edit = can("users.edit") || can("platform.manage_users");
  const add = can("users.create") || can("platform.manage_users");

  const setStatus = async (u: AppUser, status: AppUser["status"]) => {
    if (u.id === session.user.id) return void toast.warning("You can’t deactivate your own account");
    if (status === "Inactive" && !(await confirm({ title: `Deactivate ${u.name}?`, description: "They are signed out and cannot sign in. Their past work stays.", confirmLabel: "Deactivate", tone: "danger" }))) return;
    await api.users.update(u.id, { status });
    toast.success(`${u.name} is ${status.toLowerCase()}`);
  };
  const reset = async (u: AppUser) => {
    if (!(await confirm({ title: `Reset ${u.name}’s password?`, description: "They choose a new one the next time they sign in. No email is sent in the demo.", confirmLabel: "Reset password" }))) return;
    await api.users.update(u.id, { mustReset: true });
    toast.success("Password reset", { description: `${u.name} must choose a new one.` });
  };
  const actions = (u: AppUser): RowAction[] => [
    { label: "View account", icon: "eye", onSelect: () => setOpenId(u.id) },
    { label: "Edit", icon: "edit", allow: edit, onSelect: () => setEditing(u) },
    { label: "Accept invitation (demo)", icon: "check", allow: edit && u.status === "Invited", onSelect: () => void setStatus(u, "Active") },
    { label: "Send invitation again", icon: "mail", allow: edit && u.status === "Invited", onSelect: () => toast("Invitation noted", { description: "The demo sends no email." }) },
    { label: "Reset password", icon: "lock", allow: edit && u.status === "Active", onSelect: () => void reset(u) },
    "-",
    { label: "Activate", icon: "play", allow: edit && u.status === "Inactive", onSelect: () => void setStatus(u, "Active") },
    { label: "Deactivate", icon: "pause", danger: true, allow: edit && u.status !== "Inactive" && u.id !== session.user.id, onSelect: () => void setStatus(u, "Inactive") },
  ];
  const columns: Col<AppUser>[] = [
    { id: "name", header: "Name", sort: (u) => u.name, cell: (u) => <Person name={u.name} detail={u.email} /> },
    { id: "phone", header: "Mobile", hide: "lg", cell: (u) => <span className="num whitespace-nowrap">{u.phone}</span> },
    { id: "role", header: "Role", sort: roleName, cell: roleName },
    ...(platform || session.user.hospitalIds.length > 1 ? [{ id: "hospital", header: "Hospital", hide: "lg", sort: hospitals, cell: (u) => hospitals(u) || <span className="quiet">Platform</span> } satisfies Col<AppUser>] : []),
    { id: "branch", header: "Branch", hide: "lg", sort: branches, cell: (u) => branches(u) || <span className="quiet">None</span> },
    ...(platform ? [] : [{ id: "dep", header: "Department", hide: "lg", sort: (u) => department(u.departmentId)?.name ?? "", cell: (u) => department(u.departmentId)?.name ?? <span className="quiet">All</span> } satisfies Col<AppUser>]),
    { id: "status", header: "Status", sort: (u) => u.status, cell: (u) => <StatusBadge status={u.status} /> },
    { id: "last", header: "Last login", hide: "sm", sort: last, cell: (u) => (last(u) ? <span className="num">{fmtDateTime(last(u))}</span> : <span className="quiet">Never</span>) },
    { id: "actions", header: "Actions", quiet: true, align: "end", cell: (u) => <RowMenu label={`Actions for ${u.name}`} actions={actions(u)} /> },
  ];
  const current = users.find((u) => u.id === openId);
  const count = (s: AppUser["status"]) => users.filter((u) => u.status === s).length;
  return (
    <Page title={platform ? "Platform Users" : "User Management"} description={platform ? "Every account on Hospital OS. Hospitals manage their own people too." : "Who can sign in to this hospital, and what they can do."} actions={add && <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>Add user</Button>}>
      <Kpis items={[{ label: "Accounts", value: num(users.length) }, { label: "Active", value: num(count("Active")) }, { label: "Invited", value: num(count("Invited")), note: "Have not signed in yet" }, { label: "Deactivated", value: num(count("Inactive")) }]} />
      <div className="grid gap-4">
        <Toolbar search={query} onSearch={setQuery} placeholder="Search name, email or mobile" onClear={Object.values(f).some(Boolean) ? () => setF({ role: "", status: "", hospital: "" }) : undefined}>
          <FilterSelect label="Role" all="All roles" value={f.role} onChange={(role) => setF({ ...f, role })} options={toOptions(platform ? ROLES : HOSPITAL_ROLES)} />
          <FilterSelect label="Account status" all="Any status" value={f.status} onChange={(status) => setF({ ...f, status })} options={["Active", "Invited", "Inactive"]} />
          {platform && <FilterSelect label="Hospital" all="All hospitals" value={f.hospital} onChange={(hospital) => setF({ ...f, hospital })} options={toOptions(tenants)} />}
        </Toolbar>
        <RecordTable key={query + JSON.stringify(f)} label="Users" rows={rows} rowId={(u) => u.id} columns={columns} initialSort={{ id: "name" }} pageSize={15} onOpen={(u) => setOpenId(u.id)} />
      </div>
      {editing && <UserForm user={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {current && (
        <Drawer open onOpenChange={(o) => !o && setOpenId(undefined)} title={current.name} description={roleName(current)} footer={edit ? <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => { setOpenId(undefined); setEditing(current); }}>Edit</Button>{current.status === "Active" && <Button onClick={() => void reset(current)}>Reset password</Button>}</div> : undefined}>
          <div className="grid gap-6">
            <Facts items={[["Status", <StatusBadge key="s" status={current.status} />], ["Email", current.email], ["Mobile", current.phone], ["Hospital", hospitals(current) || "Platform"], ["Branches", branches(current)], ["Extra permissions", current.extraPermissions.length ? num(current.extraPermissions.length) : "None"]]} />
            {current.mustReset && <SectionMessage tone="info" title="Must choose a new password at the next sign-in" />}
            <Section title="Login activity">
              {current.logins.length ? <ul className="rows">{current.logins.slice(0, 10).map((l, i) => <li key={i}><span className="grid flex-1">{l.device}<small className="quiet">{fmtDateTime(l.at)}</small></span><Lozenge tone={l.ok ? "success" : "danger"}>{l.ok ? "Signed in" : "Wrong password"}</Lozenge></li>)}</ul> : <EmptyState icon="clock" title="Has not signed in yet" />}
            </Section>
          </div>
        </Drawer>
      )}
      {dialog}
    </Page>
  );
}

type Values = { roleId: string; hospitalId: string; branchIds: string[]; extra: string[] };
/** Which fields each role needs. The form shows only those. */
const NEEDS: Record<BaseRole, { branches?: boolean; department?: boolean; doctor?: boolean; staff?: boolean; patient?: boolean }> = {
  super_admin: {}, owner: { branches: true }, admin: { branches: true, staff: true }, doctor: { branches: true, doctor: true }, receptionist: { branches: true, staff: true }, pharmacist: { branches: true, staff: true },
  accountant: { branches: true, staff: true }, nurse: { branches: true, department: true, staff: true }, store_manager: { branches: true, staff: true }, patient: { patient: true },
};

function UserForm({ user: u, onClose }: { user?: AppUser; onClose: () => void }) {
  const session = useSession()!;
  const db = useDb();
  const platform = session.base === "super_admin";
  const mayAssign = platform || session.can("users.assign_roles");
  const custom = db.roles.filter((r) => r.hospitalId === session.hospitalId);
  const roles = platform ? toOptions(ROLES) : [...toOptions(HOSPITAL_ROLES), ...custom.map((r) => ({ value: r.id, label: `${r.name} (custom)` }))];
  return (
    <FormDialog
      open onClose={onClose} title={u ? `Edit ${u.name}` : "Add a user"} description={u ? undefined : "They get an invitation. The demo sends no email."} schema={userSchema} submitLabel={u ? "Save changes" : "Send invitation"}
      defaults={{ name: u?.name ?? "", email: u?.email ?? "", phone: u?.phone ?? "", roleId: u?.customRoleId ?? u?.roleId ?? "", hospitalId: u?.hospitalIds.find((h) => platform || h === session.hospitalId) ?? (platform ? "" : session.hospitalId), branchIds: u?.branchIds ?? [], departmentId: u?.departmentId ?? "", doctorId: u?.doctorId ?? "", staffId: u?.staffId ?? "", patientId: u?.patientId ?? "", extra: u?.extraPermissions ?? [] }}
      onSubmit={async (v) => {
        const made = db.roles.find((r) => r.id === v.roleId);
        const base = made?.base ?? (v.roleId as BaseRole);
        const need = NEEDS[base];
        if (base !== "super_admin" && !v.hospitalId) throw new Error("Choose a hospital.");
        if (need.branches && !v.branchIds.length) throw new Error("Choose at least one branch.");
        if (need.doctor && !v.doctorId) throw new Error("Choose the doctor profile this account belongs to.");
        if (need.patient && !v.patientId) throw new Error("Choose the patient record this account belongs to.");
        const elsewhere = u?.branchIds.filter((b) => db.branches.find((x) => x.id === b)?.hospitalId !== v.hospitalId) ?? [];
        const doctor = db.doctors.find((d) => d.id === v.doctorId);
        const patient = db.patients.find((p) => p.id === v.patientId);
        await saveUser({
          name: v.name, email: v.email, phone: v.phone, roleId: base, customRoleId: made?.id, extraPermissions: need.branches ? grantable(v.extra as Permission[]) : [],
          hospitalIds: base === "super_admin" ? [] : [...new Set([...(u?.hospitalIds ?? []), v.hospitalId])], branchIds: need.branches ? [...new Set([...elsewhere, ...v.branchIds])] : patient ? [patient.branchId] : [],
          departmentId: need.doctor ? doctor?.departmentId : need.department ? v.departmentId || undefined : undefined, doctorId: need.doctor ? v.doctorId : undefined, staffId: need.staff ? v.staffId || undefined : undefined, patientId: need.patient ? v.patientId : undefined,
        }, u);
        toast.success(u ? "Changes saved" : `Invited ${v.name}`, { description: u ? "They apply at once." : "The account opens once the invitation is accepted." });
      }}
    >
      <FormGrid>
        <TextField name="name" label="Full name" />
        <PhoneField name="phone" label="Mobile" />
        <TextField name="email" label="Email" type="email" wide />
        <SelectField name="roleId" label="Role" placeholder="Choose a role" options={roles} disabled={!mayAssign} wide />
      </FormGrid>
      <RoleFields platform={platform} mayAssign={mayAssign} />
    </FormDialog>
  );
}

function RoleFields({ platform, mayAssign }: { platform: boolean; mayAssign: boolean }) {
  const { control, setValue } = useFormContext<Values>();
  const [roleId, hospitalId, extra] = useWatch({ control, name: ["roleId", "hospitalId", "extra"] });
  const db = useDb();
  const made = db.roles.find((r) => r.id === roleId);
  const role = ROLES.find((r) => r.id === (made?.base ?? roleId));
  if (!role) return <p className="quiet m-0">Choose a role to see what else is needed.</p>;
  const need = NEEDS[role.id];
  const mine = <T extends { hospitalId: string }>(list: T[]) => list.filter((x) => x.hospitalId === hospitalId);
  const base = made?.permissions ?? role.permissions;
  const toggle = (p: Permission, on: boolean) => setValue("extra", on ? [...extra, p] : extra.filter((x) => x !== p), { shouldDirty: true });
  return (
    <>
      <p className="quiet m-0">{made?.description ?? role.description}</p>
      {role.id !== "super_admin" && (
        <FormGrid>
          {platform && <SelectField name="hospitalId" label="Hospital" placeholder="Choose" options={toOptions(db.tenants)} onPick={() => setValue("branchIds", [])} />}
          {need.branches && (hospitalId ? <ChipsField wide name="branchIds" label="Branches" options={mine(db.branches).map((b) => ({ value: b.id, label: b.name }))} /> : null)}
          {need.doctor && <SelectField name="doctorId" label="Doctor profile" placeholder="Choose" description="Decides whose patients they see." options={toOptions(mine(db.doctors))} />}
          {need.department && <SelectField name="departmentId" label="Department" placeholder="All departments" options={toOptions(mine(db.departments))} />}
          {need.staff && <SelectField name="staffId" label="Staff record (optional)" placeholder="Not linked" description={role.id === "nurse" ? "Decides which patients they see." : undefined} options={mine(db.staff).map((s) => ({ value: s.id, label: `${s.name}, ${s.role.toLowerCase()}` }))} />}
          {/* Hospital OS staff link patients by ID only, so no patient list reaches the platform. */}
          {need.patient && (platform ? <TextField name="patientId" label="Patient ID" placeholder="PT-1001" /> : <PickerField name="patientId" label="Patient record" placeholder="Search by name or phone" options={mine(db.patients).map((p) => ({ value: p.id, label: p.name, description: p.phone }))} />)}
        </FormGrid>
      )}
      {need.branches && mayAssign && (
        <details className="rounded-md border border-line p-3">
          <summary className="cursor-pointer font-medium">Extra permissions for this person{extra.length > 0 && ` (${extra.length})`}</summary>
          <div className="grid gap-4 pt-4">
            {PERMISSION_GROUPS.map((g) => {
              const left = g.items.filter(([p]) => !base.includes(p));
              return left.length > 0 && <fieldset key={g.title} className="m-0 grid gap-2 border-0 p-0"><legend className="mb-1 p-0 text-sm font-medium text-ink-2">{g.title}</legend>{left.map(([p, label]) => <Checkbox key={p} label={label} checked={extra.includes(p)} onChange={(e) => toggle(p, e.target.checked)} />)}</fieldset>;
            })}
            <p className="quiet m-0">{role.name} already has {plural(base.length, "permission")}. A role’s own limits stay: a doctor still sees only their own patients.</p>
          </div>
        </details>
      )}
    </>
  );
}
