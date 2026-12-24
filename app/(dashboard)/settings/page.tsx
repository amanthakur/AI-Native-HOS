import type { Metadata } from "next";
import { SettingsPage } from "@/components/settings/settings-page";

export const metadata: Metadata = { title: "Hospital settings" };
export default function Route() {
  return <SettingsPage section="hospital" />;
}
