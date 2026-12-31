import type { ReportReason } from "../safety/model";
import type { PostPicture } from "../posts/model";

export const MODERATION_NOTE_MAX = 1000;

export interface ModerationAccount {
  avatarUrl: string | null;
  displayName: string;
  id: string;
  suspended: boolean;
  username: string | null;
}

export interface ModerationReport {
  account: ModerationAccount;
  createdAt: string;
  details: string;
  href: string | null;
  id: string;
  post: { content: string; id: string; pictures: PostPicture[] } | null;
  reason: ReportReason;
  reporter: string | null;
  subject: "account" | "list" | "post" | "review";
}

export interface Moderation {
  reports: ModerationReport[];
  suspended: ModerationAccount[];
}
