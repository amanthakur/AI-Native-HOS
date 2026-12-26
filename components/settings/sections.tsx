"use client";

import { z } from "zod";
import { NotificationMatrix, Switch, TimePicker, toast, type NotificationGroup } from "neev";
import { AreaField, ChipsField, FormGrid, NumberInput, PhoneField, SchemaForm, SelectField, SwitchField, TextField } from "@/components/ui/form";
import { Panel } from "@/components/ui/layout";
import { useSettings } from "@/hooks/use-data";
import { saveSettings } from "@/lib/api";
import { email, phone, required, whole } from "@/lib/validations";
import type { Settings } from "@/types";
import { LogoSettings } from "./logo";
import { SLOT_OPTIONS } from "@/components/doctors/doctor-form";

const saved = () => toast.success("Settings saved");
const same = (list: readonly string[]) => list.map((x) => ({ value: x, label: x }));

export function HospitalSettings() {
  const { hospital } = useSettings();
  return (
    <>
    <LogoSettings />
    <Panel>
      <SchemaForm stays schema={z.object({ name: required("the name"), legalName: required("the legal name"), registration: z.string(), phone, email, website: z.string(), address: required("the address") })} defaults={hospital} submitLabel="Save changes" onSubmit={async (v) => { await saveSettings("hospital", { ...hospital, ...v }); saved(); }}>
        <FormGrid><TextField name="name" label="Hospital name" /><TextField name="legalName" label="Legal name" /><TextField name="registration" label="Registration number" description="A placeholder in this demo." /><TextField name="website" label="Website" /><PhoneField name="phone" label="Main phone number" /><TextField name="email" label="Email" type="email" /><AreaField name="address" label="Address" wide /></FormGrid>
      </SchemaForm>
    </Panel>
    </>
  );
}

export function AppointmentSettings() {
  const { appointments: a } = useSettings();
  return (
    <Panel>
      <SchemaForm
        stays submitLabel="Save changes" defaults={{ ...a, slotMinutes: String(a.slotMinutes) }}
        schema={z.object({ slotMinutes: z.string(), advanceDays: whole("the number of days", 1, 180), cancelHours: whole("the hours", 0, 72), reminderHours: whole("the hours", 1, 72), allowOnline: z.boolean(), autoConfirm: z.boolean() })}
        onSubmit={async (v) => { await saveSettings("appointments", { ...v, slotMinutes: Number(v.slotMinutes) }); saved(); }}
      >
        <FormGrid>
          <SelectField name="slotMinutes" label="Default appointment length" options={SLOT_OPTIONS} description="Each doctor can have their own." />
          <NumberInput name="advanceDays" label="Bookings open, in days ahead" />
          <NumberInput name="cancelHours" label="Free cancellation until, in hours before" />
          <NumberInput name="reminderHours" label="Send a reminder, in hours before" />
          <SwitchField name="allowOnline" label="Offer online visits" description="Off, the booking form offers in-person visits only." />
          <SwitchField name="autoConfirm" label="Confirm AI bookings without the front desk" />
        </FormGrid>
      </SchemaForm>
    </Panel>
  );
}

