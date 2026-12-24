import type { Metadata } from "next";
import { StaffPage } from "@/components/staff/staff-page";

export const metadata: Metadata = { title: "Staff Management" };
export default function Route() {
  return <StaffPage />;
}
