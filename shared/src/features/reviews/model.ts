import { type SearchParams, readKey } from "../../lib/params";
import { SORT_PARAM } from "../account/model";

export const REVIEW_ICON = "solar:chat-round-line-bold";
export const REVIEW_ICON_LINEAR = "solar:chat-round-line-linear";

export interface ReviewInput {
  content: string;
  isSpoiler: boolean;
  rating: number | null;
}

export interface MovieReview {
  author: {
    avatarUrl: string | null;
    displayName: string;
    id: string;
    username: string;
  };
  authorLiked: boolean;
  content: string;
  createdAt: string;
  id: string;
  isSpoiler: boolean;
  liked: boolean;
  likesCount: number;
  rating: number | null;
  repliesCount: number;
  updatedAt: string;
}

export interface ReviewReply {
  author: MovieReview["author"];
  content: string;
  createdAt: string;
  editedAt: string | null;
  id: string;
}

export interface ReviewRepliesPage {
  items: ReviewReply[];
  next: string | null;
  total: number | null;
}

export interface MentionCandidate {
  avatarUrl: string | null;
  displayName: string;
  id: string;
  username: string;
}

export const REPLIES_PAGE_SIZE = 30;

export const REPLY_SORTS = [
  { label: "Oldest first", value: "oldest" },
  { label: "Newest first", value: "newest" },
] as const;

export const REPLY_FILTERS = [
  { label: "All replies", value: "all" },
  { label: "People you follow", value: "following" },
  { label: "Mentions of you", value: "mentions" },
] as const;

export type ReplySort = (typeof REPLY_SORTS)[number]["value"];

export type ReplyFilter = (typeof REPLY_FILTERS)[number]["value"];

export interface ReplyQuery {
  filter: ReplyFilter;
  search: string;
  sort: ReplySort;
}

const REPLY_SEARCH_MIN = 2;

export function replySearchTerm(search: string): string | null {
  const term = search.trim().replace(/^@/, "");
  return term.length >= REPLY_SEARCH_MIN ? term.slice(0, 60) : null;
}

export interface ReplyThread {
  focus: ReviewReply | null;
  mine: ReviewReply | null;
  total: number;
}

export interface ReplyFocus {
  from: string | null;
  replyId: string | null;
}

export const OWN_REVIEW_REPLY = "You can't reply to your own review";

export interface ReviewStats {
  average: number | null;
  rated: number;
  total: number;
}

export type MovieReviewSort = (typeof MOVIE_REVIEW_SORTS)[number]["value"];

export type MovieReviewFilter = (typeof MOVIE_REVIEW_FILTERS)[number]["value"];

const REVIEW_MIN_LENGTH = 10;

export const REVIEW_MAX_LENGTH = 800;

export const REVIEWS_PAGE_SIZE = 20;

export const REVIEW_BOARD_FIRST = 50;

export const REVIEW_BOARD_MORE = 150;

export const MOVIE_REVIEW_SORTS = [
  { label: "Newest to oldest", value: "newest" },
  { label: "Oldest to newest", value: "oldest" },
  { label: "Highest rating to lowest rating", value: "rating_desc" },
  { label: "Lowest rating to highest rating", value: "rating_asc" },
  { label: "Most liked to least liked", value: "likes_desc" },
  { label: "Least liked to most liked", value: "likes_asc" },
] as const;

export const MOVIE_REVIEW_FILTERS = [
  { label: "All reviews", value: "all" },
  { label: "5 stars", value: "5" },
  { label: "4 stars", value: "4" },
  { label: "3 stars", value: "3" },
  { label: "2 stars", value: "2" },
  { label: "1 star", value: "1" },
] as const;

export const REVIEW_EVENTS = Object.freeze({ CHANGE: "reviews:change" });

const isOptionOf =
  <T extends string>(options: readonly { value: T }[]) =>
  (value: unknown): value is T =>
    options.some((option) => option.value === value);

export const isMovieReviewSort = isOptionOf(MOVIE_REVIEW_SORTS);

export const isMovieReviewFilter = isOptionOf(MOVIE_REVIEW_FILTERS);

export function isValidRating(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0.5 &&
    value <= 5 &&
    value * 2 === Math.trunc(value * 2)
  );
}

export const RATING_STEP = 0.5;

export function getReviewValidationError({
  allowRating = true,
  content,
  rating,
  requireText = false,
  textLabel = "review",
}: {
  allowRating?: boolean;
  content: string;
  rating: number | null;
  requireText?: boolean;
  textLabel?: "comment" | "review";
}): string | null {
  const text = content.trim();
  const label = textLabel === "comment" ? "Comments" : "Reviews";

  if (rating !== null && !isValidRating(rating))
    return "Ratings go from half a star to five stars";
  if (!allowRating && rating !== null)
    return "Lists take comments, not ratings";
  if (requireText && !text) return "Write a comment first";
  if (!text && rating === null) return "Add a rating or write a review";
  if (text && text.length < REVIEW_MIN_LENGTH) {
    return `${label} need at least ${REVIEW_MIN_LENGTH} characters`;
  }
  if (text.length > REVIEW_MAX_LENGTH) {
    return `${label} can be up to ${REVIEW_MAX_LENGTH} characters`;
  }
  return null;
}

