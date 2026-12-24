"use client";

import { useMemo, useState } from "react";
import { BarChart, BarList, Button, DonutChart, EmptyState, LineChart, Table, toast } from "neev";
import { BillingPage } from "@/components/billing/billing-page";
import { InvoicesTable } from "@/components/billing/invoices-table";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Section } from "@/components/ui/layout";
import { usePeriod } from "@/components/ui/period";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect, matches, Toolbar } from "@/components/ui/toolbar";
import { useBranchList, useList } from "@/hooks/use-data";
import { useCan } from "@/hooks/use-session";
import { sum, useDays, within } from "@/hooks/use-totals";
import { invoiceDue, invoicePaid, invoiceTotal, paymentStatus } from "@/lib/billing";
import { downloadCsv } from "@/lib/utils/csv";
import { addDays, daysBetween, toISO, today } from "@/lib/utils/dates";
import { fmtDate, fmtDateTime, fmtDay, inr, inrShort, num, pct, plural } from "@/lib/utils/format";
import type { Payment, PaymentMethod } from "@/types";
import { RefundQueue, RefundsTable } from "./refunds";

type Received = Payment & { invoiceId: string; patientName: string; branchId: string };
const METHODS: PaymentMethod[] = ["UPI", "Card", "Cash", "Bank transfer"];
const dayOfPayment = (p: Payment) => toISO(new Date(p.at));

/** Every payment on every invoice, as one list. */
function usePayments(): Received[] {
  const invoices = useBranchList("invoices");
  return useMemo(() => invoices.flatMap((i) => i.payments.map((p) => ({ ...p, invoiceId: i.id, patientName: i.patientName, branchId: i.branchId }))).sort((a, b) => b.at.localeCompare(a.at)), [invoices]);
}
const total = (list: Payment[]) => list.reduce((n, p) => n + p.amount, 0);
const byMethod = (list: Payment[]) => METHODS.map((m) => ({ label: m, value: total(list.filter((p) => p.method === m)) })).filter((x) => x.value > 0);

export function FinanceDashboard() {
  const invoices = useBranchList("invoices");
  const refunds = useBranchList("refunds").filter((r) => r.status === "Requested");
  const payments = usePayments();
  const days = within(useDays(), { from: addDays(today(), -29), to: today() });
  const open = invoices.filter((i) => invoiceDue(i) > 0);
  const overdue = open.filter((i) => paymentStatus(i) === "Overdue");
  const todays = payments.filter((p) => dayOfPayment(p) === today());
  return (
    <Page title="Finance" description={`Collections and dues for ${fmtDate(today())}. No payment gateway is connected.`}>
      <Kpis columns={5} items={[
        { label: "Collected today", value: inr(total(todays)), note: plural(todays.length, "payment") },
        { label: "Revenue, 30 days", value: inr(sum(days, "revenue")), note: "Sample totals, plus today" },
        { label: "Pending invoices", value: num(open.length), note: `${overdue.length} overdue`, tone: overdue.length ? "bad" : undefined },
        { label: "Outstanding", value: inr(open.reduce((n, i) => n + invoiceDue(i), 0)) },
        { label: "Refund requests", value: num(refunds.length), note: refunds.length ? inr(refunds.reduce((n, r) => n + r.amount, 0)) : "None waiting" },
      ]} />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Section title="Revenue trend" description="Money received each day, last 30 days" action={<GoTo screen="finance-reports">Open reports</GoTo>}>
          <LineChart data={days.map((d) => ({ day: fmtDay(d.date), revenue: d.revenue }))} x="day" title="Revenue each day" series={[{ key: "revenue", label: "Revenue" }]} hideCaption area height={240} format={inr} formatAxis={inrShort} />
        </Section>
        <Section title="Payment methods" description="All recorded payments"><DonutChart title="Payment methods" data={byMethod(payments)} format={inr} /></Section>
      </div>
      <RefundQueue always />
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Overdue first" action={<GoTo screen="outstanding">All outstanding</GoTo>}>
          {open.length ? <ul className="rows">{[...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5).map((i) => <li key={i.id}><span className="grid min-w-0 flex-1">{i.patientName}<small className="quiet">{i.id}, due {fmtDate(i.dueDate)}</small></span><span className="num font-medium">{inr(invoiceDue(i))}</span><StatusBadge status={paymentStatus(i)} /></li>)}</ul> : <div className="panel"><EmptyState icon="check-circle" title="Everything is paid" /></div>}
        </Section>
        <Section title="Latest payments" action={<GoTo screen="payments">All payments</GoTo>}>
          <ul className="rows">{payments.slice(0, 5).map((p) => <li key={p.id}><span className="grid min-w-0 flex-1">{p.patientName}<small className="quiet">{p.method}, {fmtDateTime(p.at)}</small></span><span className="num font-medium">{inr(p.amount)}</span></li>)}</ul>
        </Section>
      </div>
    </Page>
  );
}

