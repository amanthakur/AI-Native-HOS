"use client";

import { useState } from "react";
import { Button, Dialog, DialogContent, DialogFooter, Field, Input, SectionMessage, Select, Table, Textarea, toast, useConfirm } from "neev";
import { Section } from "@/components/ui/layout";
import { useList } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { AREAS } from "@/lib/mock-data/hospital";
import { plural } from "@/lib/utils/format";

const LEVELS = { none: "No access", view: "Can view", manage: "Can change" };
type Level = keyof typeof LEVELS;

export function RoleSettings() {
  const roles = useList("roles");
  const [id, setId] = useState(roles[1]?.id ?? roles[0].id);
  const [adding, setAdding] = useState(false);
  const [confirm, confirmDialog] = useConfirm();
  const role = roles.find((r) => r.id === id) ?? roles[0];
  const set = (area: string, level: Level) => void api.roles.update(role.id, { permissions: { ...role.permissions, [area]: level } }).then(() => toast.success(`${role.name}: ${area.toLowerCase()}, ${LEVELS[level].toLowerCase()}`));

  return (
    <div className="grid gap-8 xl:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="grid content-start gap-2">
        <ul className="m-0 grid list-none gap-1 p-0">
          {roles.map((r) => (
            <li key={r.id}><button type="button" aria-pressed={r.id === role.id} onClick={() => setId(r.id)} className={`grid w-full cursor-pointer rounded-md border-0 px-3 py-2 text-start text-ink ${r.id === role.id ? "bg-[var(--nv-selected)]" : "bg-transparent hover:bg-[var(--nv-hover)]"}`}><span className="font-medium">{r.name}</span><small className="quiet">{plural(r.members, "person", "people")}</small></button></li>
          ))}
        </ul>
        <div><Button size="sm" icon="plus" onClick={() => setAdding(true)}>Add role</Button></div>
      </div>
      <Section title={role.name} description={role.description} action={!role.locked && role.members === 0 && <Button size="sm" variant="ghost" onClick={async () => { if (await confirm({ title: `Delete the ${role.name} role?`, confirmLabel: "Delete role", tone: "danger" })) { await api.roles.remove(role.id); setId(roles[0].id); toast(`Deleted ${role.name}`); } }}>Delete role</Button>}>
        {role.locked && <SectionMessage tone="info" title="This role always has full access">So the hospital can never lock itself out.</SectionMessage>}
        <Table label={`Permissions for ${role.name}`}>
          <thead><tr><th scope="col">Area</th><th scope="col" data-align="end">Access</th></tr></thead>
          <tbody>{AREAS.map((a) => <tr key={a}><td>{a}</td><td data-align="end"><Select className="ml-auto w-36" size="sm" aria-label={`${a} access`} disabled={role.locked} value={role.permissions[a] ?? "none"} onChange={(e) => set(a, e.target.value as Level)}>{Object.entries(LEVELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</Select></td></tr>)}</tbody>
        </Table>
        <p className="quiet m-0">The demo shows these settings but does not enforce them. A real server must check every request.</p>
      </Section>
      {adding && <AddRole onClose={() => setAdding(false)} onAdded={setId} />}
      {confirmDialog}
    </div>
  );
}

function AddRole({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string>();
  const save = async () => {
    if (!name.trim()) return setError("Enter a name.");
    const saved = await api.roles.create({ name: name.trim(), description: description.trim() || "A custom role.", members: 0, permissions: Object.fromEntries(AREAS.map((a) => [a, "none"])) });
    onAdded(saved.id);
    onClose();
    toast.success(`Added ${saved.name}`, { description: "It starts with no access." });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm" title="Add a role">
        <div className="form"><Field label="Name" error={error}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="What this role is for (optional)"><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field></div>
        <DialogFooter><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Add role</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