export const REPLY_MAX_LENGTH = 500;

export function getReplyValidationError(content: string): string | null {
  const text = content.trim();
  if (!text) return "Write a reply first";
  if (text.length > REPLY_MAX_LENGTH) {
    return `Replies can be up to ${REPLY_MAX_LENGTH} characters`;
  }
  return null;
}

export const REPLY_COUNTER_FROM = Math.round(REPLY_MAX_LENGTH * 0.8);

export function describeReplies(count: number): string {
  return `${count} ${count === 1 ? "reply" : "replies"}`;
}

interface MentionQuery {
  end: number;
  query: string;
  start: number;
}

const HANDLE_CHAR = /[a-z0-9_-]/i;

const MENTION_BEFORE = /(^|[^a-z0-9_@-])@([a-z0-9_-]{0,30})$/i;

export function findMentionQuery(
  text: string,
  caret: number,
): MentionQuery | null {
  const match = MENTION_BEFORE.exec(text.slice(0, caret));
  if (!match) return null;
  let end = caret;
  while (end < text.length && HANDLE_CHAR.test(text[end])) end += 1;
  const start = caret - match[2].length - 1;
  const query = text.slice(start + 1, end).toLowerCase();
  if (query.length > 30) return null;
  return { end, query, start };
}

export function insertMention(
  text: string,
  { end, start }: Pick<MentionQuery, "end" | "start">,
  username: string,
): { caret: number; text: string } {
  const after = text.slice(end);
  const spacer = after.startsWith(" ") ? "" : " ";
  const inserted = `@${username}${spacer}`;
  return {
    caret: start + inserted.length + (spacer ? 0 : 1),
    text: text.slice(0, start) + inserted + after,
  };
}

export function rankMentions(
  query: string,
  candidates: readonly MentionCandidate[],
  { exclude, limit = 5 }: { exclude?: string | null; limit?: number } = {},
): MentionCandidate[] {
  const needle = query.toLowerCase();
  const seen = new Set<string>();
  const scored: { candidate: MentionCandidate; score: number }[] = [];
  for (const candidate of candidates) {
    if (candidate.id === exclude || seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    const username = candidate.username.toLowerCase();
    const name = candidate.displayName.toLowerCase();
    const score = !needle
      ? 1
      : username.startsWith(needle)
        ? 3
        : name.startsWith(needle) ||
            name.split(/\s+/).some((word) => word.startsWith(needle))
          ? 2
          : username.includes(needle)
            ? 1
            : 0;
    if (score > 0) scored.push({ candidate, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ candidate }) => candidate);
}

type MentionPart = string | { username: string };

const MENTION =
  /(^|[^a-z0-9_@-])@([a-z0-9][a-z0-9_-]{1,28}[a-z0-9])(?![a-z0-9_-])/gi;

export function splitMentions(text: string): MentionPart[] {
  const parts: MentionPart[] = [];
  let from = 0;
  for (const match of text.matchAll(MENTION)) {
    const at = match.index + match[1].length;
    if (at > from) parts.push(text.slice(from, at));
    parts.push({ username: match[2].toLowerCase() });
    from = at + match[2].length + 1;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

export function isRated(rating: number | null): rating is number {
  return rating !== null && Number.isFinite(rating) && rating > 0;
}

export const STAR_GAP = 2;

export const REVIEW_KINDS = {
  all: "All",
  written: "Reviews",
  ratings: "Ratings",
} as const;

export const REVIEW_SORTS = {
  newest: "Newest",
  oldest: "Oldest",
  rating_desc: "Highest rated",
  rating_asc: "Lowest rated",
  likes_desc: "Most liked",
} as const;

export type ReviewKind = keyof typeof REVIEW_KINDS;

export type ReviewSort = keyof typeof REVIEW_SORTS;

export const KIND_PARAM = "kind";

export function readReviewKind(query: SearchParams): ReviewKind {
  return readKey(query, KIND_PARAM, REVIEW_KINDS, "all");
}

export function readReviewSort(query: SearchParams): ReviewSort {
  return readKey(query, SORT_PARAM, REVIEW_SORTS, "newest");
}

export interface AccountReview {
  content: string;
  filmLiked: boolean;
  id: string;
  isRewatch?: boolean;
  isSpoiler: boolean;
  liked: boolean;
  likesCount: number;
  posterPath: string | null;
  rating: number | null;
  tint: string | null;
  title: string;
  tmdbId: number;
  updatedAt: string;
  year: string | null;
}

export interface ReviewsPage {
  items: AccountReview[];
  next: number | null;
  total: number;
}

export interface ReviewSummary {
  average: number | null;
  distribution: number[];
  rated: number;
  written: number;
}
