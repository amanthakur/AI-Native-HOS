import type { Metadata } from "next";
import { ReceptionistPage } from "@/components/ai/receptionist-page";

export const metadata: Metadata = { title: "AI Receptionist" };
export default function Route() {
  return <ReceptionistPage />;
}
