"use client";

import { useSession } from "@/hooks/use-session";
import { initialsOf, logoOf } from "@/lib/branding";
import { useDb } from "@/store/db";

/** The hospital's own logo, on white so that any logo reads in light and dark. Always beside the hospital's name, so it is not read out. */
export function HospitalLogo({ id, size = 36, plain }: { /** The hospital of the session when left out. */ id?: string; size?: number; /** For white paper: no tile, and wide logos keep their width. */ plain?: boolean }) {
  const current = useSession()?.hospitalId ?? "";
  const hospitalId = id ?? current;
  const settings = useDb((s) => s.settings?.[hospitalId]);
  const name = useDb((s) => settings?.hospital.name ?? s.tenants?.find((t) => t.id === hospitalId)?.name ?? "");
  const src = logoOf(hospitalId, settings);
  return (
    <span className="hospital-logo" data-plain={plain && src ? "" : undefined} data-letters={src ? undefined : ""} style={{ "--size": `${size}px` } as React.CSSProperties} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- a small data address, nothing to optimise */}
      {src ? <img src={src} alt="" /> : initialsOf(name)}
    </span>
  );
}
