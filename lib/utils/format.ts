import type { ISODate, ISODateTime, Time } from "@/types";
import { fromISO } from "./dates";

const rupee = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** ₹4,82,300 */
export const inr = (n: number) => rupee.format(Math.round(n));

/** ₹4.8 L, for chart axes. */
export function inrShort(n: number) {
  if (n >= 1e7) return `₹${trim(n / 1e7)} Cr`;
  if (n >= 1e5) return `₹${trim(n / 1e5)} L`;
  if (n >= 1e3) return `₹${trim(n / 1e3)}k`;
  return `₹${Math.round(n)}`;
}
const trim = (n: number) => n.toFixed(1).replace(/\.0$/, "");

export const num = (n: number) => n.toLocaleString("en-IN");
export const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "0%");
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

/** 25 Dec 2026 */
export const fmtDate = (d: ISODate) => fromISO(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
/** 25 Dec */
export const fmtDay = (d: ISODate) => fromISO(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
/** Fri, 25 Dec */
export const fmtWeekday = (d: ISODate) => fromISO(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

/** 10:00 AM */
export function fmtTime(t: Time) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const fmtClock = (iso: ISODateTime) => {
  const d = new Date(iso);
  return fmtTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
};
/** "10:42 AM" today, "24 Dec" before that. */
export const fmtStamp = (iso: ISODateTime) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? fmtClock(iso) : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
export const fmtDateTime = (iso: ISODateTime) => `${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}, ${fmtClock(iso)}`;
