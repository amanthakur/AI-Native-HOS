import type { Metadata } from "next";
import { Suspense } from "react";
import { InventoryPage } from "@/components/inventory/inventory-page";
import { PageSkeleton } from "@/components/ui/layout";

export const metadata: Metadata = { title: "Pharmacy & Inventory" };
export default function Route() {
  // The page reads its address, which only the browser knows in a static export.
  return <Suspense fallback={<PageSkeleton />}><InventoryPage /></Suspense>;
}
