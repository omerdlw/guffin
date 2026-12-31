import { definePreferences } from "@omerdlw/core/persist";
import { tmdbImageUrl } from "../../lib/tmdb";
import type { ListKind } from "../lists/model";

export type Media = "movie" | "series";

export type HomeMode = "movies" | "series";

export const modeOf = (value: string | null | undefined): HomeMode | null =>
  value === "movies" || value === "series" ? value : null;

const storedMode = (value: unknown): HomeMode | null =>
  typeof value === "string" ? modeOf(value) : null;

export const homeModePreference = definePreferences<HomeMode>({
  key: "home-mode",
  defaults: "movies",
  storage: "cookie",
  migrate: storedMode,
  validate: storedMode,
});

export const mediaOf = (mode: HomeMode): Media =>
  mode === "series" ? "series" : "movie";

export interface HomeTitle {
  backdropPath: string | null;
  id: number;
  media: Media;
  posterPath: string | null;
  title: string;
  year: number | null;
}

export interface Member {
  avatarUrl: string | null;
  displayName: string;
  username: string;
}

export interface Feature extends HomeTitle {
  backdropPath: string;
  genres: string[];
  logline: string | null;
  logo: { aspect: number; mono: boolean; path: string } | null;
  runtime: number | null;
  seasons: number | null;
  social: { faces: Member[]; rating: number | null; watchers: number } | null;
  trending: number | null;
}

export interface PopularTitle extends HomeTitle {
  faces: Member[];
  members: number;
  rating: number | null;
  watchers: number;
}

export interface RisingTitle extends HomeTitle {
  lift: number;
  week: number;
}

export interface RatedTitle extends HomeTitle {
  rating: number;
  ratings: number;
}

export interface ShowingFilm extends HomeTitle {
  releaseDate: string | null;
  waiting: number;
}

export interface HomeReview {
  author: Member;
  content: string;
  createdAt: string;
  id: string;
  likes: number;
  rating: number | null;
  subject: HomeTitle;
}

export interface HomeList {
  description: string;
  id: string;
  films: number;
  kind: ListKind;
  likes: number;
  owner: Member;
  previews: (string | null)[];
  slug: string;
  title: string;
}

export interface HomeMember extends Member {
  bio: string | null;
  followers: number;
  id: string;
  reason: string;
  reviews: number;
  watched: number;
}

export type Action =
  | "finished"
  | "liked"
  | "rated"
  | "reviewed"
  | "wants"
  | "watched"
  | "watching";

export interface ActivityEntry {
  action: Action;
  at: string;
  author: Member;
  id: string;
  rating: number | null;
  subject: HomeTitle;
}

export interface SeriesProgress extends HomeTitle {
  aired: number;
  at: string | null;
  episode: number | null;
  season: number | null;
  watched: number;
}

export interface SocialTitle extends HomeTitle {
  faces: Member[];
  friends: number;
  rating: number | null;
}

export interface MatchTitle extends HomeTitle {
  faces: Member[];
  fans: number;
}

export interface Library {
  films: number;
  reviews: number;
  series: number;
  watchlist: number;
}

export interface Picks {
  because: string;
  titles: HomeTitle[];
}

interface Pulse {
  events: number;
  lists: number;
  members: number;
  reviews: number;
  titles: number;
}

export interface Circle {
  activity: ActivityEntry[];
  continuing: SeriesProgress[];
  following: number;
  library: Library | null;
  matches: MatchTitle[];
  name: string;
  picks: Picks | null;
  shared: SocialTitle[];
  username: string | null;
  waiting: SocialTitle[];
}

export interface Trailer extends HomeTitle {
  name: string;
  publishedAt: string | null;
  videoKey: string;
}

export interface FreshEpisode extends HomeTitle {
  airDate: string;
  episode: number;
  following: boolean;
  name: string | null;
  season: number;
}

export interface ReturningShow extends HomeTitle {
  airDate: string;
  episode: number;
  kind: "premiere" | "return" | "season";
  season: number;
}

