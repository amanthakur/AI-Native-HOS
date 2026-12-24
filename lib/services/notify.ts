import type { AppNotification } from "@/types";
import { system } from "@/lib/api";
import { hospitalData } from "@/lib/api/scoped";

/** Events people can switch on and off in Settings, Notifications. */
export type NotifyEvent = "newBooking" | "cancelled" | "handoff" | "lowStock" | "agentFailed";

/** Adds a notification to the bell, unless someone turned that kind off. Email and WhatsApp need a server. */
export function notify(event: NotifyEvent, n: Pick<AppNotification, "title" | "body" | "tone" | "link">) {
  if (hospitalData().settings.notifications[event]?.app === false) return;
  void system.notifications.create({ ...n, at: new Date().toISOString(), unread: true });
}
