import type { AiActivity, Invoice, Payment, Product, PurchaseOrder, StockMovement } from "@/types";
import { api, system } from "@/lib/api";
import { stockStatus } from "@/lib/inventory";
import { hospitalData } from "@/lib/api/scoped";
import { myName } from "@/store/session";
import { notify } from "./notify";

/** Changes stock by a signed amount and writes the movement beside it. */
export async function moveStock(product: Product, type: StockMovement["type"], change: number, reason: string) {
  const balance = Math.max(0, product.quantity + change);
  await api.products.update(product.id, { quantity: balance });
  await api.movements.create({ productId: product.id, productName: product.name, type, quantity: change, balance, reason, by: myName(), at: new Date().toISOString() });
  const after = { ...product, quantity: balance };
  if (change < 0 && stockStatus(after) !== "In stock" && stockStatus(product) !== stockStatus(after))
    notify("lowStock", { title: `${stockStatus(after)}: ${product.name}`, body: `${balance} left. The reorder level is ${product.reorderLevel}.`, tone: "warning", link: { screen: "stock", params: { tab: "alerts" } } });
}

/** Marks an order received and puts its items into stock. */
export async function receiveOrder(order: PurchaseOrder) {
  await api.purchaseOrders.update(order.id, { status: "Received" });
  for (const item of order.items) {
    const product = hospitalData().products.find((p) => p.id === item.productId);
    if (product) await moveStock(product, "In", item.quantity, `Purchase order ${order.id}`);
  }
}

export const recordPayment = (invoice: Invoice, payment: Omit<Payment, "id" | "at">) =>
  api.invoices.update(invoice.id, { payments: [...invoice.payments, { ...payment, id: `PAY-${Date.now()}`, at: new Date().toISOString() }] });

/** A person's answer to something an agent wants to do. */
export async function decideActivity(activity: AiActivity, approved: boolean) {
  if (activity.effect?.kind === "purchase-order") await api.purchaseOrders.update(activity.effect.id, { status: approved ? "Ordered" : "Cancelled" });
  await api.activities.update(activity.id, {
    approval: approved ? "Approved" : "Rejected", outcome: "Success", decidedBy: myName(),
    result: approved ? `${myName()} approved it. The demo records the decision; nothing is sent outside this browser.` : `${myName()} rejected it. Nothing was changed or sent.`,
  });
  const agent = hospitalData().agents.find((a) => a.id === activity.agentId);
  if (agent) await system.agents.update(agent.id, { completed: agent.completed + 1 });
}
