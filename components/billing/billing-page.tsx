"use client";

import { useState } from "react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { BarList, Button, StageBars, toast } from "neev";
import { useCan } from "@/hooks/use-session";
import { RefundQueue } from "@/components/finance/refunds";
import { DateField, FormDialog, FormGrid, NumberInput, PickerField, SelectField, TextField, toOptions } from "@/components/ui/form";
import { Kpis, Page, Section } from "@/components/ui/layout";
import { FilterSelect, matches, Toolbar } from "@/components/ui/toolbar";
import { useBranchList, useList, useSettings } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { invoiceDue, invoicePaid, invoiceTotal, paymentStatus } from "@/lib/billing";
import { downloadCsv } from "@/lib/utils/csv";
import { addDays, today } from "@/lib/utils/dates";
import { inr, num, plural } from "@/lib/utils/format";
import { invoiceSchema } from "@/lib/validations";
import type { InvoiceItem, PaymentMethod } from "@/types";
import { InvoicesTable } from "./invoices-table";

export function BillingPage() {
  const can = useCan();
  const invoices = useBranchList("invoices");
  const settings = useSettings();
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const rows = invoices.filter((i) => matches(query, i.patientName, i.id) && (!status || paymentStatus(i) === status) && (!method || i.payments.some((p) => p.method === method)));
  const paid = invoices.filter((i) => paymentStatus(i) === "Paid");
  const open = invoices.filter((i) => invoiceDue(i) > 0);
  const overdue = invoices.filter((i) => paymentStatus(i) === "Overdue");
  const charges = (kind: InvoiceItem["kind"]) => invoices.flatMap((i) => i.items).filter((x) => x.kind === kind).reduce((n, x) => n + x.quantity * x.rate, 0);
  const byMethod = (["UPI", "Card", "Cash", "Bank transfer"] as PaymentMethod[]).map((m) => ({ label: m, value: invoices.flatMap((i) => i.payments).filter((p) => p.method === m).reduce((n, p) => n + p.amount, 0) })).filter((x) => x.value);

  return (
    <Page
      title="Billing & Payments" description="Invoices and the payments recorded against them. No payment gateway is connected."
      actions={<>
        {can("billing.export") && <Button icon="download" disabled={!rows.length} onClick={() => { downloadCsv(`invoices-${today()}.csv`, rows.map((i) => ({ Invoice: i.id, Patient: i.patientName, Date: i.date, "Due date": i.dueDate, Total: invoiceTotal(i), Paid: invoicePaid(i), Due: invoiceDue(i), Status: paymentStatus(i) }))); toast.success(`Exported ${plural(rows.length, "invoice")}`); }}>Export</Button>}
        {can("billing.create") && <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>New invoice</Button>}
      </>}
    >
      <Kpis items={[
        { label: "Total revenue", value: inr(invoices.reduce((n, i) => n + invoicePaid(i), 0)), note: `Received on ${plural(invoices.length, "invoice")}` },
        { label: "Outstanding", value: inr(open.reduce((n, i) => n + invoiceDue(i), 0)), note: overdue.length ? `${inr(overdue.reduce((n, i) => n + invoiceDue(i), 0))} is overdue` : "Nothing overdue", tone: overdue.length ? "bad" : undefined },
        { label: "Pending payments", value: num(open.length), note: `${overdue.length} past the due date` },
        { label: "Paid invoices", value: num(paid.length), note: `of ${invoices.length}` },
      ]} />
      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="What was charged"><StageBars hideCaption title="Charges by kind" unit="charged" format={inr} stages={[{ label: "Consultations", value: charges("Consultation"), color: "var(--nv-chart-1)" }, { label: "Services", value: charges("Service"), color: "var(--nv-chart-2)" }, { label: "Pharmacy", value: charges("Pharmacy"), color: "var(--nv-chart-3)" }]} /></Section>
        <Section title="How patients paid"><BarList title="Payment methods" valueLabel="Received" format={inr} items={byMethod} /></Section>
      </div>
      <Section title="Invoices">
        <Toolbar search={query} onSearch={setQuery} placeholder="Search patient or invoice number" onClear={status || method ? () => { setStatus(""); setMethod(""); } : undefined}>
          <FilterSelect label="Payment status" all="Any status" value={status} onChange={setStatus} options={["Paid", "Part paid", "Unpaid", "Overdue"]} />
          <FilterSelect label="Payment method" all="Any method" value={method} onChange={setMethod} options={settings.billing.methods} />
        </Toolbar>
        <InvoicesTable key={query + status + method} rows={rows} />
      </Section>
      <RefundQueue />
      {creating && <InvoiceForm onClose={() => setCreating(false)} />}
    </Page>
  );
}

