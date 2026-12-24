import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { DataGate } from "@/components/layout/data-gate";

export const metadata: Metadata = { title: "No access" };
export default function UnauthorizedPage() {
  return <DataGate><AccessDenied /></DataGate>;
}
