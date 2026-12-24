import type { Collections, CollectionName, ISODate, Owned, PlatformSettings, Settings } from "@/types";
import { toISO } from "@/lib/utils/dates";
import { seedActivities, seedAgents, seedConversations, seedNotifications, seedTasks, seedWorkflows } from "./ai";
import { seedAppointments } from "./appointments";
import { branches, departments, integrations, seedDoctors, seedStaff, services, settings } from "./hospital";
import { seedInvoices, seedMovements, seedProducts, seedPurchaseOrders, suppliers } from "./operations";
import { seedPatients } from "./patients";
import { assignNurse, seedClinicalTasks, seedFollowUps, seedNotes, seedRefunds, seedSales, seedStockRequests, seedUsers, seedVitals, someoneIsWaiting, withPastVisit } from "./people";
import { platformIntegrations, platformSettings, seedAudit, seedSupport, seedTenants } from "./platform";
import * as clinic from "./second-hospital";

export type Tables = { [K in CollectionName]: Collections[K][] };
/** Every hospital's records together. Screens never read this directly: hooks and services narrow it to one hospital. */
export type Dataset = Tables & { settings: Record<string, Settings>; platformSettings: PlatformSettings; seededOn: ISODate };

export const MAIN = "HSP-1";
export const CLINIC = "HSP-2";
const own = <T extends object>(list: T[], hospitalId = MAIN): Owned<T>[] => list.map((x) => ({ ...x, hospitalId }));

/** The whole demo, with dates placed around the given moment. */
export function createDataset(now = new Date()): Dataset {
  const today = toISO(now);
  const doctors = seedDoctors(today);
  const everyone = seedPatients(today);
  const appointments = someoneIsWaiting(withPastVisit(seedAppointments(today, now, doctors, everyone), everyone[0], today), today, now);
  const patients = assignNurse(everyone, appointments, today);
  const conversations = seedConversations(now, patients, doctors, appointments);
  const products = seedProducts(today);
  const invoices = seedInvoices(today, now, appointments, doctors, patients);
  const agents = seedAgents(now);
  return {
    seededOn: today,
    settings: { [MAIN]: settings, [CLINIC]: clinic.clinicSettings },
    branches: [...own(branches), ...own([clinic.branch], CLINIC)],
    departments: [...own(departments), ...own(clinic.departments, CLINIC)],
    doctors: [...own(doctors), ...own(clinic.doctors, CLINIC)],
    patients: [...own(patients), ...own(clinic.patients(today), CLINIC)],
    appointments: [...own(appointments), ...own(clinic.appointments(today, now), CLINIC)],
    products: [...own(products), ...own(clinic.products(today), CLINIC)],
    invoices: [...own(invoices), ...own(clinic.invoices(today, now), CLINIC)],
    staff: [...own(seedStaff(today)), ...own(clinic.staff(today), CLINIC)],
    agents: [...own(agents), ...own(clinic.agents(agents), CLINIC)],
    conversations: [...own(conversations), ...own(clinic.conversations(today, now), CLINIC)],
    integrations: [...own(integrations), ...own(integrations.map((i) => ({ ...i, id: `${i.id}-N`, status: "Not connected" as const })), CLINIC)],
    services: own(services),
    suppliers: own(suppliers),
    activities: own(seedActivities(now, appointments, doctors, conversations)),
    workflows: own(seedWorkflows(now)),
    movements: own(seedMovements(now, products)),
    purchaseOrders: own(seedPurchaseOrders(today, products)),
    tasks: own(seedTasks()),
    notifications: own(seedNotifications(now)),
    roles: own([{ id: "ROL-1", name: "Senior receptionist", description: "Front desk work, and can see invoices.", base: "receptionist" as const, permissions: ["dashboard.view", "appointments.view", "appointments.create", "appointments.edit", "appointments.cancel", "appointments.reschedule", "patients.view", "patients.create", "patients.edit", "patients.check_in", "doctors.view", "conversations.view", "conversations.reply", "ai.view", "billing.view"] as const }].map((r) => ({ ...r, permissions: [...r.permissions] }))),
    vitals: own(seedVitals(now, patients)),
    notes: own(seedNotes(now, appointments)),
    followUps: own(seedFollowUps(today, patients, appointments)),
    clinicalTasks: own(seedClinicalTasks(today, patients, appointments)),
    refunds: own(seedRefunds(now, invoices)),
    sales: own(seedSales(now, today, products)),
    stockRequests: own(seedStockRequests(now, products)),
    supportGrants: seedSupport(now),
    users: seedUsers(now),
    tenants: seedTenants(today),
    auditLog: seedAudit(now),
    platformIntegrations,
    platformSettings,
  };
}