export function HoursSettings() {
  const { hours } = useSettings();
  const change = (i: number, patch: Partial<Settings["hours"][number]>) => {
    const next = hours.map((h, n) => (n === i ? { ...h, ...patch } : h));
    if (next[i].from >= next[i].to) return void toast.warning(`${next[i].day} must close after it opens`);
    void saveSettings("hours", next).then(() => toast.success(`${next[i].day} saved`));
  };
  return (
    <Panel>
      <ul className="rows">
        {hours.map((h, i) => (
          <li key={h.day} className="flex-wrap">
            <span className="w-28 font-medium">{h.day}</span>
            <Switch aria-label={`Open on ${h.day}`} checked={h.open} onCheckedChange={(open) => change(i, { open })} />
            {h.open ? <span className="flex flex-wrap items-center gap-2"><span className="w-32"><TimePicker aria-labelledby={`from-${i}`} locale="en-IN" value={h.from} onChange={(t) => t && change(i, { from: t })} /></span><span className="nv-sr-only" id={`from-${i}`}>{h.day} opens</span>to<span className="w-32"><TimePicker aria-labelledby={`to-${i}`} locale="en-IN" value={h.to} onChange={(t) => t && change(i, { to: t })} /></span><span className="nv-sr-only" id={`to-${i}`}>{h.day} closes</span></span> : <span className="quiet">Closed</span>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const EVENTS: NotificationGroup[] = [
  { title: "Appointments", events: [{ id: "newBooking", label: "New booking" }, { id: "cancelled", label: "Cancelled appointment" }] },
  { title: "AI agents", events: [{ id: "handoff", label: "A patient needs a person", description: "Always shown in the app", locked: ["app"] }, { id: "approval", label: "Something needs approval" }, { id: "agentFailed", label: "An agent failed" }] },
  { title: "Operations", events: [{ id: "lowStock", label: "Low stock" }, { id: "expiry", label: "Stock expires soon" }, { id: "overdue", label: "Overdue invoice" }] },
];
export function NotificationSettings() {
  const { notifications } = useSettings();
  return <NotificationMatrix label="Notifications" groups={EVENTS} channels={[{ id: "app", label: "In the app", icon: "bell" }, { id: "email", label: "Email", icon: "mail" }, { id: "whatsapp", label: "WhatsApp", icon: "chat" }]} value={notifications} onChange={(v) => void saveSettings("notifications", v)} />;
}

export function AiSettings() {
  const { ai } = useSettings();
  return (
    <Panel>
      <SchemaForm
        stays submitLabel="Save changes" defaults={{ ...ai, handoffAfter: String(ai.handoffAfter) }}
        schema={z.object({ greeting: required("a greeting"), languages: z.array(z.string()).min(1, "Choose at least one language."), tone: z.enum(["Formal", "Friendly"]), handoffAfter: z.string(), afterHours: z.boolean() })}
        onSubmit={async (v) => { await saveSettings("ai", { ...v, handoffAfter: Number(v.handoffAfter) }); saved(); }}
      >
        <FormGrid>
          <AreaField name="greeting" label="Greeting" description="Say that it is an AI, so patients know who they are writing to." wide />
          <ChipsField name="languages" label="Languages" options={same(["English", "Hindi", "Marathi", "Gujarati", "Tamil", "Telugu", "Kannada", "Bengali"])} wide description="The demo script answers in English and Hindi. Other languages need the real AI model." />
          <SelectField name="tone" label="Tone" options={["Friendly", "Formal"]} />
          <SelectField name="handoffAfter" label="Call a person after" options={[1, 2, 3].map((n) => ({ value: String(n), label: `${n} ${n === 1 ? "message" : "messages"} it can’t understand` }))} />
          <SwitchField name="afterHours" label="Answer when the front desk is closed" />
        </FormGrid>
      </SchemaForm>
    </Panel>
  );
}

export function BillingSettings() {
  const { billing } = useSettings();
  return (
    <Panel>
      <SchemaForm
        stays submitLabel="Save changes" defaults={billing}
        schema={z.object({ prefix: required("a prefix"), dueDays: whole("the days", 0, 90), methods: z.array(z.enum(["UPI", "Cash", "Card", "Bank transfer"])).min(1, "Choose at least one method."), upiId: z.string(), footer: z.string() })}
        onSubmit={async (v) => { await saveSettings("billing", v); saved(); }}
      >
        <FormGrid>
          <TextField name="prefix" label="Invoice number prefix" description="Used for new invoices." />
          <NumberInput name="dueDays" label="Payment due, in days" />
          <ChipsField name="methods" label="Payment methods" options={same(["UPI", "Cash", "Card", "Bank transfer"])} wide />
          <TextField name="upiId" label="UPI ID" description="Shown on unpaid invoices. No real payment is taken." />
          <TextField name="footer" label="Line at the foot of invoices" />
        </FormGrid>
      </SchemaForm>
    </Panel>
  );
}
