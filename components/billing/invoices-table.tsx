"use client";

import { useState } from "react";
import { EmptyState } from "neev";
import { Person } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { useList } from "@/hooks/use-data";
import { invoiceDue, invoiceTotal, paymentStatus } from "@/lib/billing";
import { fmtDate, inr } from "@/lib/utils/format";
import type { Invoice } from "@/types";
import { InvoiceDrawer } from "./invoice-drawer";

export function InvoicesTable({ rows, hidePatient }: { rows: Invoice[]; hidePatient?: boolean }) {
  const invoices = useList("invoices");
  const [openId, setOpenId] = useState<string>();
  const current = invoices.find((i) => i.id === openId);
  const columns: Col<Invoice>[] = [
    { id: "patient", header: "Patient", sort: (i) => i.patientName, cell: (i) => <Person name={i.patientName} detail={i.id} /> },
    { id: "id", header: "Invoice", hide: hidePatient ? undefined : "lg", sort: (i) => i.id, cell: (i) => <span className="num">{i.id}</span> },
    { id: "date", header: "Date", hide: hidePatient ? undefined : "sm", sort: (i) => i.date, cell: (i) => fmtDate(i.date) },
    { id: "method", header: "Paid by", hide: "lg", cell: (i) => [...new Set(i.payments.map((p) => p.method))].join(", ") || <span className="quiet">Not paid yet</span> },
    { id: "total", header: "Total", align: "end", sort: invoiceTotal, cell: (i) => <span className="num font-medium">{inr(invoiceTotal(i))}</span> },
    { id: "due", header: "Due", hide: "sm", align: "end", sort: invoiceDue, cell: (i) => <span className="num">{inr(invoiceDue(i))}</span> },
    { id: "status", header: "Status", sort: (i) => paymentStatus(i), cell: (i) => <StatusBadge status={paymentStatus(i)} /> },
  ];
  return (
    <>
      <RecordTable label="Invoices" rows={rows} rowId={(i) => i.id} columns={hidePatient ? columns.slice(1) : columns.filter((c) => c.id !== "id")} initialSort={{ id: "date", desc: true }} onOpen={(i) => setOpenId(i.id)} empty={<EmptyState icon="rupee" title={hidePatient ? "No invoices for this patient" : "No invoices match"} description={hidePatient ? undefined : "Change the search or the filters."} />} />
      {current && <InvoiceDrawer invoice={current} onClose={() => setOpenId(undefined)} />}
    </>
  );
}
