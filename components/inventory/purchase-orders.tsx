"use client";

import { useState } from "react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { Button, Drawer, toast } from "neev";
import { useCan } from "@/hooks/use-session";
import { DateField, FormDialog, FormGrid, NumberInput, SelectField, toOptions } from "@/components/ui/form";
import { Facts } from "@/components/ui/layout";
import { RecordTable, type Col } from "@/components/ui/record-table";
import { StatusBadge } from "@/components/ui/status";
import { useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { stockStatus } from "@/lib/inventory";
import { receiveOrder } from "@/lib/services/operations";
import { addDays, today } from "@/lib/utils/dates";
import { fmtDate, inr, num, plural } from "@/lib/utils/format";
import { orderSchema } from "@/lib/validations";
import { myName } from "@/store/session";
import type { PurchaseOrder } from "@/types";

const total = (o: PurchaseOrder) => o.items.reduce((n, i) => n + i.quantity * i.price, 0);

export function PurchaseOrders() {
  const manage = useCan()("inventory.manage_purchase_orders");
  const orders = useList("purchaseOrders");
  const supplier = useLookup("suppliers");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string>();
  const current = orders.find((o) => o.id === openId);
  const columns: Col<PurchaseOrder>[] = [
    { id: "id", header: "Order", sort: (o) => o.id, cell: (o) => <span className="grid"><strong className="num font-medium">{o.id}</strong><small className="quiet">{supplier(o.supplierId)?.name}</small></span> },
    { id: "items", header: "Items", hide: "sm", cell: (o) => plural(o.items.length, "product") },
    { id: "by", header: "Made by", hide: "lg", sort: (o) => o.createdBy, cell: (o) => o.createdBy },
    { id: "expected", header: "Expected", hide: "sm", sort: (o) => o.expectedOn, cell: (o) => fmtDate(o.expectedOn) },
    { id: "total", header: "Total", align: "end", sort: total, cell: (o) => <span className="num font-medium">{inr(total(o))}</span> },
    { id: "status", header: "Status", sort: (o) => o.status, cell: (o) => <StatusBadge status={o.status} /> },
  ];
  const set = async (o: PurchaseOrder, status: PurchaseOrder["status"], message: string) => { await api.purchaseOrders.update(o.id, { status }); toast.success(message, { description: o.id }); };

  return (
    <div className="grid gap-4">
      {manage && <div className="flex justify-end"><Button icon="plus" onClick={() => setCreating(true)}>New purchase order</Button></div>}
      <RecordTable label="Purchase orders" rows={orders} rowId={(o) => o.id} columns={columns} initialSort={{ id: "id", desc: true }} onOpen={(o) => setOpenId(o.id)} />
      {creating && <OrderForm onClose={() => setCreating(false)} />}
      {current && (
        <Drawer
          open onOpenChange={(o) => !o && setOpenId(undefined)} title={current.id} description={supplier(current.supplierId)?.name}
          footer={!manage ? undefined : current.status === "Draft" ? <div className="flex gap-2"><Button variant="primary" onClick={() => set(current, "Ordered", "Marked as ordered")}>Mark as ordered</Button><Button onClick={() => set(current, "Cancelled", "Order cancelled")}>Cancel order</Button></div>
            : current.status === "Ordered" ? <div className="flex gap-2"><Button variant="primary" onClick={async () => { await receiveOrder(current); toast.success("Stock added", { description: `${plural(current.items.length, "product")} from ${current.id}` }); }}>Receive stock</Button><Button onClick={() => set(current, "Cancelled", "Order cancelled")}>Cancel order</Button></div> : undefined}
        >
          <div className="grid gap-6">
            <Facts items={[["Status", <StatusBadge key="s" status={current.status} />], ["Made by", current.createdBy], ["Created", fmtDate(current.createdOn)], ["Expected", fmtDate(current.expectedOn)]]} />
            <ul className="rows">
              {current.items.map((i) => <li key={i.productId}><span className="grid flex-1">{i.name}<small className="quiet">{num(i.quantity)} at {inr(i.price)}</small></span><span className="num">{inr(i.quantity * i.price)}</span></li>)}
              <li><strong className="flex-1 font-medium">Total</strong><strong className="num font-medium">{inr(total(current))}</strong></li>
            </ul>
          </div>
        </Drawer>
      )}
    </div>
  );
}

function OrderForm({ onClose }: { onClose: () => void }) {
  const products = useList("products");
  const suppliers = useList("suppliers").filter((s) => s.status === "Active");
  return (
    <FormDialog
      open onClose={onClose} title="New purchase order" description="Saved as a draft. Demo orders are not sent to anyone." schema={orderSchema} defaults={{ supplierId: "", expectedOn: addDays(today(), 3), items: [] }} submitLabel="Save draft"
      onSubmit={async (v) => {
        const saved = await api.purchaseOrders.create({ ...v, status: "Draft", createdOn: today(), createdBy: myName(), items: v.items.map((i) => { const p = products.find((x) => x.id === i.productId)!; return { ...i, name: p.name, price: p.purchasePrice }; }) });
        toast.success(`Saved ${saved.id}`, { description: "Open it to mark it as ordered." });
      }}
    >
      <OrderFields suppliers={toOptions(suppliers)} />
    </FormDialog>
  );
}

function OrderFields({ suppliers }: { suppliers: ReturnType<typeof toOptions> }) {
  const products = useList("products");
  const { control, setValue, formState } = useFormContext<{ supplierId: string; items: { productId: string; quantity: number }[] }>();
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const [supplierId, items] = useWatch({ control, name: ["supplierId", "items"] });
  const theirs = products.filter((p) => p.supplierId === supplierId);
  const amount = items.reduce((n, i) => n + (products.find((p) => p.id === i.productId)?.purchasePrice ?? 0) * (i.quantity || 0), 0);
  // Choosing a supplier fills in what is running low from them.
  const pick = (id: string) => setValue("items", products.filter((p) => p.supplierId === id && stockStatus(p) !== "In stock").map((p) => ({ productId: p.id, quantity: Math.max(p.reorderLevel * 2 - p.quantity, 1) })));
  const problem = formState.errors.items?.message ?? formState.errors.items?.root?.message;
  return (
    <>
      <FormGrid>
        <SelectField name="supplierId" label="Supplier" placeholder="Choose" options={suppliers} onPick={pick} />
        <DateField name="expectedOn" label="Expected on" min={today()} />
      </FormGrid>
      {supplierId && (
        <fieldset className="m-0 grid gap-3 border-0 p-0">
          <legend className="mb-2 p-0 font-medium">Products</legend>
          {fields.map((f, i) => <div key={f.id} className="grid items-start gap-3 grid-cols-[minmax(0,1fr)_6.5rem_auto]"><SelectField name={`items.${i}.productId`} label="Product" placeholder="Choose" options={toOptions(theirs)} /><NumberInput name={`items.${i}.quantity`} label="Quantity" /><Button className="mt-6" size="icon" variant="ghost" icon="trash" aria-label="Remove this product" onClick={() => remove(i)} /></div>)}
          {problem && <p className="m-0 text-sm text-danger" role="alert">{problem}</p>}
          <div className="flex items-center justify-between"><Button size="sm" icon="plus" onClick={() => append({ productId: "", quantity: 1 })}>Add product</Button><span>Total <strong className="num font-medium">{inr(amount)}</strong></span></div>
        </fieldset>
      )}
    </>
  );
}
