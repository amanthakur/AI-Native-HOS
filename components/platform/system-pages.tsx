"use client";

import { useState } from "react";
import { z } from "zod";
import { Button, EmptyState, Icon, SectionMessage, Tag, Tile, toast, useConfirm } from "neev";
import { AreaField, FormGrid, NumberInput, SchemaForm, SelectField, SwitchField } from "@/components/ui/form";
import { Page, Panel, Section } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect, matches, Toolbar } from "@/components/ui/toolbar";
import { useList, useLookup } from "@/hooks/use-data";
import { useCan } from "@/hooks/use-session";
import { api, savePlatformSettings } from "@/lib/api";
import { downloadCsv } from "@/lib/utils/csv";
import { today } from "@/lib/utils/dates";
import { fmtDateTime, plural } from "@/lib/utils/format";
import { whole } from "@/lib/validations";
import { resetDemo, useDb } from "@/store/db";
import type { AuditEntry, PlatformIntegration } from "@/types";
import { AUDIT_ICON } from "./platform-dashboard";

export function PlatformIntegrationsPage() {
  const can = useCan();
  const list = useList("platformIntegrations");
  const [confirm, dialog] = useConfirm();
  const act = async (i: PlatformIntegration) => {
    const on = i.status !== "Connected";
    if (!(await confirm({ title: on ? `Connect ${i.name}?` : `Disconnect ${i.name}?`, description: on ? "The real product asks for keys here and keeps them on the server. The demo only changes the state." : `${plural(i.hospitals, "hospital")} would stop using it.`, confirmLabel: on ? "Connect in demo" : "Disconnect", tone: on ? undefined : "danger" }))) return;
    await api.platformIntegrations.update(i.id, { status: on ? "Connected" : "Not connected" });
    toast(`${i.name} is ${on ? "connected" : "disconnected"}`, { description: "In the demo only." });
  };
  return (
    <Page title="Integrations" description="Shared services behind every hospital.">
      <SectionMessage tone="info" title="These connections are simulated">No outside service is contacted, and no key is stored in this app.</SectionMessage>
      <ul className="rows">
        {list.map((i) => (
          <li key={i.id} className="flex-wrap">
            <Tile border background="none"><Icon name="plug" /></Tile>
            <span className="grid min-w-44 flex-1"><span className="font-medium">{i.name}</span><small className="quiet">{i.description}. Used by {plural(i.hospitals, "hospital")}</small></span>
            <StatusBadge status={i.status} />
            {can("platform.manage_system") && <Button size="sm" onClick={() => void act(i)}>{i.status === "Connected" ? "Disconnect" : "Connect"}</Button>}
          </li>
        ))}
      </ul>
      {dialog}
    </Page>
  );
}

const KINDS: AuditEntry["kind"][] = ["Sign-in", "Access", "Users", "Hospitals", "Settings", "Finance", "Support"];

export function AuditPage() {
  const log = useList("auditLog");
  const tenant = useLookup("tenants");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const rows = log.filter((x) => matches(query, x.actor, x.action, x.target, tenant(x.hospitalId)?.name) && (!kind || x.kind === kind));
  const columns: Col<AuditEntry>[] = [
    { id: "action", header: "What happened", sort: (x) => x.action, cell: (x) => <span className="flex items-center gap-2.5"><Icon name={AUDIT_ICON[x.kind]} className="text-ink-3" /><span className="grid">{x.action}<small className="quiet">{x.target}</small></span></span> },
    { id: "who", header: "Who", sort: (x) => x.actor, cell: (x) => <span className="grid">{x.actor}<small className="quiet">{x.role}</small></span> },
    { id: "hospital", header: "Hospital", hide: "lg", sort: (x) => tenant(x.hospitalId)?.name ?? "", cell: (x) => tenant(x.hospitalId)?.name ?? <span className="quiet">Platform</span> },
    { id: "kind", header: "Kind", hide: "sm", sort: (x) => x.kind, cell: (x) => <Tag>{x.kind}</Tag> },
    { id: "at", header: "When", sort: (x) => x.at, cell: (x) => <span className="num">{fmtDateTime(x.at)}</span> },
  ];
  return (
    <Page title="Audit Logs" description="Sign-ins, refused pages and changes that matter. Entries hold record IDs, never patient names." actions={<Button icon="download" disabled={!rows.length} onClick={() => { downloadCsv(`audit-${today()}.csv`, rows.map((x) => ({ When: x.at, Who: x.actor, Role: x.role, Action: x.action, Target: x.target, Hospital: tenant(x.hospitalId)?.name, Kind: x.kind }))); toast.success(`Exported ${plural(rows.length, "entry", "entries")}`); }}>Export</Button>}>
      <SectionMessage tone="info" title="A demo log">It lives in this browser, so anyone here could change it. A real log is written by the server and cannot be edited.</SectionMessage>
      <div className="grid gap-4">
        <Toolbar search={query} onSearch={setQuery} placeholder="Search person, action or ID"><FilterSelect label="Kind" all="All kinds" value={kind} onChange={setKind} options={KINDS} /></Toolbar>
        <RecordTable key={query + kind} label="Audit log" rows={rows} rowId={(x) => x.id} columns={columns} initialSort={{ id: "at", desc: true }} pageSize={15} empty={<EmptyState icon="search" title="No entry matches" />} />
      </div>
    </Page>
  );
}

const systemSchema = z.object({ trialDays: whole("the days", 1, 90), sessionHours: z.string(), requireOtp: z.boolean(), supportMaxHours: whole("the hours", 1, 24), maintenance: z.boolean(), notice: z.string().max(200, "Keep it under 200 characters.") });

export function PlatformSettingsPage() {
  const s = useDb((x) => x.platformSettings);
  const [confirm, dialog] = useConfirm();
  return (
    <Page title="System Settings" description="Rules for every hospital." narrow>
      <Panel>
        <SchemaForm stays schema={systemSchema} submitLabel="Save changes" defaults={{ ...s, sessionHours: String(s.sessionMinutes / 60) }} onSubmit={async ({ sessionHours, ...v }) => { await savePlatformSettings({ ...s, ...v, sessionMinutes: Number(sessionHours) * 60 }); toast.success("System settings saved"); }}>
          <FormGrid>
            <NumberInput name="trialDays" label="Trial length, in days" />
            <SelectField name="sessionHours" label="“Remember me” lasts" options={[4, 8, 12, 24, 72].map((h) => ({ value: String(h), label: `${h} hours` }))} />
            <NumberInput name="supportMaxHours" label="Longest support access, in hours" />
            <SwitchField name="requireOtp" label="Ask for a one-time code after the password" />
            <SwitchField name="maintenance" label="Maintenance mode" description="Only Hospital OS staff can sign in." />
            <AreaField name="notice" label="Notice to all hospitals (optional)" description="Shown at the top of every page." wide />
          </FormGrid>
        </SchemaForm>
      </Panel>
      <Section title="Demo data" description="Every record is made up and saved only in this browser.">
        <div><Button onClick={async () => { if (await confirm({ title: "Reset all demo data?", description: "Every hospital goes back to the sample records.", confirmLabel: "Reset data", tone: "danger" })) { resetDemo(); toast.success("Demo data reset"); } }}>Reset demo data</Button></div>
      </Section>
      {dialog}
    </Page>
  );
}
