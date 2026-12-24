"use client";

import { Button, EmptyState, toast, useConfirm } from "neev";
import { FormDialog, FormGrid, NumberInput, SelectField, TextField } from "@/components/ui/form";
import { Section } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { useBranchList, useList, useSettings } from "@/hooks/use-data";
import { useCan } from "@/hooks/use-session";
import { decideRefund, refundable, requestRefund } from "@/lib/services/finance";
import { fmtDateTime, inr } from "@/lib/utils/format";
import { refundSchema } from "@/lib/validations";
import type { Invoice, Refund } from "@/types";

export function RefundForm({ invoice: i, onClose }: { invoice: Invoice; onClose: () => void }) {
  const settings = useSettings();
  const most = refundable(i, useList("refunds"));
  return (
    <FormDialog
      open onClose={onClose} size="md" title="Request a refund" description={`${i.id}, up to ${inr(most)}. Someone who may approve refunds decides. No money moves in the demo.`} schema={refundSchema} submitLabel="Send request"
      defaults={{ amount: most, method: i.payments.at(-1)?.method ?? settings.billing.methods[0] ?? "UPI", reason: "" }}
      onSubmit={async (v) => { await requestRefund(i, v); toast.success("Refund requested", { description: `${inr(v.amount)} on ${i.id}` }); }}
    >
      <FormGrid><NumberInput name="amount" label="Amount, in ₹" /><SelectField name="method" label="Pay back by" options={settings.billing.methods} /><TextField name="reason" label="Reason" wide /></FormGrid>
    </FormDialog>
  );
}

function useDecide() {
  const [confirm, dialog] = useConfirm();
  const decide = async (r: Refund, yes: boolean) => {
    if (yes && !(await confirm({ title: `Refund ${inr(r.amount)}?`, description: `${r.patientName}, ${r.invoiceId}. ${r.reason}. The audit log records your decision.`, confirmLabel: "Approve refund" }))) return;
    try {
      await decideRefund(r, yes);
      toast.success(yes ? "Refund approved" : "Refund rejected", { description: `${inr(r.amount)} on ${r.invoiceId}` });
    } catch (e) {
      toast.error("Not saved", { description: (e as Error).message });
    }
  };
  return { decide, dialog };
}

/** Requests that wait for someone with the right to approve them. */
export function RefundQueue({ always }: { always?: boolean }) {
  const can = useCan();
  const { decide, dialog } = useDecide();
  const waiting = useBranchList("refunds").filter((r) => r.status === "Requested");
  if (!waiting.length && !always) return null;
  return (
    <Section title="Refund requests" description={can("billing.refund") ? "Nothing is paid back until you approve it." : "Waiting for someone who can approve refunds."}>
      {waiting.length ? (
        <ul className="rows">
          {waiting.map((r) => (
            <li key={r.id} className="flex-wrap">
              <span className="grid min-w-0 flex-[1_1_12rem]">{r.patientName}<small className="quiet">{r.reason}. {r.invoiceId}, asked by {r.requestedBy}</small></span>
              <span className="num font-medium">{inr(r.amount)}</span>
              {can("billing.refund") ? <span className="flex gap-2"><Button size="sm" variant="primary" onClick={() => void decide(r, true)}>Approve</Button><Button size="sm" onClick={() => void decide(r, false)}>Reject</Button></span> : <StatusBadge status={r.status} />}
            </li>
          ))}
        </ul>
      ) : <div className="panel"><EmptyState icon="check-circle" title="No refund is waiting" /></div>}
      {dialog}
    </Section>
  );
}

export function RefundsTable({ rows }: { rows: Refund[] }) {
  const columns: Col<Refund>[] = [
    { id: "patient", header: "Patient", sort: (r) => r.patientName, cell: (r) => <span className="grid">{r.patientName}<small className="quiet num">{r.invoiceId}</small></span> },
    { id: "reason", header: "Reason", hide: "sm", cell: (r) => r.reason },
    { id: "at", header: "Asked on", hide: "lg", sort: (r) => r.at, cell: (r) => fmtDateTime(r.at) },
    { id: "method", header: "Pay back by", hide: "lg", sort: (r) => r.method, cell: (r) => r.method },
    { id: "by", header: "Decided by", hide: "sm", cell: (r) => r.decidedBy ?? <span className="quiet">Nobody yet</span> },
    { id: "amount", header: "Amount", align: "end", sort: (r) => r.amount, cell: (r) => <span className="num font-medium">{inr(r.amount)}</span> },
    { id: "status", header: "Status", sort: (r) => r.status, cell: (r) => <StatusBadge status={r.status} /> },
  ];
  return <RecordTable label="Refunds" rows={rows} rowId={(r) => r.id} columns={columns} initialSort={{ id: "at", desc: true }} empty={<EmptyState icon="undo" title="No refunds match" />} />;
}
