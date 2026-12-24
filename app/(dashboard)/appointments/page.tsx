import type { Metadata } from "next";
import { AppointmentsPage } from "@/components/appointments/appointments-page";

export const metadata: Metadata = { title: "Appointments" };
export default function Route() {
  return <AppointmentsPage />;
}
