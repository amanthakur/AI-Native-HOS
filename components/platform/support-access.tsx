"use client";

import { useState } from "react";
import { Button, SectionMessage, toast } from "neev";
import { useClock } from "@/components/settings/support";
import { FormDialog, SelectField, TextField } from "@/components/ui/form";
import { Facts, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useSession } from "@/hooks/use-session";
import { audit } from "@/lib/api";
import { endSupport, grantState, requestSupport } from "@/lib/services/people";
import { fmtDateTime, plural } from "@/lib/utils/format";
import { supportSchema } from "@/lib/validations";
import { useDb } from "@/store/db";
import type { Tenant } from "@/types";

/** Exceptional access to one hospital's setup: asked for with a reason, allowed by that hospital, timed and logged. */
export function SupportAccess({ tenant: t }: { tenant: Tenant }) {
  const session = useSession();
  const now = useClock();
  const max = useDb((s) => s.platformSettings.supportMaxHours);
  const grants = useDb((s) => s.supportGrants).filter((g) => g.hospitalId === t.id).sort((a, b) => b.at.localeCompare(a.at));
  const [asking, setAsking] = useState(false);
  const [looking, setLooking] = useState(false);
  const mine = grants.find((g) => grantState(g, now) === "Active" && g.requestedBy === session?.user.name);
  const waiting = grants.find((g) => g.status === "Requested");
  return (
    <Section title="Support access" description="You cannot see inside this hospital unless its owner allows it, for a set time.">
      {mine ? (
        <SectionMessage tone="success" title={`Allowed by ${mine.decidedBy} until ${fmtDateTime(mine.expiresAt!)}`} actions={[
          ...(looking ? [] : [{ label: "Open support view", onClick: () => { setLooking(true); void audit("Opened the support view", t.id, "Support", { name: session!.user.name, role: session!.roleName, hospitalId: t.id }); } }]),
          { label: "End access", onClick: () => { setLooking(false); void endSupport(mine).then(() => toast("Support access ended")); } },
        ]}>Every opening is written to the audit log.</SectionMessage>
      ) : waiting ? <SectionMessage tone="info" title="Waiting for the hospital to decide">{waiting.reason}. {plural(waiting.hours, "hour")}. The owner answers under Settings, Support access.</SectionMessage>
        : <div><Button icon="lock" onClick={() => setAsking(true)}>Request support access</Button></div>}
      {mine && looking && <SupportView hospitalId={t.id} />}
      {grants.length > 0 && <ul className="rows">{grants.slice(0, 4).map((g) => <li key={g.id}><span className="grid flex-1">{g.reason}<small className="quiet">{g.requestedBy}, {fmtDateTime(g.at)}</small></span><StatusBadge status={grantState(g, now)} /></li>)}</ul>}
      {asking && (
        <FormDialog open onClose={() => setAsking(false)} size="sm" title={`Ask ${t.name} for access`} description="The owner sees your name, the reason and the time." schema={supportSchema} submitLabel="Send request" defaults={{ reason: "", hours: "1" }}
          onSubmit={async (v) => { await requestSupport(t.id, v.reason, Number(v.hours)); toast.success("Request sent", { description: "Nothing opens until the hospital allows it." }); }}>
          <TextField name="reason" label="Reason" placeholder="What you need to fix" />
          <SelectField name="hours" label="For how long" options={Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: plural(i + 1, "hour") }))} />
        </FormDialog>
      )}
    </Section>
  );
}

/** Setup only. It reads settings, connections and agents, and never a patient list. */
function SupportView({ hospitalId }: { hospitalId: string }) {
  const settings = useDb((s) => s.settings[hospitalId]);
  const integrations = useDb((s) => s.integrations).filter((x) => x.hospitalId === hospitalId);
  const agents = useDb((s) => s.agents).filter((x) => x.hospitalId === hospitalId);
  const branches = useDb((s) => s.branches).filter((x) => x.hospitalId === hospitalId);
  if (!settings) return <p className="quiet m-0">This hospital has no setup in the demo.</p>;
  return (
    <div className="panel grid gap-5">
      <Facts items={[["WhatsApp", settings.whatsapp.status], ["Webhook", settings.whatsapp.webhookVerified ? "Checked" : "Not checked"], ["Languages", settings.ai.languages.join(", ")], ["Slot length", `${settings.appointments.slotMinutes} minutes`], ["Branches", branches.map((b) => b.city).join(", ")]]} />
      <ul className="rows">{integrations.map((i) => <li key={i.id}><span className="flex-1">{i.name}</span><StatusBadge status={i.status} /></li>)}</ul>
      <ul className="rows">{agents.map((a) => <li key={a.id}><span className="grid flex-1">{a.name}{a.issue && <small className="quiet">{a.issue}</small>}</span><StatusBadge status={!a.enabled ? "Paused" : a.issue ? "Needs attention" : "Active"} /></li>)}</ul>
    </div>
  );
}
