import { Button, EmptyState } from "neev";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <EmptyState icon="search" headingLevel={2} title="There is no page here" description="The link may be old, or the address may have a typing mistake." action={<Button variant="primary" href={`${base}/dashboard/`}>Go to the dashboard</Button>} />
    </main>
  );
}
