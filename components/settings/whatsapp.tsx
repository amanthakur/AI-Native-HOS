"use client";

import { z } from "zod";
import { Button, CopyButton, ProgressTracker, SectionMessage, Switch, toast, useConfirm } from "neev";
import { isKind } from "@/lib/utils/kind";
import { FormGrid, PhoneField, SchemaForm, TextField } from "@/components/ui/form";
import { Panel, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useAgent, useList, useSettings } from "@/hooks/use-data";
import { api, saveSettings } from "@/lib/api";
import { phone, required } from "@/lib/validations";
import type { Settings } from "@/types";

const WEBHOOK = "https://api.example.com/v1/webhooks/whatsapp";
const TEMPLATES: [string, string][] = [
  ["Appointment confirmed", "Your visit with {{doctor}} is on {{date}} at {{time}}. Reference {{id}}."],
  ["Reminder, 24 hours before", "Reminder: you have an appointment with {{doctor}} on {{date}}. Reply 1 to confirm or 2 to change it."],
  ["Payment reminder", "Invoice {{invoice}} has {{amount}} due. Please pay at any billing counter."],
];

export function WhatsAppSettings() {
  const { whatsapp: w } = useSettings();
  const agent = useAgent("AG-4");
  const integration = useList("integrations").find((i) => isKind(i.id, "INT-1"));
  const [confirm, confirmDialog] = useConfirm();
  const details = !!w.businessId && !!w.phoneNumberId;
  const connected = w.status === "Connected";

  /** Keeps the integrations page and the agent's warning in step with this page. */
  const save = async (patch: Partial<Settings["whatsapp"]>) => {
    const next = { ...w, ...patch };
    next.status = next.businessId && next.phoneNumberId && next.webhookVerified ? "Connected" : next.businessId || next.phoneNumberId ? "Configuration required" : patch.status ?? "Configuration required";
    await saveSettings("whatsapp", next);
    if (integration) await api.integrations.update(integration.id, { status: next.status });
    if (agent) await api.agents.update(agent.id, { issue: next.status === "Connected" ? undefined : agent.issue ?? "WhatsApp Business is not set up yet." });
    return next;
  };

  return (
    <>
      <SectionMessage tone="warning" title="This page is a simulation">It does not contact WhatsApp or Meta, and no message is ever sent. Please do not enter real account IDs or tokens.</SectionMessage>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ProgressTracker label="WhatsApp setup" steps={[
          { id: "d", label: "Business details", status: details ? "done" : "current" },
          { id: "w", label: "Webhook", status: w.webhookVerified ? "done" : details ? "current" : "todo" },
          { id: "c", label: "Connected", status: connected ? "done" : "todo" },
        ]} />
        <StatusBadge status={w.status} />
      </div>
      <Section title="1. Business details">
        <Panel>
          <SchemaForm
            key={w.status} stays submitLabel="Save details" defaults={{ displayName: w.displayName, phone: w.phone, businessId: w.businessId, phoneNumberId: w.phoneNumberId }}
            schema={z.object({ displayName: required("the display name"), phone, businessId: z.string().trim().regex(/^\d{6,20}$/, "Use 6 to 20 digits. Any will do in the demo."), phoneNumberId: z.string().trim().regex(/^\d{6,20}$/, "Use 6 to 20 digits. Any will do in the demo.") })}
            onSubmit={async (v) => { const next = await save(v); toast.success("Details saved", { description: next.status === "Connected" ? undefined : "Next, check the webhook." }); }}
          >
            <FormGrid><TextField name="displayName" label="Display name" /><PhoneField name="phone" label="WhatsApp number" /><TextField name="businessId" label="Business account ID" placeholder="Made-up digits, like 1234567890" /><TextField name="phoneNumberId" label="Phone number ID" placeholder="Made-up digits, like 9876543210" /></FormGrid>
          </SchemaForm>
        </Panel>
      </Section>
      <Section title="2. Webhook" description="Where WhatsApp would send incoming messages.">
        <Panel>
          <div className="flex flex-wrap items-center gap-3">
            <code className="min-w-0 flex-1 truncate font-mono text-sm">{WEBHOOK}</code>
            <CopyButton value={WEBHOOK} label="Copy address" size="sm" />
            <Button size="sm" variant={w.webhookVerified ? "secondary" : "primary"} disabled={!details || w.webhookVerified} onClick={async () => { await save({ webhookVerified: true }); toast.success("Webhook marked as checked", { description: "Simulated. WhatsApp shows as connected in the demo." }); }}>{w.webhookVerified ? "Checked" : "Simulate check"}</Button>
          </div>
        </Panel>
      </Section>
      <Section title="Message templates" description="WhatsApp must approve templates before a hospital can start a chat with them.">
        <ul className="rows">{TEMPLATES.map(([name, text]) => <li key={name}><span className="grid flex-1">{name}<small className="quiet">{text}</small></span></li>)}</ul>
        <Switch label="Send appointment reminders" checked={w.reminders} onCheckedChange={(reminders) => void saveSettings("whatsapp", { ...w, reminders })} />
      </Section>
      {connected && <div><Button onClick={async () => { if (await confirm({ title: "Disconnect WhatsApp?", description: "Clears the demo details on this page.", confirmLabel: "Disconnect", tone: "danger" })) { await save({ businessId: "", phoneNumberId: "", webhookVerified: false, status: "Not connected" }); toast("WhatsApp is disconnected"); } }}>Disconnect</Button></div>}
      {confirmDialog}
    </>
  );
}
