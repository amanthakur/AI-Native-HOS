import type { Metadata } from "next";
import { Suspense } from "react";
import { ConversationsPage } from "@/components/inbox/conversations-page";
import { PageSkeleton } from "@/components/ui/layout";

export const metadata: Metadata = { title: "Conversations" };
export default function Route() {
  // The page reads its address, which only the browser knows in a static export.
  return <Suspense fallback={<PageSkeleton />}><ConversationsPage /></Suspense>;
}
