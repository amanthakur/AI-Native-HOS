"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useLink } from "@/hooks/use-session";
import type { ScreenLink } from "@/lib/routes/registry";

/** A link to a screen in the person's own area. With no access it shows nothing, or plain text with `plain`. */
export function GoTo({ screen, params, className = "text-sm font-medium text-accent no-underline hover:text-ink", plain, children }: ScreenLink & { className?: string; plain?: boolean; children: ReactNode }) {
  const href = useLink()(screen, params);
  if (href) return <Link className={className} href={href}>{children}</Link>;
  return plain ? <span className={className.replace(/hover:\S+/g, "").replace("text-accent", "")}>{children}</span> : null;
}
