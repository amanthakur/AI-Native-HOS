import type { Metadata } from "next";
import { SETTINGS_PAGES } from "@/components/layout/nav";
import { SettingsPage } from "@/components/settings/settings-page";

type Props = { params: Promise<{ section: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => SETTINGS_PAGES.map((p) => ({ section: p.id }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  return { title: `${SETTINGS_PAGES.find((p) => p.id === section)?.label}, settings` };
}
export default async function Route({ params }: Props) {
  return <SettingsPage section={(await params).section} />;
}
