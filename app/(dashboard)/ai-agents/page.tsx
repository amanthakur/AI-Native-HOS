import type { Metadata } from "next";
import { AgentsPage } from "@/components/ai/agents-page";

export const metadata: Metadata = { title: "AI Agents" };
export default function Route() {
  return <AgentsPage />;
}