export const InvoicesPage = BillingPage;

export function PaymentsPage() {
  const can = useCan();
  const payments = usePayments();
  const { range, control } = usePeriod("month");
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState("");
  const rows = payments.filter((p) => dayOfPayment(p) >= range.from && dayOfPayment(p) <= range.to && (!method || p.method === method) && matches(query, p.patientName, p.invoiceId, p.reference));
  const columns: Col<Received>[] = [
    { id: "patient", header: "Patient", sort: (p) => p.patientName, cell: (p) => <span className="grid">{p.patientName}<small className="quiet num">{p.invoiceId}</small></span> },
    { id: "at", header: "Received", hide: "sm", sort: (p) => p.at, cell: (p) => fmtDateTime(p.at) },
    { id: "method", header: "Method", sort: (p) => p.method, cell: (p) => p.method },
    { id: "ref", header: "Reference", hide: "lg", cell: (p) => p.reference ?? <span className="quiet">None</span> },
    { id: "amount", header: "Amount", align: "end", sort: (p) => p.amount, cell: (p) => <span className={`num font-medium ${p.amount < 0 ? "text-danger" : ""}`}>{inr(p.amount)}</span> },
  ];
  return (
    <Page title="Payments" description="Money in, and refunds going out. To record one, open its invoice." actions={can("billing.export") && <Button icon="download" disabled={!rows.length} onClick={() => { downloadCsv(`payments-${today()}.csv`, rows.map((p) => ({ Invoice: p.invoiceId, Patient: p.patientName, Received: p.at, Method: p.method, Reference: p.reference, Amount: p.amount }))); toast.success(`Exported ${plural(rows.length, "payment")}`); }}>Export</Button>}>
      <div className="grid gap-4">
        {control}
        <Kpis items={METHODS.map((m) => ({ label: m, value: inr(total(rows.filter((p) => p.method === m))), note: plural(rows.filter((p) => p.method === m).length, "payment") }))} />
      </div>
      <div className="grid gap-4">
        <Toolbar search={query} onSearch={setQuery} placeholder="Search patient, invoice or reference"><FilterSelect label="Payment method" all="Any method" value={method} onChange={setMethod} options={METHODS} /></Toolbar>
        <RecordTable key={query + method + range.from + range.to} label="Payments" rows={rows} rowId={(p) => p.id} columns={columns} initialSort={{ id: "at", desc: true }} empty={<EmptyState icon="rupee" title="No payment in these dates" />} />
      </div>
    </Page>
  );
}

export function RefundsPage() {
  const refunds = useBranchList("refunds");
  const invoices = useBranchList("invoices");
  const [status, setStatus] = useState("");
  const paid = refunds.filter((r) => r.status === "Approved").reduce((n, r) => n + r.amount, 0);
  return (
    <Page title="Refunds" description="To ask for a refund, open the invoice and press Request refund.">
      <Kpis columns={3} items={[{ label: "Waiting", value: num(refunds.filter((r) => r.status === "Requested").length) }, { label: "Paid back", value: inr(paid), note: `${pct(paid, invoices.reduce((n, i) => n + invoicePaid(i), 0))} of money received` }, { label: "Rejected", value: num(refunds.filter((r) => r.status === "Rejected").length) }]} />
      <RefundQueue always />
      <Section title="All refunds" action={<FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={["Requested", "Approved", "Rejected"]} />}>
        <RefundsTable key={status} rows={refunds.filter((r) => !status || r.status === status)} />
      </Section>
    </Page>
  );
}

const AGES: [string, (late: number) => boolean][] = [["Not due yet", (n) => n <= 0], ["1 to 7 days late", (n) => n > 0 && n <= 7], ["8 to 30 days late", (n) => n > 7 && n <= 30], ["Over 30 days late", (n) => n > 30]];

