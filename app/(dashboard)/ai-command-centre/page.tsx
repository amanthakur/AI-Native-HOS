import type { Metadata } from "next";
import { CommandCentre } from "@/components/ai/command-centre";

export const metadata: Metadata = { title: "AI Command Centre" };
export default function Route() {
  return <CommandCentre />;
}
