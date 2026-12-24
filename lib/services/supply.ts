import type { PaymentMethod, Product, StockRequest } from "@/types";
import { api } from "@/lib/api";
import { hospitalData } from "@/lib/api/scoped";
import { daysToExpiry } from "@/lib/inventory";
import { num } from "@/lib/utils/format";
import { myName } from "@/store/session";
import { moveStock } from "./operations";

/** A counter sale. It takes the medicine out of stock and never sells an expired batch. */
export async function sell(productId: string, quantity: number, method: PaymentMethod) {
  const p = hospitalData().products.find((x) => x.id === productId);
  if (!p) throw new Error("Choose a medicine.");
  if (daysToExpiry(p) < 0) throw new Error("This batch has expired and cannot be sold.");
  if (quantity > p.quantity) throw new Error(`Only ${num(p.quantity)} are in stock.`);
  await moveStock(p, "Out", -quantity, "Pharmacy sale");
  return api.sales.create({ productId, productName: p.name, quantity, amount: quantity * p.sellingPrice, method, by: myName(), at: new Date().toISOString() });
}

export const askForStock = (p: Product, quantity: number, department: string) =>
  api.stockRequests.create({ productId: p.id, productName: p.name, quantity, department, requestedBy: myName(), at: new Date().toISOString(), status: "Pending" });

export async function answerRequest(r: StockRequest, issue: boolean) {
  if (issue) {
    const p = hospitalData().products.find((x) => x.id === r.productId);
    if (!p || p.quantity < r.quantity) throw new Error(p ? `Only ${num(p.quantity)} are in stock.` : "That product is no longer in the store.");
    await moveStock(p, "Out", -r.quantity, `Issued to ${r.department}`);
  }
  await api.stockRequests.update(r.id, { status: issue ? "Issued" : "Rejected" });
}
