"use client";

import { Button, EmptyState } from "neev";
import { resetDemo } from "@/store/db";

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <div className="page">
      <EmptyState
        icon="alert"
        title="This page stopped working"
        description="Try again first. If it keeps happening, resetting the demo data usually fixes it. That removes the records you added."
        action={<div className="flex gap-2"><Button onClick={() => { resetDemo(); reset(); }}>Reset demo data</Button><Button variant="primary" onClick={reset}>Try again</Button></div>}
      />
    </div>
  );
}
