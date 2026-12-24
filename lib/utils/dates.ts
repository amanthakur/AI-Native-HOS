import type { ISODate, Time } from "@/types";

// Dates are plain "YYYY-MM-DD" strings in the hospital's own time, so they never shift with time zones.
const pad = (n: number) => String(n).padStart(2, "0");

export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (d: ISODate) => new Date(`${d}T00:00:00`);
export const today = (): ISODate => toISO(new Date());
export const addDays = (d: ISODate, n: number): ISODate => {
  const x = fromISO(d);
  x.setDate(x.getDate() + n);
  return toISO(x);
};
export const dayOf = (d: ISODate) => fromISO(d).getDay();
export const daysBetween = (a: ISODate, b: ISODate) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 864e5);
/** Weeks start on Monday. */
export const startOfWeek = (d: ISODate) => addDays(d, -((dayOf(d) + 6) % 7));
export const startOfMonth = (d: ISODate) => `${d.slice(0, 7)}-01`;
export const weekOf = (d: ISODate) => Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(d), i));

export const toMinutes = (t: Time) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const fromMinutes = (n: number): Time => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
export const nowTime = (d = new Date()): Time => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The financial year an ID belongs to, by its closing year: December 2026 is in FY 2026-27, so 2027. */
export const financialYear = (d: ISODate) => {
  const x = fromISO(d);
  return x.getMonth() >= 3 ? x.getFullYear() + 1 : x.getFullYear();
};

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DAYS_SHORT = DAYS.map((d) => d.slice(0, 3));
