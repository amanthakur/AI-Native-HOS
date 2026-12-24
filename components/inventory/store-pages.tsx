"use client";

import { useState } from "react";
import { Button, EmptyState, Meter, toast } from "neev";
import { GoTo } from "@/components/ui/go-to";
import { Kpis, Page, Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { matches, Toolbar } from "@/components/ui/toolbar";
import { useList, useLookup } from "@/hooks/use-data";
import { useCan } from "@/hooks/use-session";
import { stockStatus, stockValue } from "@/lib/inventory";
import { answerRequest } from "@/lib/services/supply";
import { fmtDate, fmtStamp, inr, num, plural } from "@/lib/utils/format";
import type { Product, StockMovement, StockRequest } from "@/types";
import { StockForm } from "./stock-lists";

export function StoreDashboard() {
  const products = useList("products");
  const orders = useList("purchaseOrders");
  const requests = useList("stockRequests").filter((r) => r.status === "Pending");
  const suppliers = useList("suppliers");
  const low = products.filter((p) => stockStatus(p) !== "In stock");
  const open = orders.filter((o) => o.status === "Draft" || o.status === "Ordered");
  return (
    <Page title="Store" description="Equipment and supplies for every branch. Medicines are with the pharmacy.">
      <Kpis items={[
        { label: "Products", value: num(products.length), note: `${inr(products.reduce((n, p) => n + stockValue(p), 0))} in stock` },
        { label: "Low or out of stock", value: num(low.length), tone: low.length ? "bad" : undefined, note: low.length ? "Order again" : "All above the reorder level" },
        { label: "Stock requests", value: num(requests.length), note: "Waiting for you" },
        { label: "Open purchase orders", value: num(open.length) },
      ]} />
      <Requests />
      <div className="grid gap-8 xl:grid-cols-2">
        <LowStock action={<GoTo screen="stock-levels">All stock levels</GoTo>} />
        <Section title="Purchase orders" action={<GoTo screen="purchase-orders">All orders</GoTo>}><OrderRows /></Section>
        <RecentMovements />
        <Section title="Suppliers" action={<GoTo screen="suppliers">All suppliers</GoTo>}>
          <ul className="rows">{suppliers.filter((s) => products.some((p) => p.supplierId === s.id)).map((s) => { const theirs = products.filter((p) => p.supplierId === s.id); return <li key={s.id}><span className="grid min-w-0 flex-1">{s.name}<small className="quiet">{plural(theirs.length, "product")}, {theirs.filter((p) => stockStatus(p) !== "In stock").length} running low</small></span><span className="quiet">Delivers in {plural(s.leadDays, "day")}</span></li>; })}</ul>
        </Section>
      </div>
    </Page>
  );
}

/** What wards and departments have asked for. */
export function Requests() {
  const can = useCan();
  const requests = useList("stockRequests");
  const product = useLookup("products");
  const waiting = requests.filter((r) => r.status === "Pending");
  const answer = async (r: StockRequest, yes: boolean) => {
    try {
      await answerRequest(r, yes);
      toast.success(yes ? "Stock issued" : "Request rejected", { description: `${r.productName}, ${r.department}` });
    } catch (e) {
      toast.error("Not issued", { description: (e as Error).message });
    }
  };
  return (
    <Section title="Stock requests" description="Issuing one takes it out of stock.">
      {waiting.length ? (
        <ul className="rows">
          {waiting.map((r) => (
            <li key={r.id} className="flex-wrap">
              <span className="grid min-w-0 flex-[1_1_12rem]"><span>{num(r.quantity)} × {r.productName}</span><small className="quiet">{r.department}, {r.requestedBy}, {fmtStamp(r.at)}. {num(product(r.productId)?.quantity ?? 0)} in stock</small></span>
              {can("inventory.manage_stock") ? <span className="flex gap-2"><Button size="sm" variant="primary" onClick={() => void answer(r, true)}>Issue</Button><Button size="sm" onClick={() => void answer(r, false)}>Reject</Button></span> : <StatusBadge status={r.status} />}
            </li>
          ))}
        </ul>
      ) : <div className="panel"><EmptyState icon="check-circle" title="No request is waiting" /></div>}
    </Section>
  );
}

/** What to order again, emptiest first. */
export function LowStock({ action }: { action?: React.ReactNode }) {
  const low = useList("products").filter((p) => stockStatus(p) !== "In stock").sort((a, b) => a.quantity / a.reorderLevel - b.quantity / b.reorderLevel);
  return (
    <Section title="Running low" action={action}>
      {low.length ? <ul className="rows">{low.slice(0, 6).map((p) => <li key={p.id}><span className="grid min-w-0 flex-1"><span className="truncate">{p.name}</span><small className="quiet">{num(p.quantity)} left, reorder at {num(p.reorderLevel)}</small></span><StatusBadge status={stockStatus(p)} /></li>)}</ul> : <div className="panel"><EmptyState icon="check-circle" title="Everything is above its reorder level" /></div>}
    </Section>
  );
}

export function OrderRows() {
  const orders = useList("purchaseOrders").filter((o) => o.status === "Draft" || o.status === "Ordered");
  const supplier = useLookup("suppliers");
  if (!orders.length) return <div className="panel"><EmptyState icon="check-circle" title="No open orders" /></div>;
  return <ul className="rows">{orders.slice(0, 5).map((o) => <li key={o.id}><span className="grid min-w-0 flex-1"><span className="num">{o.id}</span><small className="quiet">{supplier(o.supplierId)?.name}, expected {fmtDate(o.expectedOn)}</small></span><StatusBadge status={o.status} /></li>)}</ul>;
}

export function RecentMovements() {
  const movements: StockMovement[] = [...useList("movements")].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  return (
    <Section title="Recent stock movements" action={<GoTo screen="movements">All movements</GoTo>}>
      {movements.length ? <ul className="rows">{movements.map((m) => <li key={m.id}><span className="grid min-w-0 flex-1"><span className="truncate">{m.productName}</span><small className="quiet">{m.reason}, {fmtStamp(m.at)}</small></span><span className={`num font-medium ${m.quantity > 0 ? "text-success" : ""}`}>{m.quantity > 0 ? "+" : "−"}{num(Math.abs(m.quantity))}</span></li>)}</ul> : <div className="panel"><EmptyState icon="box" title="No movements yet" /></div>}
    </Section>
  );
}

export function StockLevelsPage() {
  const can = useCan();
  const products = useList("products");
  const [query, setQuery] = useState("");
  const [stocking, setStocking] = useState<Product | null>(null);
  const groups = [...new Set(products.map((p) => p.category))].sort();
  const shown = products.filter((p) => matches(query, p.name, p.sku));
  return (
    <Page title="Inventory" description="How full each shelf is, against twice its reorder level.">
      <Requests />
      <Toolbar search={query} onSearch={setQuery} placeholder="Search product or SKU" />
      {groups.map((g) => {
        const list = shown.filter((p) => p.category === g);
        return list.length > 0 && (
          <Section key={g} title={`${g}s`} description={plural(list.length, "product")}>
            <ul className="rows">
              {list.map((p) => (
                <li key={p.id} className="flex-wrap">
                  <span className="min-w-0 flex-[1_1_14rem]"><Meter label={p.name} value={Math.min(p.quantity, p.reorderLevel * 2)} max={p.reorderLevel * 2} low={p.reorderLevel} high={p.reorderLevel * 2} valueText={`${num(p.quantity)} in stock`} /></span>
                  <StatusBadge status={stockStatus(p)} />
                  {can("inventory.manage_stock") && <Button size="sm" onClick={() => setStocking(p)}>Change stock</Button>}
                </li>
              ))}
            </ul>
          </Section>
        );
      })}
      {!shown.length && <div className="panel"><EmptyState icon="search" title="No product matches" /></div>}
      {stocking && <StockForm product={stocking} onClose={() => setStocking(null)} />}
    </Page>
  );
}
