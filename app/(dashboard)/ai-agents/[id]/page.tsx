import type { Metadata } from "next";
import { AgentDetails } from "@/components/ai/agent-details";

export const metadata: Metadata = { title: "Agent details" };
export const dynamicParams = false;
export const generateStaticParams = () => [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `ag-${n}` }));

export default async function Route({ params }: { params: Promise<{ id: string }> }) {
  return <AgentDetails id={(await params).id} />;
}
