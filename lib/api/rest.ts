import type { Collections, CollectionName, PlatformSettings, Settings } from "@/types";
import type { Dataset } from "@/lib/mock-data";
import type { Transport } from "./transport";

// One REST resource for each list: /patients, /purchase-orders… See docs/API.md for the contract.

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "";
export const COLLECTIONS: CollectionName[] = [
  "branches", "departments", "doctors", "patients", "appointments", "agents", "activities", "conversations", "workflows", "products",
  "movements", "suppliers", "purchaseOrders", "invoices", "services", "staff", "tasks", "integrations", "notifications", "roles",
  "vitals", "notes", "followUps", "clinicalTasks", "refunds", "sales", "stockRequests", "supportGrants", "users", "tenants", "auditLog", "platformIntegrations",
];
const path = (name: CollectionName) => `/${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function request<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(BASE + url, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new ApiError(res.status, `The server could not finish this (${res.status}).`);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const restTransport: Transport = {
  async load() {
    const [settings, platformSettings, ...lists] = await Promise.all([request<Record<string, Settings>>("/settings"), request<PlatformSettings>("/platform-settings").catch(() => undefined), ...COLLECTIONS.map((c) => request<unknown[]>(path(c)))]);
    return { settings, platformSettings, ...Object.fromEntries(COLLECTIONS.map((c, i) => [c, lists[i]])) } as Partial<Dataset>;
  },
  create: <K extends CollectionName>(name: K, input: Omit<Collections[K], "id">) => request<Collections[K]>(path(name), "POST", input),
  update: (name, id, patch) => request<void>(`${path(name)}/${encodeURIComponent(id)}`, "PATCH", patch),
  remove: (name, id) => request<void>(`${path(name)}/${encodeURIComponent(id)}`, "DELETE"),
  saveSettings: (settings) => request<void>("/settings", "PUT", settings),
};
