"use client";

import { useState } from "react";
import { Button, EmptyState, toast, useConfirm } from "neev";
import { FormDialog, FormGrid, NumberInput, PhoneField, SelectField, TextField } from "@/components/ui/form";
import { Section } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { FilterSelect, matches, RowMenu, Toolbar } from "@/components/ui/toolbar";
import { useList } from "@/hooks/use-data";
import { useCan } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { isExpiring, stockStatus } from "@/lib/inventory";
import { moveStock } from "@/lib/services/operations";
import { downloadCsv } from "@/lib/utils/csv";
import { today } from "@/lib/utils/dates";
import { fmtDate, fmtDateTime, inr, num, plural } from "@/lib/utils/format";
import { stockSchema, supplierSchema } from "@/lib/validations";
import type { Product, StockMovement, Supplier } from "@/types";

// Lists that the store, the pharmacy and the inventory pages share. Each person sees their own part of the stock.

export function Products({ onEdit, onStock }: { onEdit: (p: Product) => void; onStock: (p: Product) => void }) {
  const can = useCan();
  const products = useList("products");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [confirm, confirmDialog] = useConfirm();
  const rows = products.filter((p) => matches(query, p.name, p.sku, p.batch, p.manufacturer) && (!category || p.category === category) && (!status || (status === "Expiring soon" ? isExpiring(p) : stockStatus(p) === status)));
  const columns: Col<Product>[] = [
    { id: "name", header: "Product", sort: (p) => p.name, cell: (p) => <span className="grid"><strong className="font-medium">{p.name}</strong><small className="quiet">{p.sku}, {p.category}</small></span> },
    { id: "batch", header: "Batch", hide: "lg", cell: (p) => <span className="num">{p.batch}</span> },
    { id: "maker", header: "Manufacturer", hide: "lg", sort: (p) => p.manufacturer, cell: (p) => p.manufacturer },
    { id: "buy", header: "Buy", hide: "lg", align: "end", sort: (p) => p.purchasePrice, cell: (p) => <span className="num">{inr(p.purchasePrice)}</span> },
    { id: "sell", header: "Sell", hide: "sm", align: "end", sort: (p) => p.sellingPrice, cell: (p) => <span className="num">{inr(p.sellingPrice)}</span> },
    { id: "qty", header: "In stock", align: "end", sort: (p) => p.quantity, cell: (p) => <span className="num">{num(p.quantity)}</span> },
    { id: "expiry", header: "Expires", hide: "sm", sort: (p) => p.expiry, cell: (p) => <span className={`num ${isExpiring(p) ? "text-warning" : ""}`}>{fmtDate(p.expiry)}</span> },
    { id: "status", header: "Status", sort: (p) => stockStatus(p), cell: (p) => <StatusBadge status={stockStatus(p)} /> },
    { id: "actions", header: "Actions", quiet: true, align: "end", cell: (p) => <RowMenu label={`Actions for ${p.name}`} actions={[{ label: "Add or remove stock", allow: can("inventory.manage_stock"), icon: "plus", onSelect: () => onStock(p) }, { label: "Edit product", allow: can("inventory.edit"), icon: "edit", onSelect: () => onEdit(p) }, "-", { label: "Delete", allow: can("inventory.edit"), icon: "trash", danger: true, onSelect: async () => { if (await confirm({ title: `Delete ${p.name}?`, description: "Its stock history stays.", confirmLabel: "Delete product", tone: "danger" })) { await api.products.remove(p.id); toast(`Deleted ${p.name}`); } } }]} /> },
  ];
  return (
    <div className="grid gap-4">
      <Toolbar search={query} onSearch={setQuery} placeholder="Search product, SKU or batch" onClear={category || status ? () => { setCategory(""); setStatus(""); } : undefined}>
        <FilterSelect label="Category" all="All categories" value={category} onChange={setCategory} options={[...new Set(products.map((p) => p.category))].sort()} />
        <FilterSelect label="Stock status" all="Any stock" value={status} onChange={setStatus} options={["In stock", "Low stock", "Out of stock", "Expiring soon"]} />
        {can("reports.export") && <Button icon="download" disabled={!rows.length} onClick={() => { downloadCsv(`inventory-${today()}.csv`, rows.map((p) => ({ Product: p.name, SKU: p.sku, Category: p.category, Batch: p.batch, Manufacturer: p.manufacturer, "Purchase price": p.purchasePrice, "Selling price": p.sellingPrice, Quantity: p.quantity, Expiry: p.expiry, Status: stockStatus(p) }))); toast.success(`Exported ${plural(rows.length, "product")}`); }}>Export</Button>}
      </Toolbar>
      <RecordTable key={query + category + status} label="Products" rows={rows} rowId={(p) => p.id} columns={columns} initialSort={{ id: "name" }} onOpen={can("inventory.edit") ? onEdit : undefined} />
      {confirmDialog}
    </div>
  );
}

