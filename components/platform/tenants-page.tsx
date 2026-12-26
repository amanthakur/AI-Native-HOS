"use client";

import { HospitalLogo } from "@/components/layout/hospital-logo";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Drawer, EmptyState, ProgressTracker, Select, toast, useConfirm } from "neev";
import { FormDialog, FormGrid, PhoneField, SelectField, TextField } from "@/components/ui/form";
import { Facts, Kpis, Page, Section } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect, matches, Toolbar } from "@/components/ui/toolbar";
import { useList } from "@/hooks/use-data";
import { useCan, useLink } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { PLANS } from "@/lib/mock-data/platform";
import { nextStage, onboardHospital, setTenant } from "@/lib/services/people";
import { fmtDate, inr, num, plural } from "@/lib/utils/format";
import { tenantSchema } from "@/lib/validations";
import type { PlanName, Tenant, TenantStage } from "@/types";
import { SupportAccess } from "./support-access";

const STAGES: TenantStage[] = ["Applied", "Documents", "Setup", "Training", "Live"];
const planOptions = (Object.keys(PLANS) as PlanName[]).map((p) => ({ value: p, label: `${p}, ${inr(PLANS[p].price)} a month` }));

export function TenantsPage() {
  const router = useRouter();
  const link = useLink();
  const can = useCan();
  const tenants = useList("tenants");
  const openId = useSearchParams().get("id");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [adding, setAdding] = useState(false);
  const show = (id?: string) => router.replace(link("tenants", id ? { id } : undefined)!, { scroll: false });
  const rows = tenants.filter((t) => matches(query, t.name, t.city, t.contact) && (!status || t.status === status));
  const current = tenants.find((t) => t.id === openId);
  const columns: Col<Tenant>[] = [
    { id: "name", header: "Hospital", sort: (t) => t.name, cell: (t) => <span className="flex items-center gap-3"><HospitalLogo id={t.id} size={32} /><span className="grid"><strong className="font-medium">{t.name}</strong><small className="quiet">{t.kind}, {t.city}</small></span></span> },
    { id: "plan", header: "Plan", hide: "sm", sort: (t) => t.plan, cell: (t) => t.plan },
    { id: "branches", header: "Branches", hide: "lg", align: "end", sort: (t) => t.branches, cell: (t) => num(t.branches) },
    { id: "users", header: "Users", hide: "sm", align: "end", sort: (t) => t.users, cell: (t) => <span className="num">{num(t.users)}</span> },
    { id: "joined", header: "Joined", hide: "lg", sort: (t) => t.joinedOn, cell: (t) => fmtDate(t.joinedOn) },
    { id: "status", header: "Status", sort: (t) => t.status, cell: (t) => <StatusBadge status={t.status} /> },
  ];
  return (
    <Page title="Hospitals" description="Each hospital’s records are kept apart. You see its account, not its patients." actions={can("platform.manage_tenants") && <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add hospital</Button>}>
      <div className="grid gap-4">
        <Toolbar search={query} onSearch={setQuery} placeholder="Search hospital, city or contact"><FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={["Active", "Trial", "Onboarding", "Suspended"]} /></Toolbar>
        <RecordTable key={query + status} label="Hospitals" rows={rows} rowId={(t) => t.id} columns={columns} initialSort={{ id: "name" }} pageSize={12} onOpen={(t) => show(t.id)} />
      </div>
      {current && <TenantDrawer tenant={current} onClose={() => show()} />}
      {adding && (
        <FormDialog open onClose={() => setAdding(false)} title="Add a hospital" description="Creates its space, one branch and an invitation for the owner. Nothing is sent in the demo." schema={tenantSchema} submitLabel="Add hospital"
          defaults={{ name: "", city: "", kind: "Hospital", plan: "Hospital", contact: "", email: "", phone: "" }}
          onSubmit={async (v) => { const t = await onboardHospital(v); toast.success(`Added ${t.name}`, { description: "It is at the first onboarding step.", action: { label: "Open", onClick: () => show(t.id) } }); }}>
          <FormGrid>
            <TextField name="name" label="Hospital name" wide /><SelectField name="kind" label="Kind" options={["Clinic", "Hospital", "Hospital group"]} /><TextField name="city" label="City" />
            <SelectField name="plan" label="Plan" options={planOptions} wide /><TextField name="contact" label="Owner’s name" /><PhoneField name="phone" label="Owner’s mobile" /><TextField name="email" label="Owner’s email" type="email" wide />
          </FormGrid>
        </FormDialog>
      )}
    </Page>
  );
}