export interface HomeFeed {
  circle: Circle | null;
  features: Feature[];
  fresh: FreshEpisode[];
  mode: HomeMode;
  returning: ReturningShow[];
  top: HomeTitle[];
  trailers: Trailer[];
  trending: HomeTitle[];
  lists: HomeList[];
  live: ActivityEntry[];
  members: HomeMember[];
  popular: PopularTitle[];
  pulse: Pulse;
  rated: RatedTitle[];
  reviews: HomeReview[];
  rising: RisingTitle[];
  soon: ShowingFilm[];
  theatres: ShowingFilm[];
}

export function unseenFirst<T extends Pick<HomeTitle, "id" | "media">>(
  titles: readonly T[],
  elsewhere: readonly Pick<HomeTitle, "id" | "media">[],
): T[] {
  const keyOf = (title: Pick<HomeTitle, "id" | "media">) =>
    `${title.media}:${title.id}`;
  const seen = new Set(elsewhere.map(keyOf));
  return [
    ...titles.filter((title) => !seen.has(keyOf(title))),
    ...titles.filter((title) => seen.has(keyOf(title))),
  ];
}

export const REVIEW_LIMIT = 6;

const REVIEW_ROW = 3;

export function pickReviews(reviews: readonly HomeReview[]): HomeReview[] {
  const seen = new Set<string>();
  const picked = reviews
    .filter(({ content, subject }) => {
      const key = `${subject.media}:${subject.id}`;
      if (!content.trim() || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, REVIEW_LIMIT);
  return picked.length > REVIEW_ROW
    ? picked.slice(0, picked.length - (picked.length % REVIEW_ROW))
    : picked;
}

export const CHAPTERS = {
  live: {
    text: "See what members are watching, rating and adding to their shelves right now.",
    title: "Happening now",
  },
  watch: {
    text: "Save the films and series you mean to see, so choosing tonight takes a minute.",
    title: "What to watch next",
  },
  rate: {
    text: "What members rate highest, averaged over all their ratings.",
    title: "The members’ canon",
  },
  review: {
    text: "Write a line or an essay, then read what everyone else made of it.",
    title: "Popular reviews",
  },
  lists: {
    text: "Rank your favourites or gather a season. Lists are made to be shared.",
    title: "Popular lists",
  },
  follow: {
    text: "Follow friends and critics, and see what they watched last night.",
    title: "Reviewers to follow",
  },
} as const;

export type ChapterKey = keyof typeof CHAPTERS;

export const WALL_COLUMNS = 4;

export const WALL_LIMIT = WALL_COLUMNS * 3;

export const FAN_LIMIT = 5;

export const POPULAR_LIMIT = 12;

export const WATCH_LIMIT = 6;

export const FEATURE_LIMIT = 7;

export const MEMBER_LIMIT = 6;

export const CANON_LIMIT = 6;

export const LIST_LIMIT = 3;

export const ambientImage = (backdropPath: string | null) =>
  tmdbImageUrl("backdrop", backdropPath, "w300");

export type ForYouTab =
  "friends" | "now" | "waiting" | "shared" | "matches" | "picks";

export type TvTab = "fresh" | "returning";

const FOR_YOU_MIN = 4;

const TV_MIN = 3;

export const EXTRA_MIN = 4;

export function forYouTabs(feed: HomeFeed): ForYouTab[] {
  const { circle } = feed;
  const tabs: ForYouTab[] = [];
  if (circle && circle.activity.length >= FOR_YOU_MIN) tabs.push("friends");
  else if (feed.live.length >= FOR_YOU_MIN) tabs.push("now");
  if (circle) {
    if (circle.waiting.length >= FOR_YOU_MIN) tabs.push("waiting");
    if (circle.shared.length >= FOR_YOU_MIN) tabs.push("shared");
    if (circle.matches.length >= FOR_YOU_MIN) tabs.push("matches");
    if ((circle.picks?.titles.length ?? 0) >= FOR_YOU_MIN) tabs.push("picks");
  }
  return tabs;
}

export function tvTabs(feed: HomeFeed): TvTab[] {
  if (feed.mode !== "series") return [];
  const tabs: TvTab[] = [];
  if (feed.fresh.length >= TV_MIN) tabs.push("fresh");
  if (feed.returning.length >= TV_MIN) tabs.push("returning");
  return tabs;
}
