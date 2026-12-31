import { definePreferences } from "@omerdlw/core/persist";
import { personHref, titleHref } from "../../lib/site";
import type { HomeMember, HomeReview, HomeTitle, Member } from "../home/model";
import { splitMentions } from "../reviews/model";

export const POST_MAX_LENGTH = 500;

export const POST_COUNTER_FROM = 400;

export const POST_MEDIA_MAX = 4;

export const POST_TAGS_MAX = 4;

export const POST_ALT_MAX = 500;

export const FEED_PAGE_SIZE = 20;

export const POST_MEDIA = {
  maxBytes: 4 * 1024 * 1024,
  maxEdge: 2048,
} as const;

export const POST_MEDIA_URL = "/api/posts/media";

export const FEED_TABS = {
  "for-you": { label: "For you" },
  following: { label: "Following" },
} as const;

export type FeedTab = keyof typeof FEED_TABS;

export function readFeedTab(value: unknown): FeedTab | null {
  if (value === "for-you" || value === "everyone") return "for-you";
  return value === "following" ? value : null;
}

export const feedTabPreference = definePreferences<FeedTab>({
  key: "feed-tab",
  defaults: "for-you",
  storage: "cookie",
  migrate: readFeedTab,
  validate: readFeedTab,
});

export type TagKind = "movie" | "person" | "series";

export interface PostTag {
  id: number;
  imagePath: string | null;
  kind: TagKind;
  name: string;
}

export interface PostPicture {
  alt: string;
  height: number;
  id: string;
  url: string;
  width: number;
}

export type PostAttachment =
  | {
      excerpt: string;
      id: string;
      isSpoiler: boolean;
      kind: "review";
      media: "movie" | "series";
      posterPath: string | null;
      rating: number | null;
      title: string;
      tmdbId: number;
    }
  | {
      films: number;
      id: string;
      kind: "list";
      previews: (string | null)[];
      slug: string;
      title: string;
    };

export interface PostStill {
  href: string;
  path: string;
  title: string;
}

export interface Post {
  attachment: PostAttachment | null;
  author: Member;
  authorId: string;
  below?: ThreadPost[];
  content: string;
  createdAt: string;
  editedAt: string | null;
  id: string;
  isSpoiler: boolean;
  liked: boolean;
  likes: number;
  parentId: string | null;
  pictures: PostPicture[];
  reason?: string | null;
  replies: number;
  still?: PostStill | null;
  tags: PostTag[];
}

export interface GonePost {
  below?: ThreadPost[];
  createdAt: string;
  gone: true;
  id: string;
  parentId: string | null;
  replies: number;
}

export type ThreadPost = GonePost | Post;

export const isGone = (post: ThreadPost): post is GonePost => "gone" in post;

export interface PostCursor {
  at: string;
  id: string;
}

export interface RankedCursor {
  queue: string[];
  tail: PostCursor | null;
}

export type FeedCursor = PostCursor | RankedCursor;

export interface PostPage<T = Post, N = PostCursor> {
  items: T[];
  next: N | null;
}

export interface FeedPage extends PostPage<Post, FeedCursor> {
  newest?: PostCursor | null;
}

export interface PostThread {
  above: ThreadPost[];
  isPrivate: boolean;
  post: ThreadPost;
  replies: PostPage<ThreadPost>;
}

export interface FriendsTitle extends HomeTitle {
  faces: Member[];
  friends: number;
}

interface Topic extends HomeTitle {
  people: number;
}

export interface FeedExtras {
  friends: FriendsTitle[];
  reviews: HomeReview[];
  topics: { period: "today" | "week"; titles: Topic[] };
}

export interface Feed {
  extras: FeedExtras;
  follows: number;
  members: HomeMember[];
  page: FeedPage;
  tab: FeedTab;
}

export interface PostDraft {
  attachment: { id: string; kind: "list" | "review" } | null;
  content: string;
  isSpoiler: boolean;
  media: { alt: string; id: string }[];
  parentId: string | null;
  tags: { id: number; kind: TagKind }[];
}

export const postLength = (text: string): number => [...text].length;

export function getPostProblem({
  content,
  media,
  tags,
}: Pick<PostDraft, "content" | "media" | "tags">): string | null {
  const text = content.trim();
  if (!text && media.length === 0) return "Write something or add a picture";
  if (postLength(text) > POST_MAX_LENGTH)
    return `A post can be up to ${POST_MAX_LENGTH} characters`;
  if (media.length > POST_MEDIA_MAX)
    return `You can add up to ${POST_MEDIA_MAX} pictures`;
  if (tags.length > POST_TAGS_MAX) return `You can tag up to ${POST_TAGS_MAX}`;
  return null;
}

type PostPart = string | { href: string; text: string } | { username: string };

const WEB_ADDRESS = /https?:\/\/[^\s<>"]+/gi;

const TRAILING = /[.,!?;:'")\]}…]+$/;

function trimAddress(found: string): string {
  const cut = found.replace(TRAILING, "");
  const closes = found[cut.length] === ")" && cut.includes("(");
  return closes ? `${cut})` : cut;
}

export function splitPost(text: string): PostPart[] {
  const parts: PostPart[] = [];
  let from = 0;
  for (const match of text.matchAll(WEB_ADDRESS)) {
    const href = trimAddress(match[0]);
    if (!URL.canParse(href)) continue;
    parts.push(...splitMentions(text.slice(from, match.index)));
    parts.push({ href, text: href.replace(/^https?:\/\/(www\.)?/i, "") });
    from = match.index + href.length;
  }
  return [...parts, ...splitMentions(text.slice(from))];
}

export const tagHref = ({ id, kind }: Pick<PostTag, "id" | "kind">): string =>
  kind === "person" ? personHref(id) : titleHref(kind, id);