export function Alerts({ title, none, items, detail, badge, action }: { title: string; none: string; items: Product[]; detail: (p: Product) => string; badge: (p: Product) => React.ReactNode; action: (p: Product) => React.ReactNode }) {
  return (
    <Section title={title}>
      {items.length ? <ul className="rows">{items.map((p) => <li key={p.id}><span className="grid min-w-0 flex-1"><span className="truncate">{p.name}</span><small className="quiet">{detail(p)}</small></span>{badge(p)}{action(p)}</li>)}</ul> : <div className="panel"><EmptyState icon="check-circle" title={none} /></div>}
    </Section>
  );
}

export function StockForm({ product: p, start, onClose }: { product: Product; start?: { type: "In" | "Out" | "Adjustment"; quantity: number; reason: string }; onClose: () => void }) {
  return (
    <FormDialog
      open onClose={onClose} size="md" title="Add or remove stock" description={`${p.name}. ${num(p.quantity)} in stock now.`} schema={stockSchema} defaults={start ?? { type: "In", quantity: undefined as unknown as number, reason: "" }} submitLabel="Save stock"
      onSubmit={async (v) => {
        if (v.type !== "Adjustment" && v.quantity < 0) throw new Error("Enter a quantity above zero. Use Adjustment for corrections below zero.");
        const change = v.type === "Out" ? -v.quantity : v.quantity;
        if (p.quantity + change < 0) throw new Error(`Only ${num(p.quantity)} are in stock.`);
        await moveStock(p, v.type, change, v.reason);
        toast.success("Stock updated", { description: `${p.name}: ${num(p.quantity + change)} in stock` });
      }}
    >
      <FormGrid>
        <SelectField name="type" label="What happened" options={[{ value: "In", label: "Stock came in" }, { value: "Out", label: "Stock went out" }, { value: "Adjustment", label: "Correct the count (+ or −)" }]} />
        <NumberInput name="quantity" label="Quantity" />
        <TextField name="reason" label="Reason" placeholder="New delivery, damaged, issued to ward" wide />
      </FormGrid>
    </FormDialog>
  );
}

export function Movements() {
  const movements = useList("movements");
  const [type, setType] = useState("");
  const [query, setQuery] = useState("");
  const rows = movements.filter((m) => (!type || m.type === type) && matches(query, m.productName, m.reason, m.by));
  const columns: Col<StockMovement>[] = [
    { id: "product", header: "Product", sort: (m) => m.productName, cell: (m) => m.productName },
    { id: "at", header: "When", hide: "sm", sort: (m) => m.at, cell: (m) => <span className="num">{fmtDateTime(m.at)}</span> },
    { id: "qty", header: "Change", align: "end", sort: (m) => m.quantity, cell: (m) => <span className={`num font-medium ${m.quantity > 0 ? "text-success" : ""}`}>{m.quantity > 0 ? "+" : "−"}{num(Math.abs(m.quantity))}</span> },
    { id: "reason", header: "Reason", cell: (m) => m.reason },
    { id: "by", header: "By", hide: "sm", sort: (m) => m.by, cell: (m) => m.by },
  ];
  return (
    <div className="grid gap-4">
      <Toolbar search={query} onSearch={setQuery} placeholder="Search product, reason or person"><FilterSelect label="Kind of change" all="All changes" value={type} onChange={setType} options={["In", "Out", "Adjustment"]} /></Toolbar>
      <RecordTable key={type + query} label="Stock history" rows={rows} rowId={(m) => m.id} columns={columns} initialSort={{ id: "at", desc: true }} />
    </div>
  );
}

