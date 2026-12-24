import type { ISODate } from "@/types";
import { fromISO } from "@/lib/utils/dates";

/** Sample totals for the last 12 months. They grow towards today's real demo figures. */
export function platformMonths(today: ISODate, mrr: number, hospitals: number, tasks: number) {
  const now = fromISO(today);
  return Array.from({ length: 12 }, (_, i) => {
    const share = 0.22 + (0.78 * i) / 11 - (i % 4 === 2 && i < 11 ? 0.03 : 0);
    const month = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1).toLocaleDateString("en-IN", { month: "short" });
    return { month, mrr: Math.round((mrr * share) / 100) * 100, hospitals: Math.max(1, Math.round(hospitals * share)), tasks: Math.round(tasks * share * share) };
  });
}
