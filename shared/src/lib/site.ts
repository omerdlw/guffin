import type { AmbientAnalysisOptions } from "@omerdlw/core/ambient/server";
import { isUuid } from "./params";

export const SITE = Object.freeze({
  name: "Guffin",
  description:
    "Keep a diary of the films and series you watch, rate and review them, and see what your friends made of them.",
  url: (process.env.SITE_URL || "https://guffin.film").replace(/\/+$/, ""),
});

export function movieHref(id: number): string {
  return `/movie/${id}`;
}

export function seriesHref(id: number): string {
  return `/series/${id}`;
}

export function titleHref(media: "movie" | "series", id: number): string {
  return media === "series" ? seriesHref(id) : movieHref(id);
}

export function seasonHref(id: number, number: number): string {
  return `${seriesHref(id)}/season/${number}`;
}

export function personHref(id: number): string {
  return `/person/${id}`;
}

export function companyHref(id: number): string {
  return `/company/${id}`;
}

export function networkHref(id: number): string {
  return `/network/${id}`;
}

export function movieReviewsHref(
  movieId: number,
  { sort, user }: { sort?: string; user?: string } = {},
): string {
  const query = new URLSearchParams();
  if (sort) query.set("sort", sort);
  if (user) query.set("user", user);
  const search = query.toString();
  return `${movieHref(movieId)}/reviews${search ? `?${search}` : ""}`;
}

export function seriesReviewsHref(
  id: number,
  { sort }: { sort?: string } = {},
): string {
  const search = sort ? `?${new URLSearchParams({ sort })}` : "";
  return `${seriesHref(id)}/reviews${search}`;
}

export function reviewsHref(media: "movie" | "series", id: number): string {
  return media === "series" ? seriesReviewsHref(id) : movieReviewsHref(id);
}

export function reviewHref(
  media: "movie" | "series",
  id: number,
  username: string,
): string {
  return `${titleHref(media, id)}?review=${encodeURIComponent(username)}`;
}

const REVIEW_PATH = /^\/(movie|series)\/(\d+)\/?$/;

export const REVIEW_LINK_PARAMS = ["review", "reply", "from"] as const;

const HANDLE = /^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$/i;

export function parseReviewHref(href: string | URL): {
  from?: string;
  media: "movie" | "series";
  replyId?: string;
  tmdbId: number;
  username: string;
} | null {
  const url = new URL(href, SITE.url);
  const username = url.searchParams.get("review");
  const match = REVIEW_PATH.exec(url.pathname);
  if (!username || !match) return null;
  const reply = url.searchParams.get("reply");
  const from = url.searchParams.get("from");
  return {
    media: match[1] === "series" ? "series" : "movie",
    tmdbId: Number(match[2]),
    username,
    ...(reply && isUuid(reply) ? { replyId: reply.toLowerCase() } : {}),
    ...(!reply && from && HANDLE.test(from)
      ? { from: from.toLowerCase() }
      : {}),
  };
}

export function accountHref(username: string): string {
  return `/account/${encodeURIComponent(username)}`;
}

export function listHref(username: string, slug: string): string {
  return `${accountHref(username)}/lists/${encodeURIComponent(slug)}`;
}

export function postHref(id: string): string {
  return `/post/${id}`;
}

export const DISCOVER_HREF = "/discover";

export const MODERATION_HREF = "/moderation";

export const AMBIENT_ANALYSIS = Object.freeze({
  ground: "dark",
} satisfies Partial<AmbientAnalysisOptions>);

export const AMBIENT_CSS_VARS = Object.freeze({
  on: null,
  tones: Object.freeze([15, 90] as const),
});

export type OAuthProvider = "google" | "github";

export const OAUTH_PROVIDERS: readonly OAuthProvider[] = Object.freeze([
  "google",
  "github",
]);

export const AUTH_COOKIE_PREFIX = "guffin";

export const SEED_EMAIL_DOMAIN = "guffin.test";