export function Suppliers() {
  const can = useCan();
  const suppliers = useList("suppliers");
  const products = useList("products");
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);
  const [confirm, confirmDialog] = useConfirm();
  const s = editing === "new" ? undefined : editing;
  const columns: Col<Supplier>[] = [
    { id: "name", header: "Supplier", sort: (x) => x.name, cell: (x) => <span className="grid"><strong className="font-medium">{x.name}</strong><small className="quiet">{x.city}</small></span> },
    { id: "contact", header: "Contact", hide: "sm", cell: (x) => <span className="grid">{x.contact}<small className="quiet num">{x.phone}</small></span> },
    { id: "products", header: "Products", hide: "lg", align: "end", sort: (x) => products.filter((p) => p.supplierId === x.id).length, cell: (x) => products.filter((p) => p.supplierId === x.id).length },
    { id: "lead", header: "Delivers in", hide: "sm", align: "end", sort: (x) => x.leadDays, cell: (x) => plural(x.leadDays, "day") },
    { id: "status", header: "Status", sort: (x) => x.status, cell: (x) => <StatusBadge status={x.status} /> },
    { id: "actions", header: "Actions", quiet: true, align: "end", cell: (x) => <RowMenu label={`Actions for ${x.name}`} actions={[{ label: "Edit", allow: can("inventory.edit"), icon: "edit", onSelect: () => setEditing(x) }, "-", { label: "Delete", allow: can("inventory.edit"), icon: "trash", danger: true, onSelect: async () => {
      if (products.some((p) => p.supplierId === x.id)) return void toast.warning(`${x.name} still supplies products`, { description: "Give those products another supplier first." });
      if (await confirm({ title: `Delete ${x.name}?`, confirmLabel: "Delete supplier", tone: "danger" })) { await api.suppliers.remove(x.id); toast(`Deleted ${x.name}`); }
    } }]} /> },
  ];
  return (
    <div className="grid gap-4">
      {can("inventory.create") && <div className="flex justify-end"><Button icon="plus" onClick={() => setEditing("new")}>Add supplier</Button></div>}
      <RecordTable label="Suppliers" rows={suppliers} rowId={(x) => x.id} columns={columns} onOpen={can("inventory.edit") ? setEditing : undefined} />
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={s ? `Edit ${s.name}` : "Add a supplier"} schema={supplierSchema} submitLabel={s ? "Save changes" : "Add supplier"} defaults={{ name: s?.name ?? "", contact: s?.contact ?? "", phone: s?.phone ?? "", email: s?.email ?? "", city: s?.city ?? "", leadDays: s?.leadDays ?? 3, status: s?.status ?? "Active" }} onSubmit={async (v) => { if (s) await api.suppliers.update(s.id, v); else await api.suppliers.create(v); toast.success(s ? "Changes saved" : `Added ${v.name}`); }}>
        <FormGrid><TextField name="name" label="Name" wide /><TextField name="contact" label="Contact person" /><PhoneField name="phone" label="Phone" /><TextField name="email" label="Email" type="email" /><TextField name="city" label="City" /><NumberInput name="leadDays" label="Delivery time, in days" /><SelectField name="status" label="Status" options={["Active", "Inactive"]} /></FormGrid>
      </FormDialog>
      {confirmDialog}
    </div>
  );
}

