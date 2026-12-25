"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { PageSkeleton } from "@/components/ui/layout";
import type { ScreenId } from "./registry";

/** Each screen is its own download, so a pharmacist never fetches the doctor's pages. */
const load = <K extends string>(from: () => Promise<Record<K, ComponentType<{ path: string }>>>, name: K) => dynamic(() => from().then((m) => m[name]), { ssr: false, loading: () => <PageSkeleton /> });

const tenants = () => import("@/components/platform/tenants-page");
const system = () => import("@/components/platform/system-pages");
const usage = () => import("@/components/platform/usage-pages");
const clinical = () => import("@/components/clinical/task-pages");
const doctor = () => import("@/components/clinical/doctor-pages");
const reception = () => import("@/components/reception/reception-pages");
const stock = () => import("@/components/inventory/stock-pages");
const pharmacy = () => import("@/components/pharmacy/pharmacy-pages");
const store = () => import("@/components/inventory/store-pages");
const finance = () => import("@/components/finance/finance-pages");
const nurse = () => import("@/components/nurse/nurse-pages");
const portal = () => import("@/components/portal/portal-pages");
const profile = () => import("@/components/profile/profile-page");

export const SCREENS: Record<ScreenId, ComponentType<{ path: string }>> = {
  ask: load(() => import("@/components/assistant/ask-page"), "AskPage"),

  "platform-dashboard": load(() => import("@/components/platform/platform-dashboard"), "PlatformDashboard"),
  tenants: load(tenants, "TenantsPage"),
  subscriptions: load(tenants, "SubscriptionsPage"),
  "platform-users": load(() => import("@/components/users/users-page"), "UsersPage"),
  "ai-usage": load(usage, "AiUsagePage"),
  "platform-analytics": load(usage, "PlatformAnalyticsPage"),
  "platform-integrations": load(system, "PlatformIntegrationsPage"),
  audit: load(system, "AuditPage"),
  "platform-settings": load(system, "PlatformSettingsPage"),

  "owner-dashboard": load(() => import("@/components/dashboard/dashboard-page"), "DashboardPage"),
  "operations-dashboard": load(() => import("@/components/dashboard/operations-dashboard"), "OperationsDashboard"),
  "command-centre": load(() => import("@/components/ai/command-centre"), "CommandCentre"),
  agents: load(() => import("@/components/ai/agents-page"), "AgentsPage"),
  agent: load(() => import("@/components/ai/agent-details"), "AgentDetails"),
  receptionist: load(() => import("@/components/ai/receptionist-page"), "ReceptionistPage"),
  conversations: load(() => import("@/components/inbox/conversations-page"), "ConversationsPage"),
  workflows: load(() => import("@/components/ai/workflows-page"), "WorkflowsPage"),
  appointments: load(() => import("@/components/appointments/appointments-page"), "AppointmentsPage"),
  calendar: load(() => import("@/components/calendar/calendar-page"), "CalendarPage"),
  patients: load(() => import("@/components/patients/patients-page"), "PatientsPage"),
  "patient-profile": load(() => import("@/components/patients/patient-profile"), "PatientProfile"),
  doctors: load(() => import("@/components/doctors/doctors-page"), "DoctorsPage"),
  "doctor-profile": load(() => import("@/components/doctors/doctor-profile"), "DoctorProfile"),
  departments: load(() => import("@/components/doctors/departments-page"), "DepartmentsPage"),
  staff: load(() => import("@/components/staff/staff-page"), "StaffPage"),
  billing: load(() => import("@/components/billing/billing-page"), "BillingPage"),
  services: load(() => import("@/components/billing/services-page"), "ServicesPage"),
  stock: load(() => import("@/components/inventory/inventory-page"), "InventoryPage"),
  analytics: load(() => import("@/components/analytics/analytics-page"), "AnalyticsPage"),
  users: load(() => import("@/components/users/users-page"), "UsersPage"),
  settings: load(() => import("@/components/settings/settings-page"), "SettingsPage"),

  "doctor-dashboard": load(doctor, "DoctorDashboard"),
  "my-availability": load(doctor, "AvailabilityPage"),
  "my-doctor-profile": load(profile, "ProfilePage"),
  "clinical-tasks": load(clinical, "ClinicalTasksPage"),
  "follow-ups": load(clinical, "FollowUpsPage"),

  "reception-dashboard": load(reception, "ReceptionDashboard"),
  "doctor-availability": load(reception, "DoctorAvailabilityPage"),

  "pharmacy-dashboard": load(pharmacy, "PharmacyDashboard"),
  products: load(stock, "ProductsPage"),
  batches: load(stock, "BatchesPage"),
  movements: load(stock, "MovementsPage"),
  suppliers: load(stock, "SuppliersPage"),
  "purchase-orders": load(stock, "PurchaseOrdersPage"),
  "stock-reports": load(stock, "StockReportsPage"),

  "finance-dashboard": load(finance, "FinanceDashboard"),
  invoices: load(finance, "InvoicesPage"),
  payments: load(finance, "PaymentsPage"),
  refunds: load(finance, "RefundsPage"),
  outstanding: load(finance, "OutstandingPage"),
  "finance-reports": load(finance, "FinanceReportsPage"),

  "nurse-dashboard": load(nurse, "NurseDashboard"),
  "check-in": load(nurse, "CheckInPage"),
  vitals: load(nurse, "VitalsPage"),

  "store-dashboard": load(store, "StoreDashboard"),
  "stock-levels": load(store, "StockLevelsPage"),

  "portal-dashboard": load(portal, "PortalDashboard"),
  "portal-book": load(portal, "PortalBook"),
  "portal-appointments": load(portal, "PortalAppointments"),
  "portal-documents": load(portal, "PortalDocuments"),
  "portal-bills": load(portal, "PortalBills"),
  "portal-messages": load(portal, "PortalMessages"),
  "portal-profile": load(profile, "ProfilePage"),
  "my-profile": load(profile, "ProfilePage"),
};
