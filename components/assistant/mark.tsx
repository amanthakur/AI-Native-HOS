/** The assistant's mark: the corridor cross with a pulse. It moves only while the assistant reads. */
export function AssistantMark({ size = 28, busy }: { size?: number; busy?: boolean }) {
  return (
    <svg className="mark" data-busy={busy ? "" : undefined} width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="9" />
      <path d="M4.5 14.5h5l2.2-6 4 11.5 2.4-7 1.2 1.5h4.2" />
    </svg>
  );
}
