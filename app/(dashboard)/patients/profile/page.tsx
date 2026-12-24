import type { Metadata } from "next";
import { Suspense } from "react";
import { PatientProfile } from "@/components/patients/patient-profile";
import { PageSkeleton } from "@/components/ui/layout";

export const metadata: Metadata = { title: "Patient profile" };
export default function Route() {
  // The page reads its address, which only the browser knows in a static export.
  return <Suspense fallback={<PageSkeleton />}><PatientProfile /></Suspense>;
}
