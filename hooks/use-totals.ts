"use client";

import { useMemo } from "react";
import { addDays, startOfMonth, startOfWeek, today } from "@/lib/utils/dates";
import type { DailyStat, ISODate } from "@/types";
import { useBranchList, useHistory } from "./use-data";

export type Period = "today" | "week" | "month" | "custom";
export type Range = { from: ISODate; to: ISODate };

export function rangeFor(period: Period, custom: Range): Range {
  const t = today();
  if (period === "today") return { from: t, to: t };
  if (period === "week") return { from: startOfWeek(t), to: t };
  if (period === "month") return { from: startOfMonth(t), to: t };
  return custom;
}

export type DayTotals = Omit<DailyStat, "branchId">;
const blank = (date: ISODate): DayTotals => ({ date, booked: 0, completed: 0, pending: 0, cancelled: 0, noShow: 0, aiBooked: 0, aiEnquiries: 0, conversations: 0, revenue: 0, byDepartment: {} });

/** Totals for each day, oldest first, for the chosen branch. Past days are sample totals; today is counted from the records. */
export function useDays(): DayTotals[] {
  const history = useHistory();
  const appointments = useBranchList("appointments");
  const invoices = useBranchList("invoices");
  const conversations = useBranchList("conversations");
  return useMemo(() => {
    const days = new Map<ISODate, DayTotals>();
    const add = (d: DayTotals) => {
      const x = days.get(d.date) ?? blank(d.date);
      for (const k of ["booked", "completed", "pending", "cancelled", "noShow", "aiBooked", "aiEnquiries", "conversations", "revenue"] as const) x[k] += d[k];
      for (const [id, n] of Object.entries(d.byDepartment)) x.byDepartment = { ...x.byDepartment, [id]: (x.byDepartment[id] ?? 0) + n };
      days.set(d.date, x);
    };
    history.forEach(add);
    const t = today();
    const mine = appointments.filter((a) => a.date === t);
    const count = (...s: string[]) => mine.filter((a) => s.includes(a.status)).length;
    const ai = mine.filter((a) => a.source === "AI Agent").length;
    add({
      date: t, booked: mine.length, completed: count("Completed", "Confirmed", "Checked in"), pending: count("Pending"), cancelled: count("Cancelled"), noShow: count("No-show"),
      aiBooked: ai, aiEnquiries: Math.max(ai, conversations.filter((c) => c.handler === "ai").length),
      conversations: conversations.length,
      revenue: invoices.flatMap((i) => i.payments).filter((p) => localDay(p.at) === t).reduce((n, p) => n + p.amount, 0),
      byDepartment: mine.reduce<Record<string, number>>((m, a) => ({ ...m, [a.departmentId]: (m[a.departmentId] ?? 0) + 1 }), {}),
    });
    return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [history, appointments, invoices, conversations]);
}

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const within = (days: DayTotals[], r: Range) => days.filter((d) => d.date >= r.from && d.date <= r.to);
export const sum = (days: DayTotals[], key: Exclude<keyof DayTotals, "date" | "byDepartment">) => days.reduce((n, d) => n + d[key], 0);
/** The same number of days just before a range, to compare with. */
export function before(r: Range): Range {
  const length = Math.round((Date.parse(r.to) - Date.parse(r.from)) / 864e5) + 1;
  return { from: addDays(r.from, -length), to: addDays(r.from, -1) };
}
