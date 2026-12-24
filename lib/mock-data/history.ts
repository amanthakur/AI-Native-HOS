import type { DailyStat, ISODate } from "@/types";
import { addDays, dayOf } from "@/lib/utils/dates";
import { branches, departments } from "./hospital";
import * as clinic from "./second-hospital";
import { seeded } from "./random";

export const HISTORY_DAYS = 180;
const SHARE: Record<string, number> = { "BR-1": 0.5, "BR-2": 0.32, "BR-3": 0.18, "BR-N1": 0.3 };
const WEIGHTS = [22, 14, 15, 14, 11, 10, 8, 6];

/** Daily totals for the charts, up to yesterday. Today always comes from the live records. */
export function seedHistory(today: ISODate): DailyStat[] {
  const r = seeded(4021);
  const out: DailyStat[] = [];
  for (let back = HISTORY_DAYS; back >= 1; back--) {
    const date = addDays(today, -back);
    const progress = 1 - back / HISTORY_DAYS;
    const weekday = dayOf(date);
    const rhythm = weekday === 0 ? 0.45 : weekday === 1 ? 1.2 : weekday === 6 ? 1.05 : 1;
    for (const b of [...branches, clinic.branch]) {
      const local = b === clinic.branch ? clinic.departments : departments;
      const booked = Math.max(2, Math.round((17 + progress * 9) * SHARE[b.id] * 0.94 * rhythm * (0.85 + r.next() * 0.3)));
      const cancelled = Math.min(booked, Math.round(booked * (0.13 - progress * 0.045) + r.next() * 0.8));
      const noShow = Math.min(booked - cancelled, Math.round(booked * 0.05 * r.next() * 1.6));
      const enquiries = Math.round(booked * (0.7 + r.next() * 0.35));
      const byDepartment: Record<string, number> = {};
      let left = booked;
      local.forEach((d, i) => {
        const n = i === local.length - 1 ? left : Math.min(left, Math.round((booked * WEIGHTS[i]) / 100 + (r.next() - 0.5)));
        byDepartment[d.id] = Math.max(0, n);
        left -= Math.max(0, n);
      });
      out.push({
        date, branchId: b.id, booked, cancelled, noShow, pending: 0,
        completed: booked - cancelled - noShow,
        aiEnquiries: enquiries,
        aiBooked: Math.min(booked, Math.round(enquiries * (0.3 + progress * 0.28 + r.next() * 0.06))),
        conversations: Math.round(booked * (1.4 + progress * 0.9 + r.next() * 0.3)),
        revenue: Math.round((booked - cancelled - noShow) * (1250 + r.next() * 450) / 10) * 10,
        byDepartment,
      });
    }
  }
  return out;
}

/** Sample share of each doctor's slots that were booked, 0 to 100, for a period of this many days. */
export function sampleUtilization(doctorIds: string[], days: number) {
  return doctorIds.map((id) => {
    const r = seeded(Number(id.replace(/\D/g, "")) * 97 + 11);
    const usual = r.int(52, 90);
    return { id, value: Math.max(30, Math.min(97, usual + Math.round(((days % 7) - 3) * (r.next() - 0.5) * 3))) };
  });
}