export function OutstandingPage() {
  const open = useBranchList("invoices").filter((i) => invoiceDue(i) > 0);
  const late = (due: string) => daysBetween(due, today());
  const amount = (test: (n: number) => boolean) => open.filter((i) => test(late(i.dueDate))).reduce((n, i) => n + invoiceDue(i), 0);
  return (
    <Page title="Outstanding Payments" description="Invoices with a balance, by how late they are. Open one to record a payment.">
      <Kpis items={AGES.map(([label, test], n) => ({ label, value: inr(amount(test)), note: plural(open.filter((i) => test(late(i.dueDate))).length, "invoice"), tone: n > 1 && amount(test) ? "bad" as const : undefined }))} />
      <InvoicesTable rows={open} />
    </Page>
  );
}

export function FinanceReportsPage() {
  const can = useCan();
  const { range, control } = usePeriod("month");
  const days = within(useDays(), range);
  const branches = useList("branches");
  const payments = usePayments();
  const invoices = useBranchList("invoices").filter((i) => i.date >= range.from && i.date <= range.to);
  const inRange = payments.filter((p) => dayOfPayment(p) >= range.from && dayOfPayment(p) <= range.to);
  const billed = invoices.reduce((n, i) => n + invoiceTotal(i), 0);
  const chart = days.map((d) => ({ day: fmtDay(d.date), revenue: d.revenue }));
  const Amounts = chart.length <= 14 ? BarChart : LineChart;
  return (
    <Page title="Financial Reports" description="Reconciliation uses the invoices in this demo. The trend adds sample totals for earlier days." actions={can("billing.export") && <Button icon="download" onClick={() => { downloadCsv(`revenue-${range.from}-to-${range.to}.csv`, days.map((d) => ({ Date: d.date, Revenue: d.revenue }))); toast.success("Report exported"); }}>Export report</Button>}>
      {control}
      <Section title="Revenue" description={`${inr(sum(days, "revenue"))} received`}><Amounts data={chart} x="day" title="Revenue each day" series={[{ key: "revenue", label: "Revenue" }]} hideCaption height={264} format={inr} formatAxis={inrShort} /></Section>
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Reconciliation" description="Do the invoices and the payments agree?">
          <Table label="Reconciliation">
            <tbody>
              <tr><td>Billed on invoices in these dates</td><td data-align="end" className="num">{inr(billed)}</td></tr>
              <tr><td>Paid on those invoices</td><td data-align="end" className="num">{inr(invoices.reduce((n, i) => n + invoicePaid(i), 0))}</td></tr>
              <tr><td>Still due on them</td><td data-align="end" className="num">{inr(invoices.reduce((n, i) => n + invoiceDue(i), 0))}</td></tr>
              <tr><td>Refunds paid out in these dates</td><td data-align="end" className="num">{inr(-total(inRange.filter((p) => p.amount < 0)))}</td></tr>
              <tr><td><strong className="font-medium">All payments in these dates, after refunds</strong></td><td data-align="end" className="num"><strong className="font-medium">{inr(total(inRange))}</strong></td></tr>
            </tbody>
          </Table>
        </Section>
        <Section title="By payment method" description="Match these with the till and the bank statement">{byMethod(inRange).length ? <BarList title="Payment methods" valueLabel="Received" format={inr} items={byMethod(inRange)} /> : <div className="panel"><EmptyState icon="rupee" title="No payment in these dates" /></div>}</Section>
      </div>
      <Section title="By branch">
        <Table label="Revenue by branch">
          <thead><tr><th scope="col">Branch</th><th scope="col" data-align="end">Invoices</th><th scope="col" data-align="end">Billed</th><th scope="col" data-align="end">Due</th></tr></thead>
          <tbody>{branches.map((b) => { const list = invoices.filter((i) => i.branchId === b.id); return <tr key={b.id}><td>{b.name}</td><td data-align="end" className="num">{list.length}</td><td data-align="end" className="num">{inr(list.reduce((n, i) => n + invoiceTotal(i), 0))}</td><td data-align="end" className="num">{inr(list.reduce((n, i) => n + invoiceDue(i), 0))}</td></tr>; })}</tbody>
        </Table>
      </Section>
    </Page>
  );
}
