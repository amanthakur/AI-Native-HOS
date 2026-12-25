"use client";

import { useState } from "react";
import { Button, Drawer, toast } from "neev";
import { useCan } from "@/hooks/use-session";
import { RefundForm } from "@/components/finance/refunds";
import { RecordViewer } from "@/components/records/viewer";
import { FormDialog, FormGrid, NumberInput, SelectField, TextField } from "@/components/ui/form";
import { Facts, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useLookup, useSettings } from "@/hooks/use-data";
import { invoiceDue, invoicePaid, invoiceTotal, paymentStatus } from "@/lib/billing";
import { recordsOf } from "@/lib/records";
import { recordPayment } from "@/lib/services/operations";
import { fmtDate, fmtDateTime, inr } from "@/lib/utils/format";
import { paymentSchema } from "@/lib/validations";
import type { Invoice } from "@/types";

export function InvoiceDrawer({ invoice: i, onClose }: { invoice: Invoice; onClose: () => void }) {
  const [paying, setPaying] = useState(false);
  const branch = useLookup("branches")(i.branchId);
  const settings = useSettings();
  const due = invoiceDue(i);
  const can = useCan();
  const [page, setPage] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const subtotal = invoiceTotal(i) + i.discount + (i.credits ?? 0);
  return (
    <>
      <Drawer
        open onOpenChange={(o) => !o && onClose()} title={i.id} description={`${settings.hospital.name}, ${branch?.city}`}
        footer={<div className="flex gap-2">{due > 0 && can("billing.edit") && <Button variant="primary" onClick={() => setPaying(true)}>Record payment</Button>}{invoicePaid(i) > 0 && can("billing.edit") && <Button onClick={() => setRefunding(true)}>Request refund</Button>}<Button icon="doc" onClick={() => setPage(true)}>Open full bill</Button></div>}
      >
        <div className="grid gap-6">
          <Facts items={[["Patient", i.patientName], ["Status", <StatusBadge key="s" status={paymentStatus(i)} />], ["Invoice date", fmtDate(i.date)], ["Due date", fmtDate(i.dueDate)]]} />
          <Section title="Charges">
            <ul className="rows">
              {i.items.map((x, n) => <li key={n}><span className="grid flex-1">{x.description}<small className="quiet">{x.kind}{x.quantity > 1 ? `, ${x.quantity} at ${inr(x.rate)}` : ""}</small></span><span className="num">{inr(x.quantity * x.rate)}</span></li>)}
              {subtotal > invoiceTotal(i) && <li><span className="flex-1 text-ink-2">Subtotal</span><span className="num">{inr(subtotal)}</span></li>}
              {i.discount > 0 && <li><span className="flex-1 text-ink-2">Discount</span><span className="num">−{inr(i.discount)}</span></li>}
              {!!i.credits && <li><span className="flex-1 text-ink-2">Refunded</span><span className="num">−{inr(i.credits)}</span></li>}
              <li><strong className="flex-1 font-medium">Total</strong><strong className="num font-medium">{inr(invoiceTotal(i))}</strong></li>
              <li><span className="flex-1 text-ink-2">Paid</span><span className="num">{inr(invoicePaid(i))}</span></li>
              <li><strong className="flex-1 font-medium">Balance due</strong><strong className="num font-medium">{inr(due)}</strong></li>
            </ul>
          </Section>
          <Section title="Payments">
            {i.payments.length ? <ul className="rows">{i.payments.map((p) => <li key={p.id}><span className="grid flex-1">{p.method}<small className="quiet">{fmtDateTime(p.at)}{p.reference ? `, ref ${p.reference}` : ""}</small></span><span className="num">{inr(p.amount)}</span></li>)}</ul> : <p className="quiet m-0">No payment yet.</p>}
          </Section>
          {due > 0 && settings.billing.upiId && settings.billing.methods.includes("UPI") && <p className="m-0">Pay by UPI to <span className="font-medium">{settings.billing.upiId}</span> <span className="quiet">(demo, do not pay)</span></p>}
          <p className="quiet m-0">{settings.billing.footer}</p>
        </div>
      </Drawer>
      {page && <RecordViewer files={recordsOf({ invoices: [i], doctors: [] })} id={i.id} patient={{ id: i.patientId, name: i.patientName, branchId: i.branchId }} onSelect={() => {}} onClose={() => setPage(false)} />}
      {refunding && <RefundForm invoice={i} onClose={() => setRefunding(false)} />}
      {paying && (
        <FormDialog
          open onClose={() => setPaying(false)} size="md" title="Record a payment" description={`${i.id}, ${inr(due)} due. This records a payment made elsewhere. No money moves.`} schema={paymentSchema} defaults={{ amount: due, method: settings.billing.methods[0] ?? "UPI", reference: "" }} submitLabel="Record payment"
          onSubmit={async (v) => {
            if (v.amount > due) throw new Error(`The balance is ${inr(due)}. Enter that or less.`);
            await recordPayment(i, { ...v, reference: v.reference || undefined });
            toast.success("Payment recorded", { description: `${inr(v.amount)} by ${v.method}` });
          }}
        >
          <FormGrid><NumberInput name="amount" label="Amount, in ₹" /><SelectField name="method" label="Payment method" options={settings.billing.methods} /><TextField name="reference" label="Reference (optional)" placeholder="UPI or card reference" wide /></FormGrid>
        </FormDialog>
      )}
    </>
  );
}
