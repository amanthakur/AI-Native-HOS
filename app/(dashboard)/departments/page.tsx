import type { Metadata } from "next";
import { DepartmentsPage } from "@/components/doctors/departments-page";

export const metadata: Metadata = { title: "Departments" };
export default function Route() {
  return <DepartmentsPage />;
}
