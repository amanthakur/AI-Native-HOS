import type { Collections, CollectionName, ISODate, Settings } from "@/types";
import { toISO } from "@/lib/utils/dates";
import { seedActivities, seedAgents, seedConversations, seedNotifications, seedTasks, seedWorkflows } from "./ai";
import { seedAppointments } from "./appointments";
import { branches, departments, integrations, roles, seedDoctors, seedStaff, services, settings } from "./hospital";
import { seedInvoices, seedMovements, seedProducts, seedPurchaseOrders, suppliers } from "./operations";
import { seedPatients } from "./patients";

export type Tables = { [K in CollectionName]: Collections[K][] };
export type Dataset = Tables & { settings: Settings; seededOn: ISODate };

/** The whole demo hospital, with dates placed around the given moment. */
export function createDataset(now = new Date()): Dataset {
  const today = toISO(now);
  const doctors = seedDoctors(today);
  const patients = seedPatients(today);
  const appointments = seedAppointments(today, now, doctors, patients);
  const conversations = seedConversations(now, patients, doctors, appointments);
  const products = seedProducts(today);
  return {
    seededOn: today,
    branches, departments, doctors, patients, appointments, services, integrations, roles, settings, suppliers, products, conversations,
    agents: seedAgents(now),
    activities: seedActivities(now, appointments, doctors, conversations),
    workflows: seedWorkflows(now),
    movements: seedMovements(now, products),
    purchaseOrders: seedPurchaseOrders(today, products),
    invoices: seedInvoices(today, now, appointments, doctors, patients),
    staff: seedStaff(today),
    tasks: seedTasks(),
    notifications: seedNotifications(now),
  };
}
