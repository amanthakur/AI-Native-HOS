import { AreaScreen } from "@/components/layout/area-screen";
import { paramsFor, titleFor } from "@/lib/routes/static";

type Props = { params: Promise<{ path?: string[] }> };

// The addresses and who may open them are in lib/routes/registry.ts.
export const dynamicParams = false;
export const generateStaticParams = () => paramsFor("reception");
export const generateMetadata = async ({ params }: Props) => ({ title: titleFor("reception", (await params).path) });

export default async function Page({ params }: Props) {
  return <AreaScreen area="reception" path={((await params).path ?? []).join("/")} />;
}
