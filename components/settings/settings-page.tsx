"use client";

import Link from "next/link";
import type { ComponentType } from "react";
import { SectionMessage, toast, useConfirm } from "neev";
import { useCan, useLink } from "@/hooks/use-session";
import { SETTINGS_PAGES } from "@/lib/routes/registry";
import { Page } from "@/components/ui/layout";
import { resetDemo } from "@/store/db";
import { AiSettings, AppointmentSettings, BillingSettings, HospitalSettings, HoursSettings, NotificationSettings } from "./sections";
import { BranchSettings } from "./branches";
import { DepartmentSettings } from "./departments";
import { IntegrationSettings } from "./integrations";
import { RoleSettings } from "./roles";
import { SupportSettings } from "./support";
import { WhatsAppSettings } from "./whatsapp";

const SECTIONS: Record<string, { description: string; view: ComponentType }> = {
  hospital: { description: "The logo, name and contact details on bills, reports and messages.", view: HospitalSettings },
  branches: { description: "Each branch, its hours and who runs it.", view: BranchSettings },
  departments: { description: "Default fees, heads and which departments take bookings.", view: DepartmentSettings },
  appointments: { description: "Rules the front desk and the AI Receptionist both follow.", view: AppointmentSettings },
  hours: { description: "When the front desk is open. Outside these hours the AI answers alone.", view: HoursSettings },
  notifications: { description: "What reaches you, and where.", view: NotificationSettings },
  roles: { description: "What each role can see and change.", view: RoleSettings },
  whatsapp: { description: "Connect a WhatsApp Business number.", view: WhatsAppSettings },
  ai: { description: "How the agents speak, and when they call a person.", view: AiSettings },
  billing: { description: "Invoice numbers, payment methods and due dates.", view: BillingSettings },
  support: { description: "When Hospital OS staff may look at this hospital’s setup. You decide each time.", view: SupportSettings },
  integrations: { description: "Other systems this hospital uses.", view: IntegrationSettings },
};

export function SettingsPage({ path }: { path: string }) {
  const section = path.split("/")[1] ?? "hospital";
  const link = useLink();
  const can = useCan();
  const locked = section === "branches" ? !can("branches.manage") : section === "departments" ? !can("doctors.edit") : section === "roles" ? !can("users.assign_roles") : !can("settings.manage");
  const page = SETTINGS_PAGES.find((p) => p.id === section)!;
  const { description, view: View } = SECTIONS[section];
  return (
    <Page title={page.label} description={description}>
      <div className="grid items-start gap-8 lg:grid-cols-[12.5rem_minmax(0,1fr)]">
        <div className="grid gap-6 lg:sticky lg:top-20">
          <nav aria-label="Settings" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:grid">
            {SETTINGS_PAGES.map((p) => {
              const here = p.id === section;
              const href = link("settings", { section: p.id });
              return href && <Link key={p.id} href={href} aria-current={here ? "page" : undefined} className={`rounded-md px-3 py-1.5 whitespace-nowrap no-underline hover:bg-[var(--nv-hover)] ${here ? "bg-[var(--nv-selected)] font-medium text-ink" : "text-ink-2"}`}>{p.label}</Link>;
            })}
          </nav>
        </div>
        <div className="grid min-w-0 gap-8">
          {locked && <SectionMessage tone="info" title="You can see these settings but not change them">Ask the hospital owner if something needs to change.</SectionMessage>}
          <fieldset disabled={locked} className="m-0 grid min-w-0 gap-8 border-0 p-0"><View /></fieldset>
          {section === "hospital" && !locked && <DemoData />}
        </div>
      </div>
    </Page>
  );
}

function DemoData() {
  const [confirm, dialog] = useConfirm();
  return (
    <>
      <SectionMessage tone="info" title="Demo data" actions={[{ label: "Reset demo data", onClick: async () => { if (await confirm({ title: "Reset all demo data?", description: "Everything you added or changed in this browser is replaced with the sample records.", confirmLabel: "Reset data", tone: "danger" })) { resetDemo(); toast.success("Demo data reset"); } } }]}>
        Every record is made up and saved only in this browser.
      </SectionMessage>
      {dialog}
    </>
  );
}

