import type { Settings } from "@/types";

// Two brands share the screen. Hospital OS is the product: the top of the menu, the sign-in page and the tab icon. The hospital
// is where people work or are treated: its logo stands in the menu, on phones, on the badge and on every page it hands out.

const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${body}</svg>`)}`;

/** Logos of the two made-up hospitals. */
const SAMPLES: Record<string, string> = {
  // "Aarohan" is an ascent: steps, and the sun over them.
  "HSP-1": svg('<path d="M9 54h15V41h14V28h17" fill="none" stroke="#7a2e5d" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="21" cy="18" r="9" fill="#e58a1f"/>'),
  // "Nirvaah" flows on: two waves in a drop.
  "HSP-2": svg('<path d="M32 5c11 13 19 22 19 34a19 19 0 0 1-38 0C13 27 21 18 32 5Z" fill="#2456a6"/><path d="M21 38c4-4 7-4 11 0s7 4 11 0M23 47c3-3 6-3 9 0s6 3 9 0" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>'),
};

/** Undefined: nobody chose one, so a demo hospital shows its sample. Empty: taken away on purpose. */
export const logoOf = (hospitalId: string, settings: Settings | undefined) => settings?.hospital.logo ?? SAMPLES[hospitalId] ?? "";

/** "Aarohan Hospitals" gives AH. Stands in until there is a logo. */
export const initialsOf = (name: string) => name.split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "H";
