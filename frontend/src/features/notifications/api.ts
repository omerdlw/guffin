import { SILENT_UNAUTHORIZED } from "@/features/follows/client.model";
import { requestJson, shareInFlight } from "@/lib/http";
import { countWithChanges } from "./changes";
import type { NotificationItem } from "./model";

const NOTIFICATIONS_URL = "/api/notifications";

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const response = await requestJson<{ data: NotificationItem[] }>(
    NOTIFICATIONS_URL,
    { notifyOnError: false },
  );
  return response.data;
}

export const fetchUnreadCount = shareInFlight(async () => {
  const response = await requestJson<{ data?: number }>(
    `${NOTIFICATIONS_URL}?resource=unread-count`,
    SILENT_UNAUTHORIZED,
  ).catch(() => ({ data: 0 }));
  return countWithChanges(Number(response.data) || 0);
});

const change = (method: "DELETE" | "PATCH", input: Record<string, string>) =>
  requestJson(
    method === "DELETE"
      ? `${NOTIFICATIONS_URL}?${new URLSearchParams(input)}`
      : NOTIFICATIONS_URL,
    {
      body: method === "PATCH" ? JSON.stringify(input) : undefined,
      keepalive: true,
      method,
      notifyOnError: false,
    },
  ).then(() => {});

export const markAsRead = (notificationId: string): Promise<void> =>
  change("PATCH", { action: "mark-read", notificationId });

export const markAllAsRead = (until: string): Promise<void> =>
  change("PATCH", { action: "mark-all-read", until });

export const deleteNotification = (notificationId: string): Promise<void> =>
  change("DELETE", { action: "delete", notificationId });

export const deleteAllNotifications = (until: string): Promise<void> =>
  change("DELETE", { action: "delete-all", until });
