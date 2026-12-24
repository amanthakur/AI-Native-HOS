/** Hospital OS: a cross drawn as an open corridor. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="var(--nv-accent)" />
      <path d="M11 7v4H7v6h4v4M17 21v-4h4v-6h-4V7" fill="none" stroke="var(--nv-accent-ink)" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
