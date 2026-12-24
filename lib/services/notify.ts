import type { AppNotification } from "@/types";
import { api } from "@/lib/api";
import { useDb } from "@/store/db";

/** Events people can switch on and off in Settings, Notifications. */
export type NotifyEvent = "newBooking" | "cancelled" | "handoff" | "lowStock" | "agentFailed";

/** Adds a notification to the bell, unless someone turned that kind off. Email and WhatsApp need a server. */
export function notify(event: NotifyEvent, n: Pick<AppNotification, "title" | "body" | "tone" | "href">) {
  if (useDb.getState().settings.notifications[event]?.app === false) return;
  void api.notifications.create({ ...n, at: new Date().toISOString(), unread: true });
}
