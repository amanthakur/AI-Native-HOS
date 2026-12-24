import type { Metadata } from "next";
import { ServicesPage } from "@/components/billing/services-page";

export const metadata: Metadata = { title: "Services & Procedures" };
export default function Route() {
  return <ServicesPage />;
}
