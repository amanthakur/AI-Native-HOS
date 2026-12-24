import type { Invoice } from "@/types";
import { today } from "@/lib/utils/dates";

export type PaymentStatus = "Paid" | "Part paid" | "Unpaid" | "Overdue";

export const invoiceTotal = (i: Invoice) => Math.max(0, i.items.reduce((t, x) => t + x.quantity * x.rate, 0) - i.discount - (i.credits ?? 0));
export const invoicePaid = (i: Invoice) => i.payments.reduce((t, p) => t + p.amount, 0);
export const invoiceDue = (i: Invoice) => Math.max(0, invoiceTotal(i) - invoicePaid(i));
export function paymentStatus(i: Invoice): PaymentStatus {
  if (invoiceDue(i) === 0) return "Paid";
  if (i.dueDate < today()) return "Overdue";
  return invoicePaid(i) > 0 ? "Part paid" : "Unpaid";
}