export function InvoiceForm({ onClose }: { onClose: () => void }) {
  const patients = useList("patients");
  const settings = useSettings();
  return (
    <FormDialog
      open onClose={onClose} size="xl" title="New invoice" schema={invoiceSchema} submitLabel="Create invoice"
      defaults={{ patientId: "", dueDate: addDays(today(), settings.billing.dueDays), items: [], discount: 0 }}
      onSubmit={async (v) => {
        const gross = v.items.reduce((n, x) => n + x.quantity * x.rate, 0);
        if (v.discount > gross) throw new Error("The discount is larger than the charges.");
        const p = patients.find((x) => x.id === v.patientId)!;
        const saved = await api.invoices.create({ ...v, patientName: p.name, branchId: p.branchId, date: today(), payments: [] });
        toast.success(`Created ${saved.id}`, { description: `${p.name}, ${inr(invoiceTotal(saved))}` });
      }}
    >
      <FormGrid>
        <PickerField name="patientId" label="Patient" placeholder="Search by name or phone number" options={patients.map((p) => ({ value: p.id, label: p.name, description: p.phone }))} />
        <DateField name="dueDate" label="Due date" min={today()} />
      </FormGrid>
      <ChargeRows />
    </FormDialog>
  );
}

function ChargeRows() {
  const services = useList("services").filter((s) => s.status === "Active");
  const { control, formState } = useFormContext<{ items: InvoiceItem[]; discount: number }>();
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const [items, discount] = useWatch({ control, name: ["items", "discount"] });
  const gross = items.reduce((n, x) => n + (x.quantity || 0) * (x.rate || 0), 0);
  const problem = formState.errors.items?.message ?? formState.errors.items?.root?.message;
  return (
    <fieldset className="m-0 grid gap-3 border-0 p-0">
      <legend className="mb-2 p-0 font-medium">Charges</legend>
      {fields.map((f, i) => (
        <div key={f.id} className="grid grid-cols-2 items-start gap-3 md:grid-cols-[minmax(0,2fr)_9rem_5rem_7rem_auto]">
          <TextField name={`items.${i}.description`} label="Description" />
          <SelectField name={`items.${i}.kind`} label="Kind" options={["Consultation", "Service", "Pharmacy"]} />
          <NumberInput name={`items.${i}.quantity`} label="Qty" />
          <NumberInput name={`items.${i}.rate`} label="Rate, ₹" />
          <Button className="md:mt-6" size="icon" variant="ghost" icon="trash" aria-label="Remove this charge" onClick={() => remove(i)} />
        </div>
      ))}
      {problem && <p className="m-0 text-sm text-danger" role="alert">{problem}</p>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect label="Add from the price list" all="Add from the price list" value="" options={toOptions(services)} onChange={(id) => { const s = services.find((x) => x.id === id); if (s) append({ description: s.name, kind: s.category === "Consultation" ? "Consultation" : "Service", quantity: 1, rate: s.price }); }} />
          <Button icon="plus" onClick={() => append({ description: "", kind: "Service", quantity: 1, rate: 0 })}>Other charge</Button>
        </div>
        <div className="flex items-end gap-5"><div className="w-32"><NumberInput name="discount" label="Discount, in ₹" /></div><span className="pb-1.5">Total <strong className="num text-lg font-medium">{inr(Math.max(0, gross - (discount || 0)))}</strong></span></div>
      </div>
    </fieldset>
  );
}
