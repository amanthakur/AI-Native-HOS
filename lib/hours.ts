import type { Settings } from "@/types";
import { DAYS, nowTime } from "@/lib/utils/dates";

/** Whether the front desk is open at a moment, from Settings, Working hours. */
export function deskIsOpen(hours: Settings["hours"], now = new Date()) {
  const day = hours.find((h) => h.day === DAYS[now.getDay()]);
  const time = nowTime(now);
  return !!day?.open && time >= day.from && time < day.to;
}
