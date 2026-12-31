import type { Pages } from "@/lib/feedback";
import {
  FollowUser,
  FollowCursor,
  FollowPage,
} from "@guffin/shared/features/follows/model";

export type SocialAction =
  "accept" | "follow" | "reject" | "remove" | "unfollow";

export type SocialCollection = Pages<FollowUser, FollowCursor>;

export type SocialPageLoader = (
  cursor?: FollowCursor | null,
) => Promise<FollowPage>;

interface FollowChange {
  followerId?: string | null;
  followingId: string | null;
  status: string | null;
}

export const SOCIAL_EVENTS = Object.freeze({
  FOLLOW_CHANGE: "social:follow-change",
  INBOX_CHANGE: "social:inbox-change",
  NOTIFICATION_CHANGE: "social:notification-change",
  OPEN_LOG: "account:open-log",
} as const);

declare module "@omerdlw/core/events" {
  interface FrameworkEventMap {
    [SOCIAL_EVENTS.FOLLOW_CHANGE]: FollowChange;
    [SOCIAL_EVENTS.INBOX_CHANGE]: undefined;
    [SOCIAL_EVENTS.NOTIFICATION_CHANGE]: undefined;
    [SOCIAL_EVENTS.OPEN_LOG]: {
      id: number;
      media: "movie" | "series";
      posterPath?: string | null;
      title: string;
    };
  }
}

export const FOLLOWS_URL = "/api/social/follows";

export const SILENT_UNAUTHORIZED = { notifyOnUnauthorized: false } as const;
