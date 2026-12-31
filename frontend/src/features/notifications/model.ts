export interface NotificationItem {
  actor: {
    avatar_url: string | null;
    display_name: string | null;
    id: string;
    username: string | null;
  } | null;
  created_at: string;
  id: string;
  payload: {
    count?: number;
    message?: string;
    subjectHref?: string;
    subjectTitle?: string;
    targetTitle?: string;
    title?: string;
  } | null;
  read: boolean;
  type: string;
}

export const NOTIFICATIONS_ICON = "solar:bell-bold";

export const NOTIFICATIONS_TITLE = "Notifications";

export function likedPost(payload: NotificationItem["payload"]): string {
  const others = (payload?.count ?? 1) - 1;
  if (others < 1) return "Liked your post";
  return `and ${others} ${others === 1 ? "other" : "others"} liked your post`;
}
