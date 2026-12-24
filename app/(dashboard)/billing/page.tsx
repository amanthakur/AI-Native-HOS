import type { Metadata } from "next";
import { BillingPage } from "@/components/billing/billing-page";

export const metadata: Metadata = { title: "Billing & Payments" };
export default function Route() {
  return <BillingPage />;
}
