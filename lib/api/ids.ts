import type { CollectionName } from "@/types";
import { useDb } from "@/store/db";
import { financialYear, today } from "@/lib/utils/dates";

const PREFIX: Record<CollectionName, () => string> = {
  branches: () => "BR-", departments: () => "DEP-", doctors: () => "DOC-", patients: () => "PT-",
  appointments: () => `HOS-${financialYear(today())}-`, agents: () => "AG-", activities: () => "ACT-", conversations: () => "CON-",
  workflows: () => "WF-", products: () => "PRD-", movements: () => "MOV-", suppliers: () => "SUP-", purchaseOrders: () => "PO-",
  invoices: () => `${useDb.getState().settings.billing.prefix}-${today().slice(0, 4)}-`, services: () => "SRV-", staff: () => "STF-", tasks: () => "TSK-",
  integrations: () => "INT-", notifications: () => "NTF-", roles: () => "ROL-",
};
const WIDTH: Partial<Record<CollectionName, number>> = { appointments: 3, invoices: 4, staff: 3 };

/** The next ID in a list: HOS-2027-051 after HOS-2027-050. */
export function nextId(name: CollectionName, list: { id: string }[]) {
  const prefix = PREFIX[name]();
  const highest = list.reduce((max, x) => (x.id.startsWith(prefix) ? Math.max(max, Number(x.id.slice(prefix.length)) || 0) : max), 0);
  return prefix + String(highest + 1).padStart(WIDTH[name] ?? 1, "0");
}
