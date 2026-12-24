"use client";

import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Button, EmptyState, toast } from "neev";
import { LowStock, OrderRows, RecentMovements, Requests } from "@/components/inventory/store-pages";
import { FormDialog, FormGrid, NumberInput, PickerField, SelectField } from "@/components/ui/form";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Section } from "@/components/ui/layout";
import { useList, useSettings } from "@/hooks/use-data";
import { useCan } from "@/hooks/use-session";
import { daysToExpiry, EXPIRY_WINDOW, isExpiring, stockStatus } from "@/lib/inventory";
import { sell } from "@/lib/services/supply";
import { toISO, today } from "@/lib/utils/dates";
import { fmtClock, inr, num, plural } from "@/lib/utils/format";
import { saleSchema } from "@/lib/validations";

export function PharmacyDashboard() {
  const can = useCan();
  const products = useList("products");
  const sales = useList("sales").filter((s) => toISO(new Date(s.at)) === today());
  const orders = useList("purchaseOrders").filter((o) => o.status === "Draft" || o.status === "Ordered");
  const [selling, setSelling] = useState(false);
  const count = (s: ReturnType<typeof stockStatus>) => products.filter((p) => stockStatus(p) === s).length;
  const expiring = products.filter(isExpiring).sort((a, b) => a.expiry.localeCompare(b.expiry));
  return (
    <Page title="Pharmacy" description="Medicines only. Supplies and equipment are with the store." actions={can("inventory.dispense") && <Button variant="primary" icon="plus" onClick={() => setSelling(true)}>Record a sale</Button>}>
      <Kpis columns={3} items={[
        { label: "Medicines", value: num(products.length) },
        { label: "Low stock", value: num(count("Low stock")), note: "Below the reorder level", tone: count("Low stock") ? "bad" : undefined },
        { label: "Out of stock", value: num(count("Out of stock")), note: count("Out of stock") ? "Reorder now" : "None", tone: count("Out of stock") ? "bad" : undefined },
        { label: "Expiring soon", value: num(expiring.length), note: `Within ${EXPIRY_WINDOW} days` },
        { label: "Sales today", value: inr(sales.reduce((n, s) => n + s.amount, 0)), note: plural(sales.length, "sale") },
        { label: "Open purchase orders", value: num(orders.length), note: `${orders.filter((o) => o.status === "Draft").length} still a draft` },
      ]} />
      <div className="grid gap-8 xl:grid-cols-2">
        <LowStock action={<GoTo screen="products">All medicines</GoTo>} />
        <Section title="Expiring first" action={<GoTo screen="batches">All batches</GoTo>}>
          {expiring.length ? <ul className="rows">{expiring.slice(0, 6).map((p) => <li key={p.id}><span className="grid min-w-0 flex-1"><span className="truncate">{p.name}</span><small className="quiet">Batch {p.batch}, {num(p.quantity)} in stock</small></span><span className={`num text-sm ${daysToExpiry(p) < 30 ? "text-danger" : "text-warning"}`}>{daysToExpiry(p) < 0 ? "Expired" : plural(daysToExpiry(p), "day")}</span></li>)}</ul> : <div className="panel"><EmptyState icon="check-circle" title={`Nothing expires in ${EXPIRY_WINDOW} days`} /></div>}
        </Section>
        <Section title="Sales today" description="What was sold, not who bought it">
          {sales.length ? <ul className="rows">{sales.slice(0, 6).map((s) => <li key={s.id}><span className="grid min-w-0 flex-1"><span className="truncate">{num(s.quantity)} × {s.productName}</span><small className="quiet">{fmtClock(s.at)}, {s.method}</small></span><span className="num font-medium">{inr(s.amount)}</span></li>)}</ul> : <div className="panel"><EmptyState icon="rupee" title="No sale yet today" /></div>}
        </Section>
        <Section title="Purchase orders" action={<GoTo screen="purchase-orders">All orders</GoTo>}><OrderRows /></Section>
      </div>
      <Requests />
      <RecentMovements />
      {selling && <SaleForm onClose={() => setSelling(false)} />}
    </Page>
  );
}

function SaleForm({ onClose }: { onClose: () => void }) {
  const products = useList("products").filter((p) => p.quantity > 0 && daysToExpiry(p) >= 0);
  const { methods } = useSettings().billing;
  return (
    <FormDialog open onClose={onClose} size="md" title="Record a sale" description="For counter sales and dispensing. No money moves in the demo." schema={saleSchema} submitLabel="Record sale" defaults={{ productId: "", quantity: 1, method: methods[0] ?? "UPI" }}
      onSubmit={async (v) => { const s = await sell(v.productId, v.quantity, v.method); toast.success("Sale recorded", { description: `${s.productName}, ${inr(s.amount)}` }); }}>
      <PickerField name="productId" label="Medicine" placeholder="Search by name" options={products.map((p) => ({ value: p.id, label: p.name, description: `${num(p.quantity)} in stock, ${inr(p.sellingPrice)} each` }))} />
      <FormGrid><NumberInput name="quantity" label="Quantity" /><SelectField name="method" label="Paid by" options={methods} /></FormGrid>
      <Amount />
    </FormDialog>
  );
}

function Amount() {
  const products = useList("products");
  const { control } = useFormContext<{ productId: string; quantity: number }>();
  const [id, quantity] = useWatch({ control, name: ["productId", "quantity"] });
  return <p className="m-0 flex justify-between border-t border-line pt-3">Total <strong className="num text-lg font-medium">{inr((products.find((p) => p.id === id)?.sellingPrice ?? 0) * (quantity || 0))}</strong></p>;
}
