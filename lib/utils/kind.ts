/** Agents and integrations come in fixed kinds, and each hospital has its own copy: AG-1, AG-1-N. */
export const isKind = (id: string, kind: string) => id === kind || id.startsWith(`${kind}-`);
export const kindOf = (id: string) => id.split("-").slice(0, 2).join("-");
