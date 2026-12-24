import type { Invoice, Refund } from "@/types";
import { api, audit, system } from "@/lib/api";
import { hospitalData } from "@/lib/api/scoped";
import { invoicePaid } from "@/lib/billing";
import { inr } from "@/lib/utils/format";
import { myName } from "@/store/session";

/** What can still be given back on an invoice: paid, less the requests already waiting. */
export const refundable = (i: Invoice, refunds: Refund[]) => Math.max(0, invoicePaid(i) - refunds.filter((r) => r.invoiceId === i.id && r.status === "Requested").reduce((n, r) => n + r.amount, 0));

export async function requestRefund(i: Invoice, v: Pick<Refund, "amount" | "reason" | "method">) {
  const most = refundable(i, hospitalData().refunds);
  if (v.amount > most) throw new Error(`You can refund up to ${inr(most)} on this invoice.`);
  await api.refunds.create({ ...v, invoiceId: i.id, patientName: i.patientName, branchId: i.branchId, requestedBy: myName(), at: new Date().toISOString(), status: "Requested" });
}

/** Approving writes the money going out as a negative payment, and lowers the invoice by the same amount. */
export async function decideRefund(r: Refund, approve: boolean) {
  const invoice = hospitalData().invoices.find((i) => i.id === r.invoiceId);
  if (approve && (!invoice || invoicePaid(invoice) < r.amount)) throw new Error("The invoice no longer has that much paid on it.");
  await api.refunds.update(r.id, { status: approve ? "Approved" : "Rejected", decidedBy: myName() });
  if (approve && invoice)
    await system.invoices.update(invoice.id, { credits: (invoice.credits ?? 0) + r.amount, payments: [...invoice.payments, { id: `PAY-${Date.now()}`, at: new Date().toISOString(), amount: -r.amount, method: r.method, reference: r.id }] });
  void audit(approve ? "Approved a refund" : "Rejected a refund", r.id, "Finance");
}