function TenantDrawer({ tenant: t, onClose }: { tenant: Tenant; onClose: () => void }) {
  const can = useCan();
  const [confirm, dialog] = useConfirm();
  const next = nextStage(t);
  const at = STAGES.indexOf(t.stage);
  const move = async () => {
    if (!next) return;
    if (next === "Live") await setTenant(t, "Active");
    else await api.tenants.update(t.id, { stage: next, ...(next === "Setup" && { status: "Trial" }) });
    toast.success(next === "Live" ? `${t.name} is live` : `Moved to ${next.toLowerCase()}`);
  };
  const suspend = async () => {
    if (!(await confirm({ title: `Suspend ${t.name}?`, description: "Its people can’t sign in until you activate it again. No record is deleted.", confirmLabel: "Suspend hospital", tone: "danger" }))) return;
    await setTenant(t, "Suspended");
    toast(`${t.name} is suspended`);
  };
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={t.name} description={`${t.kind}, ${t.city}`} footer={can("platform.manage_tenants") && (
      <div className="flex flex-wrap gap-2">
        {t.stage !== "Live" && next && <Button variant="primary" onClick={() => void move()}>{next === "Live" ? "Activate hospital" : `Move to ${next.toLowerCase()}`}</Button>}
        {t.status === "Suspended" && <Button variant="primary" onClick={() => void setTenant(t, "Active").then(() => toast.success(`${t.name} is active`))}>Activate again</Button>}
        {t.status === "Active" && <Button onClick={() => void suspend()}>Suspend</Button>}
      </div>
    )}>
      <div className="grid gap-8">
        <Facts items={[["Status", <StatusBadge key="s" status={t.status} />], ["Plan", t.plan], ["Contact", t.contact], ["Email", <a key="e" className="font-medium text-accent no-underline hover:text-ink" href={`mailto:${t.email}`}>{t.email}</a>], ["Joined", fmtDate(t.joinedOn)], [t.status === "Trial" ? "Trial ends" : "Renews", fmtDate(t.renewsOn)], ["Branches", num(t.branches)], ["Users", num(t.users)], ["AI tasks this month", num(t.aiTasks)]]} />
        {t.stage !== "Live" && <Section title="Onboarding"><ProgressTracker label="Onboarding" steps={STAGES.map((s, i) => ({ id: s, label: s, status: i < at ? "done" : i === at ? "current" : "todo" }))} /></Section>}
        <SupportAccess tenant={t} />
      </div>
      {dialog}
    </Drawer>
  );
}

export function SubscriptionsPage() {
  const can = useCan();
  const tenants = useList("tenants");
  const [status, setStatus] = useState("");
  const [confirm, dialog] = useConfirm();
  const paying = tenants.filter((t) => t.status === "Active");
  const mrr = paying.reduce((n, t) => n + t.mrr, 0);
  const change = async (t: Tenant, plan: PlanName) => {
    if (!(await confirm({ title: `Move ${t.name} to the ${plan} plan?`, description: `${inr(PLANS[plan].price)} a month from the next renewal, ${fmtDate(t.renewsOn)}. Nothing is charged in the demo.`, confirmLabel: "Change plan" }))) return;
    await api.tenants.update(t.id, { plan, mrr: t.status === "Active" ? PLANS[plan].price : 0 });
    toast.success(`${t.name} is on the ${plan} plan`);
  };
  const columns: Col<Tenant>[] = [
    { id: "name", header: "Hospital", sort: (t) => t.name, cell: (t) => <span className="grid"><strong className="font-medium">{t.name}</strong><small className="quiet">{plural(t.branches, "branch", "branches")}, {plural(t.users, "user")}</small></span> },
    { id: "plan", header: "Plan", sort: (t) => t.plan, cell: (t) => (can("platform.manage_subscriptions") ? <Select size="sm" className="w-32" aria-label={`Plan of ${t.name}`} value={t.plan} onChange={(e) => void change(t, e.target.value as PlanName)}>{Object.keys(PLANS).map((p) => <option key={p}>{p}</option>)}</Select> : t.plan) },
    { id: "mrr", header: "Each month", hide: "sm", align: "end", sort: (t) => t.mrr, cell: (t) => <span className="num">{t.mrr ? inr(t.mrr) : <span className="quiet">Not billed</span>}</span> },
    { id: "renews", header: "Renews", hide: "sm", sort: (t) => t.renewsOn, cell: (t) => (t.status === "Suspended" ? <span className="quiet">Stopped</span> : fmtDate(t.renewsOn)) },
    { id: "status", header: "Status", sort: (t) => t.status, cell: (t) => <StatusBadge status={t.status} /> },
  ];
  return (
    <Page title="Subscriptions" description="Sample plans and prices. No card is stored and nothing is charged.">
      <Kpis items={[{ label: "Monthly recurring revenue", value: inr(mrr) }, { label: "A year at this rate", value: inr(mrr * 12) }, { label: "Active subscriptions", value: num(paying.length) }, { label: "Trials", value: num(tenants.filter((t) => t.status === "Trial").length) }]} />
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
        {(Object.keys(PLANS) as PlanName[]).map((p) => <li key={p} className="panel grid gap-1"><h2 className="m-0 text-base font-medium">{p}</h2><span className="num text-xl font-medium">{inr(PLANS[p].price)} <span className="text-sm font-normal text-ink-3">a month</span></span><span className="text-ink-2">{PLANS[p].branches}. {PLANS[p].ai}</span><span className="quiet">{plural(tenants.filter((t) => t.plan === p).length, "hospital")}</span></li>)}
      </ul>
      <Section title="All subscriptions" action={<FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={["Active", "Trial", "Onboarding", "Suspended"]} />}>
        <RecordTable key={status} label="Subscriptions" rows={tenants.filter((t) => !status || t.status === status)} rowId={(t) => t.id} columns={columns} initialSort={{ id: "mrr", desc: true }} pageSize={12} empty={<EmptyState icon="credit" title="No subscription matches" />} />
      </Section>
      {dialog}
    </Page>
  );
}
