import type { Metadata } from "next";
import { DoctorsPage } from "@/components/doctors/doctors-page";

export const metadata: Metadata = { title: "Doctors" };
export default function Route() {
  return <DoctorsPage />;
}
