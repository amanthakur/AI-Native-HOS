"use client";

import { useState } from "react";
import { BarList, Button, EmptyState, StageBars, toast } from "neev";
import { Kpis, Page, Section } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect, matches, Toolbar } from "@/components/ui/toolbar";
import { useList } from "@/hooks/use-data";
import { useCan, useSession } from "@/hooks/use-session";
import { daysToExpiry, EXPIRY_WINDOW, isExpiring, stockStatus, stockValue } from "@/lib/inventory";
import { downloadCsv } from "@/lib/utils/csv";
import { addDays, toISO, today } from "@/lib/utils/dates";
import { fmtDate, inr, num, plural } from "@/lib/utils/format";
import type { Product } from "@/types";
import { ProductForm } from "./product-form";
import { PurchaseOrders } from "./purchase-orders";
import { Movements, Products, StockForm, Suppliers } from "./stock-lists";

// Pages the pharmacist and the inventory manager share. Each sees only their own part: medicines, or everything else.

const useWords = () => (useSession()?.scope === "medicines" ? { title: "Medicine Inventory", one: "medicine", add: "Add medicine" } : { title: "Products", one: "product", add: "Add product" });

export function ProductsPage() {
  const words = useWords();
  const can = useCan();
  const products = useList("products");
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [stocking, setStocking] = useState<Product | null>(null);
  return (
    <Page title={words.title} description={`${plural(products.length, words.one)}. Made-up makers and prices.`} actions={can("inventory.create") && <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>{words.add}</Button>}>
      <Products onEdit={setEditing} onStock={setStocking} />
      {editing && <ProductForm product={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {stocking && <StockForm product={stocking} onClose={() => setStocking(null)} />}
    </Page>
  );
}

const expiryState = (p: Product) => (daysToExpiry(p) < 0 ? "Expired" : daysToExpiry(p) <= EXPIRY_WINDOW ? "Expires soon" : "In stock");

export function BatchesPage() {
  const can = useCan();
  const products = useList("products").filter((p) => p.quantity > 0);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [stocking, setStocking] = useState<Product | null>(null);
  const rows = products.filter((p) => matches(query, p.name, p.batch, p.manufacturer) && (!state || expiryState(p) === state));
  const within = (days: number) => products.filter((p) => daysToExpiry(p) >= 0 && daysToExpiry(p) <= days);
  const columns: Col<Product>[] = [
    { id: "name", header: "Medicine", sort: (p) => p.name, cell: (p) => <span className="grid"><strong className="font-medium">{p.name}</strong><small className="quiet">{p.manufacturer}</small></span> },
    { id: "batch", header: "Batch", sort: (p) => p.batch, cell: (p) => <span className="num">{p.batch}</span> },
    { id: "qty", header: "In stock", align: "end", hide: "sm", sort: (p) => p.quantity, cell: (p) => <span className="num">{num(p.quantity)}</span> },
    { id: "value", header: "Value", align: "end", hide: "lg", sort: stockValue, cell: (p) => <span className="num">{inr(stockValue(p))}</span> },
    { id: "expiry", header: "Expires", sort: (p) => p.expiry, cell: (p) => <span className="grid"><span className="num">{fmtDate(p.expiry)}</span><small className="quiet">{daysToExpiry(p) < 0 ? `${plural(-daysToExpiry(p), "day")} ago` : `in ${plural(daysToExpiry(p), "day")}`}</small></span> },
    { id: "state", header: "Status", hide: "sm", sort: expiryState, cell: (p) => <StatusBadge status={expiryState(p)} /> },
    { id: "act", header: "Actions", quiet: true, align: "end", cell: (p) => can("inventory.manage_stock") && expiryState(p) !== "In stock" && <Button size="sm" onClick={() => setStocking(p)}>Write off</Button> },
  ];
  return (
    <Page title="Batches & Expiry" description="Use the ones at the top first.">
      <Kpis items={[
        { label: "Expired", value: num(products.filter((p) => daysToExpiry(p) < 0).length), note: "Take off the shelf", tone: products.some((p) => daysToExpiry(p) < 0) ? "bad" : undefined },
        { label: "Within 30 days", value: num(within(30).length), note: inr(within(30).reduce((n, p) => n + stockValue(p), 0)) },
        { label: `Within ${EXPIRY_WINDOW} days`, value: num(within(EXPIRY_WINDOW).length), note: inr(within(EXPIRY_WINDOW).reduce((n, p) => n + stockValue(p), 0)) },
        { label: "Batches in stock", value: num(products.length) },
      ]} />
      <div className="grid gap-4">
        <Toolbar search={query} onSearch={setQuery} placeholder="Search medicine or batch"><FilterSelect label="Expiry" all="Any expiry" value={state} onChange={setState} options={["Expired", "Expires soon"]} /></Toolbar>
        <RecordTable key={query + state} label="Batches" rows={rows} rowId={(p) => p.id} columns={columns} initialSort={{ id: "expiry" }} />
      </div>
      {stocking && <StockForm product={stocking} start={{ type: "Out", quantity: stocking.quantity, reason: "Expired, written off" }} onClose={() => setStocking(null)} />}
    </Page>
  );
}

export const MovementsPage = () => <Page title="Stock Movements" description="Every change to the stock, with who made it and why."><Movements /></Page>;
export const SuppliersPage = () => <Page title="Suppliers" description="Who delivers, and how long it takes."><Suppliers /></Page>;
export const PurchaseOrdersPage = () => <Page title="Purchase Orders" description="Drafts are not sent to anyone in this demo. Receiving an order adds its stock."><PurchaseOrders /></Page>;

export function StockReportsPage() {
  const can = useCan();
  const words = useWords();
  const products = useList("products");
  const movements = useList("movements");
  const orders = useList("purchaseOrders");
  const from = addDays(today(), -29);
  const recent = movements.filter((m) => toISO(new Date(m.at)) >= from);
  const used = [...recent.filter((m) => m.quantity < 0).reduce((map, m) => map.set(m.productName, (map.get(m.productName) ?? 0) - m.quantity), new Map<string, number>())].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  const groups = [...products.reduce((map, p) => map.set(p.category, (map.get(p.category) ?? 0) + stockValue(p)), new Map<string, number>())].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const low = products.filter((p) => stockStatus(p) !== "In stock");
  const count = (s: ReturnType<typeof stockStatus>) => products.filter((p) => stockStatus(p) === s).length;
  return (
    <Page title="Reports" description="From the records in this demo." actions={can("reports.export") && <Button icon="download" onClick={() => { downloadCsv(`stock-report-${today()}.csv`, products.map((p) => ({ Product: p.name, Category: p.category, Quantity: p.quantity, "Reorder level": p.reorderLevel, Value: stockValue(p), Expiry: p.expiry, Status: stockStatus(p) }))); toast.success("Report exported"); }}>Export report</Button>}>
      <Kpis items={[
        { label: "Stock value", value: inr(products.reduce((n, p) => n + stockValue(p), 0)), note: "At purchase price" },
        { label: "To reorder", value: num(low.length), note: inr(low.reduce((n, p) => n + Math.max(p.reorderLevel * 2 - p.quantity, 0) * p.purchasePrice, 0)) + " to refill" },
        { label: "Expiring soon", value: num(products.filter(isExpiring).length), note: `Within ${EXPIRY_WINDOW} days` },
        { label: "Orders not received", value: num(orders.filter((o) => o.status === "Draft" || o.status === "Ordered").length) },
      ]} />
      <Section title="Stock levels"><StageBars hideCaption title="Stock levels" unit={`${words.one}s`} format={num} stages={[{ label: "In stock", value: count("In stock"), color: "var(--nv-chart-1)" }, { label: "Low stock", value: count("Low stock"), color: "var(--nv-chart-3)" }, { label: "Out of stock", value: count("Out of stock"), color: "var(--nv-chart-2)" }]} /></Section>
      <div className="grid gap-8 xl:grid-cols-2">
        <Section title="Value by category"><BarList title="Value by category" valueLabel="Value" format={inr} items={groups} /></Section>
        <Section title="Used most" description="Stock that went out in the last 30 days">{used.length ? <BarList title="Used most" valueLabel="Units" format={num} items={used} /> : <div className="panel"><EmptyState icon="chart" title="Nothing went out yet" /></div>}</Section>
      </div>
    </Page>
  );
}
