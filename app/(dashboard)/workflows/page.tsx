import type { Metadata } from "next";
import { WorkflowsPage } from "@/components/ai/workflows-page";

export const metadata: Metadata = { title: "Automation Workflows" };
export default function Route() {
  return <WorkflowsPage />;
}
