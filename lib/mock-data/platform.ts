import type { AuditEntry, ISODate, PlanName, PlatformIntegration, PlatformSettings, SupportGrant, Tenant } from "@/types";
import { addDays } from "@/lib/utils/dates";

const ago = (now: Date, minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

/** Sample prices for the demo, each month for each hospital. */
export const PLANS: Record<PlanName, { price: number; branches: string; ai: string }> = {
  Clinic: { price: 14999, branches: "1 branch", ai: "2,000 AI tasks a month" },
  Hospital: { price: 49999, branches: "Up to 3 branches", ai: "15,000 AI tasks a month" },
  Enterprise: { price: 149999, branches: "Any number of branches", ai: "75,000 AI tasks a month" },
};
export const PLAN_TASKS: Record<PlanName, number> = { Clinic: 2000, Hospital: 15000, Enterprise: 75000 };

type Row = [name: string, city: string, kind: Tenant["kind"], status: Tenant["status"], stage: Tenant["stage"], plan: PlanName, branches: number, users: number, contact: string, joined: number, tasks: number, messages: number, calls: number];
const rows: Row[] = [
  ["Aarohan Hospitals", "Pune", "Hospital group", "Active", "Live", "Hospital", 3, 42, "Vikram Rao", 310, 5840, 12460, 91200],
  ["Nirvaah Clinic", "Kolhapur", "Clinic", "Active", "Live", "Clinic", 1, 7, "Vikram Rao", 120, 910, 1840, 12800],
  ["Suryodaya Multispeciality", "Nagpur", "Hospital", "Active", "Live", "Hospital", 2, 61, "Leela Wankhede", 420, 9120, 18200, 128400],
  ["Kaveri Care Network", "Bengaluru", "Hospital group", "Active", "Live", "Enterprise", 9, 286, "Naveen Gowda", 510, 41800, 96400, 604000],
  ["Malhar Children’s Hospital", "Indore", "Hospital", "Active", "Live", "Hospital", 1, 34, "Garima Joshi", 205, 13900, 21100, 143000],
  ["Tulsi Eye Clinic", "Surat", "Clinic", "Trial", "Training", "Clinic", 1, 6, "Hetal Desai", 9, 210, 460, 3900],
  ["Himgiri Hospital", "Dehradun", "Hospital", "Trial", "Setup", "Hospital", 1, 18, "Arvind Negi", 5, 60, 120, 1100],
  ["Sagarika Women’s Hospital", "Kochi", "Hospital", "Onboarding", "Documents", "Hospital", 2, 2, "Reena Thomas", 3, 0, 0, 40],
  ["Dhanvi Polyclinic", "Lucknow", "Clinic", "Onboarding", "Applied", "Clinic", 1, 1, "Salman Ansari", 1, 0, 0, 0],
  ["Ujjwal Nursing Home", "Patna", "Hospital", "Suspended", "Live", "Clinic", 1, 11, "Prabhat Sinha", 260, 0, 0, 0],
];
export const seedTenants = (today: ISODate): Tenant[] =>
  rows.map(([name, city, kind, status, stage, plan, branches, users, contact, joined, aiTasks, messages, apiCalls], i) => ({
    id: `HSP-${i + 1}`, name, city, kind, status, stage, plan, branches, users, contact, aiTasks, messages, apiCalls, mrr: status === "Active" ? PLANS[plan].price : 0,
    email: `contact@${name.toLowerCase().replace(/[^a-z]/g, "").slice(0, 12)}.example`, joinedOn: addDays(today, -joined), renewsOn: addDays(today, status === "Trial" ? 14 - joined : 30 - (joined % 30)),
  }));

export function seedAudit(now: Date): AuditEntry[] {
  const list: Omit<AuditEntry, "id" | "at">[] = [
    { actor: "Vikram Rao", role: "Hospital Owner", action: "Signed in", target: "USR-2", hospitalId: "HSP-1", kind: "Sign-in" },
    { actor: "Vikram Rao", role: "Hospital Owner", action: "Approved a refund", target: "REF-3", hospitalId: "HSP-1", kind: "Finance" },
    { actor: "Kiran Desai", role: "SaaS Super Admin", action: "Moved to setup", target: "HSP-7", hospitalId: "HSP-7", kind: "Hospitals" },
    { actor: "Riya Kamble", role: "Receptionist", action: "Refused a page", target: "hospital/analytics", hospitalId: "HSP-1", kind: "Access" },
    { actor: "Kiran Desai", role: "SaaS Super Admin", action: "Suspended for unpaid invoices", target: "HSP-10", hospitalId: "HSP-10", kind: "Hospitals" },
    { actor: "Vikram Rao", role: "Hospital Owner", action: "Invited a user", target: "USR-13", hospitalId: "HSP-1", kind: "Users" },
    { actor: "Vikram Rao", role: "Hospital Owner", action: "Deactivated a user", target: "USR-14", hospitalId: "HSP-1", kind: "Users" },
    { actor: "Rohini Mane", role: "SaaS Super Admin", action: "Support access ended", target: "HSP-3", hospitalId: "HSP-3", kind: "Support" },
    { actor: "Kiran Desai", role: "SaaS Super Admin", action: "Changed settings", target: "platform", kind: "Settings" },
    { actor: "Unknown", role: "Not signed in", action: "Failed sign-in", target: "email not found", kind: "Sign-in" },
  ];
  return list.map((x, i) => ({ ...x, id: `AUD-${i + 1}`, at: ago(now, 40 + i * 190) }));
}

export const platformIntegrations: PlatformIntegration[] = [
  { id: "PIN-1", name: "WhatsApp Business Platform", description: "Messages for every hospital", status: "Configuration required", hospitals: 5 },
  { id: "PIN-2", name: "AI model provider", description: "Runs the agents. The demo uses a script", status: "Not connected", hospitals: 0 },
  { id: "PIN-3", name: "Subscription billing", description: "Charges hospitals each month", status: "Connected", hospitals: 5 },
  { id: "PIN-4", name: "SMS gateway", description: "One-time codes and reminders", status: "Connected", hospitals: 7 },
  { id: "PIN-5", name: "ABDM gateway", description: "Health IDs and record sharing with consent", status: "Not connected", hospitals: 0 },
  { id: "PIN-6", name: "Error monitoring", description: "Alerts the platform team", status: "Connected", hospitals: 7 },
];
export const platformSettings: PlatformSettings = { trialDays: 14, sessionMinutes: 720, requireOtp: false, supportMaxHours: 4, maintenance: false, notice: "", signups: true };

export const seedSupport = (now: Date): (Omit<SupportGrant, "id"> & { id: string; hospitalId: string })[] => [
  { id: "SUP-REQ-1", hospitalId: "HSP-1", reason: "WhatsApp setup is stuck at the webhook step", hours: 2, requestedBy: "Kiran Desai", at: ago(now, 50), status: "Requested" },
];
