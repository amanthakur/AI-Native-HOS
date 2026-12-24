"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Tabs, TabsList, TabsPanel, TabsTrigger } from "neev";
import { Kpis, Page } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useList } from "@/hooks/use-data";
import { useCan, useLink } from "@/hooks/use-session";
import { daysToExpiry, EXPIRY_WINDOW, isExpiring, stockStatus, stockValue } from "@/lib/inventory";
import { inr, num, plural } from "@/lib/utils/format";
import type { Product } from "@/types";
import { ProductForm } from "./product-form";
import { PurchaseOrders } from "./purchase-orders";
import { Alerts, Movements, Products, StockForm, Suppliers } from "./stock-lists";

const TABS = [["products", "Products"], ["alerts", "Alerts"], ["movements", "Stock history"], ["orders", "Purchase orders"], ["suppliers", "Suppliers"]];

export function InventoryPage() {
  const router = useRouter();
  const link = useLink();
  const can = useCan();
  const wanted = useSearchParams().get("tab") ?? "products";
  const tab = TABS.some(([id]) => id === wanted) ? wanted : "products";
  const products = useList("products");
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [stocking, setStocking] = useState<Product | null>(null);
  const low = products.filter((p) => stockStatus(p) === "Low stock");
  const out = products.filter((p) => stockStatus(p) === "Out of stock");
  const expiring = products.filter(isExpiring);

  return (
    <Page title="Pharmacy & Inventory" description="One central store for all branches. Sample products, made-up makers and prices." actions={can("inventory.create") && <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>Add product</Button>}>
      <Kpis columns={5} items={[
        { label: "Products", value: num(products.length) },
        { label: "Low stock", value: num(low.length), note: "Below the reorder level", tone: low.length ? "bad" : undefined },
        { label: "Out of stock", value: num(out.length), note: out.length ? "Reorder now" : "None", tone: out.length ? "bad" : undefined },
        { label: "Expiring soon", value: num(expiring.length), note: `Within ${EXPIRY_WINDOW} days` },
        { label: "Stock value", value: inr(products.reduce((n, p) => n + stockValue(p), 0)), note: "At purchase price" },
      ]} />
      <Tabs value={tab} defaultValue="products" onValueChange={(t) => router.replace(link("stock", { tab: t })!, { scroll: false })}>
        <div className="overflow-x-auto"><TabsList aria-label="Inventory">{TABS.map(([id, label]) => <TabsTrigger key={id} value={id}>{label}{id === "alerts" && <span className="num text-ink-3"> {low.length + out.length + expiring.length}</span>}</TabsTrigger>)}</TabsList></div>
        <TabsPanel value="products" className="pt-4"><Products onEdit={setEditing} onStock={setStocking} /></TabsPanel>
        <TabsPanel value="alerts" className="grid gap-8 pt-6">
          <Alerts title="Order again" none="Every product is above its reorder level." items={[...out, ...low]} detail={(p) => `${num(p.quantity)} left, reorder at ${num(p.reorderLevel)}`} badge={(p) => <StatusBadge status={stockStatus(p)} />} action={(p) => can("inventory.manage_stock") && <Button size="sm" onClick={() => setStocking(p)}>Add stock</Button>} />
          <Alerts title="Use or return first" none={`Nothing expires in the next ${EXPIRY_WINDOW} days.`} items={[...expiring].sort((a, b) => a.expiry.localeCompare(b.expiry))} detail={(p) => `${num(p.quantity)} in stock, batch ${p.batch}`} badge={(p) => <span className={`num text-sm ${daysToExpiry(p) < 30 ? "text-danger" : "text-warning"}`}>{daysToExpiry(p) < 0 ? "Expired" : `Expires in ${plural(daysToExpiry(p), "day")}`}</span>} action={(p) => can("inventory.manage_stock") && <Button size="sm" onClick={() => setStocking(p)}>Adjust</Button>} />
        </TabsPanel>
        <TabsPanel value="movements" className="pt-4"><Movements /></TabsPanel>
        <TabsPanel value="orders" className="pt-4"><PurchaseOrders /></TabsPanel>
        <TabsPanel value="suppliers" className="pt-4"><Suppliers /></TabsPanel>
      </Tabs>
      {editing && <ProductForm product={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {stocking && <StockForm product={stocking} onClose={() => setStocking(null)} />}
    </Page>
  );
}
