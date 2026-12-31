import type { SocialPerson } from "../follows/model";

export const REPORT_REASONS = {
  spam: { description: "Ads, scams or repeated posts", label: "Spam" },
  harassment: {
    description: "Targets, threatens or bullies someone",
    label: "Harassment",
  },
  hate: {
    description: "Attacks people for who they are",
    label: "Hate speech",
  },
  spoilers: {
    description: "Gives away a plot without a warning",
    label: "Unmarked spoilers",
  },
  impersonation: {
    description: "Pretends to be someone else",
    label: "Impersonation",
  },
  explicit: {
    description: "Nudity or graphic violence",
    label: "Nudity or violence",
  },
  copyright: {
    description: "Uses someone's work without permission",
    label: "Copyright",
  },
  other: {
    description: "Something else that breaks the rules",
    label: "Other",
  },
} as const;

export type ReportReason = keyof typeof REPORT_REASONS;

export const REPORT_DETAILS_MAX = 1000;

export interface SafetyTarget {
  avatarUrl?: string | null;
  displayName: string;
  id: string;
  listId?: string | null;
  postId?: string | null;
  reviewId?: string | null;
  username: string;
}

export interface SafetyState {
  blocked: boolean;
  muted: boolean;
}

export interface SafetyPeople {
  blocked: SocialPerson[];
  muted: SocialPerson[];
}
