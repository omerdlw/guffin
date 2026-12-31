import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  customType,
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export function toIsoTimestamp(value: string): string {
  return value.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
}

const timestamptz = customType<{ data: string; driverData: string }>({
  dataType: () => "timestamp with time zone",
  fromDriver: (value) => toIsoTimestamp(value),
});

const DB_DEFAULT = sql`DEFAULT`;

const DB_GENERATED = sql``;

const id = () => uuid("id").primaryKey().default(DB_DEFAULT);

const accountId = () => uuid("account_id").notNull();

const tmdbId = () => integer("tmdb_id").notNull();

const stamp = (name: string) => timestamptz(name).notNull().default(DB_DEFAULT);

const createdAt = () => stamp("created_at");

const updatedAt = () => stamp("updated_at");

const counter = (name: string) => integer(name).notNull().default(DB_DEFAULT);

const flag = (name: string) => boolean(name).notNull().default(DB_DEFAULT);

const defaulted = (name: string) => text(name).notNull().default(DB_DEFAULT);

const textList = (name: string) =>
  text(name).array().notNull().default(DB_DEFAULT);

const payload = () => jsonb("payload").notNull().default(DB_DEFAULT);

const authTime = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

const authCreatedAt = () =>
  authTime("created_at").notNull().default(DB_DEFAULT);

const authUpdatedAt = () =>
  authTime("updated_at").notNull().default(DB_DEFAULT);

const filmSnapshotColumns = () => ({
  title: text("title").notNull(),
  posterPath: text("poster_path"),
  backdropPath: text("backdrop_path"),
  releaseDate: date("release_date", { mode: "string" }),
});

const seriesSnapshotColumns = () => ({
  title: text("title").notNull(),
  posterPath: text("poster_path"),
  backdropPath: text("backdrop_path"),
  firstAirDate: date("first_air_date", { mode: "string" }),
});

const filmShelfColumns = () => ({
  accountId: accountId(),
  tmdbId: tmdbId(),
  ...filmSnapshotColumns(),
  payload: payload(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

const seriesShelfColumns = () => ({
  accountId: accountId(),
  tmdbId: tmdbId(),
  ...seriesSnapshotColumns(),
  payload: payload(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

const byAccountAndTitle = (table: {
  accountId: AnyPgColumn;
  tmdbId: AnyPgColumn;
}) => [primaryKey({ columns: [table.accountId, table.tmdbId] })];

export const accountActivity = pgTable("account_activity", {
  id: id(),
  accountId: accountId(),
  type: text("type").notNull(),
  tmdbId: integer("tmdb_id"),
  listId: uuid("list_id"),
  reviewId: uuid("review_id"),
  targetAccountId: uuid("target_account_id"),
  payload: payload(),
  dedupeKey: text("dedupe_key").notNull(),
  createdAt: createdAt(),
});

export const accountDiary = pgTable("account_diary", {
  id: id(),
  accountId: accountId(),
  tmdbId: tmdbId(),
  ...filmSnapshotColumns(),
  watchedOn: date("watched_on", { mode: "string" })
    .notNull()
    .default(DB_DEFAULT),
  watchedAt: stamp("watched_at"),
  isRewatch: flag("is_rewatch"),
  tags: textList("tags"),
  watchedWith: textList("watched_with"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const accountEmails = pgTable("account_emails", {
  id: id(),
  accountId: accountId(),
  email: text("email").notNull(),
  isPrimary: flag("is_primary"),
  verifiedAt: timestamptz("verified_at"),
  createdAt: createdAt(),
});

export const accountFavorites = pgTable("account_favorites", {
  accountId: accountId(),
  tmdbId: tmdbId(),
  position: smallint("position").notNull(),
  createdAt: createdAt(),
});

export const accountFollows = pgTable("account_follows", {
  id: id(),
  followerId: uuid("follower_id").notNull(),
  followingId: uuid("following_id").notNull(),
  status: defaulted("status"),
  respondedAt: timestamptz("responded_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const accountBlocks = pgTable(
  "account_blocks",
  {
    blockerId: uuid("blocker_id").notNull(),
    blockedId: uuid("blocked_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.blockerId, table.blockedId] })],
);

export const accountMutes = pgTable(
  "account_mutes",
  {
    muterId: uuid("muter_id").notNull(),
    mutedId: uuid("muted_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.muterId, table.mutedId] })],
);

export const accountSettings = pgTable("account_settings", {
  accountId: uuid("account_id").primaryKey(),
  releaseAlerts: flag("release_alerts"),
  episodeAlerts: flag("episode_alerts"),
  weeklyDigest: flag("weekly_digest"),
  digestSentAt: timestamptz("digest_sent_at"),
  updatedAt: updatedAt(),
});

export const accountReports = pgTable("account_reports", {
  id: id(),
  reporterId: uuid("reporter_id").notNull(),
  accountId: accountId(),
  reviewId: uuid("review_id"),
  seriesReviewId: uuid("series_review_id"),
  listId: uuid("list_id"),
  postId: uuid("post_id"),
  reason: text("reason").notNull(),
  details: defaulted("details"),
  status: defaulted("status"),
  createdAt: createdAt(),
  resolvedAt: timestamptz("resolved_at"),
});

export const moderators = pgTable("moderators", {
  accountId: uuid("account_id").primaryKey(),
  createdAt: createdAt(),
});

export const accountSuspensions = pgTable("account_suspensions", {
  accountId: uuid("account_id").primaryKey(),
  moderatorId: uuid("moderator_id"),
  reason: defaulted("reason"),
  createdAt: createdAt(),
});

export const accountLikes = pgTable("account_likes", filmShelfColumns());

export const accountStats = pgTable("account_stats", {
  accountId: uuid("account_id").primaryKey(),
  followersCount: counter("followers_count"),
  followingCount: counter("following_count"),
  watchedCount: counter("watched_count"),
  watchlistCount: counter("watchlist_count"),
  likesCount: counter("likes_count"),
  listsCount: counter("lists_count"),
  reviewsCount: counter("reviews_count"),
  diaryCount: counter("diary_count"),
  updatedAt: updatedAt(),
});

export const accountWatched = pgTable("account_watched", {
  accountId: accountId(),
  tmdbId: tmdbId(),
  ...filmSnapshotColumns(),
  payload: payload(),
  firstWatchedAt: stamp("first_watched_at"),
  lastWatchedAt: stamp("last_watched_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const accountWatchlist = pgTable(
  "account_watchlist",
  filmShelfColumns(),
);

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey(),
  username: text("username"),
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  backgroundUrl: text("background_url"),
  bio: text("bio"),
  location: text("location"),
  links: textList("links"),
  isPrivate: flag("is_private"),
  isActive: flag("is_active"),
  deactivatedAt: timestamptz("deactivated_at"),
  status: text("status").generatedAlwaysAs(DB_GENERATED),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const authAccounts = pgTable("auth_accounts", {
  id: id(),
  userId: uuid("user_id").notNull(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: authTime("access_token_expires_at"),
  refreshTokenExpiresAt: authTime("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: authCreatedAt(),
  updatedAt: authUpdatedAt(),
});

export const authPasskeys = pgTable("auth_passkeys", {
  id: id(),
  userId: uuid("user_id").notNull(),
  name: text("name"),
  publicKey: text("public_key").notNull(),
  credentialId: text("credential_id").notNull(),
  counter: integer("counter").notNull(),
  deviceType: text("device_type").notNull(),
  backedUp: boolean("backed_up").notNull(),
  transports: text("transports"),
  aaguid: text("aaguid"),
  createdAt: authTime("created_at").default(DB_DEFAULT),
});

export const authSessions = pgTable("auth_sessions", {
  id: id(),
  userId: uuid("user_id").notNull(),
  token: text("token").notNull(),
  expiresAt: authTime("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: authCreatedAt(),
  updatedAt: authUpdatedAt(),
});

export const authUsers = pgTable("auth_users", {
  id: id(),
  name: defaulted("name"),
  email: text("email").notNull(),
  emailVerified: flag("email_verified"),
  image: text("image"),
  isSeed: flag("is_seed"),
  createdAt: authCreatedAt(),
  updatedAt: authUpdatedAt(),
});

export const authVerifications = pgTable("auth_verifications", {
  id: id(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: authTime("expires_at").notNull(),
  createdAt: authCreatedAt(),
  updatedAt: authUpdatedAt(),
});

export const filmCatalog = pgTable("film_catalog", {
  tmdbId: integer("tmdb_id").primaryKey(),
  title: text("title").notNull(),
  originalTitle: text("original_title"),
  posterPath: text("poster_path"),
  backdropPath: text("backdrop_path"),
  releaseDate: date("release_date", { mode: "string" }),
  status: text("status"),
  originalLanguage: text("original_language"),
  originCountries: textList("origin_countries"),
  genreIds: integer("genre_ids").array().notNull().default(DB_DEFAULT),
  runtimeMinutes: integer("runtime_minutes"),
  voteAverage: numeric("vote_average", { mode: "number" }),
  voteCount: counter("vote_count"),
  popularity: numeric("popularity", { mode: "number" })
    .notNull()
    .default(DB_DEFAULT),
  qualityScore: real("quality_score").notNull().default(DB_DEFAULT),
  qualityFlags: textList("quality_flags"),
  eligible: flag("eligible"),
  fetchedAt: stamp("fetched_at"),
  updatedAt: updatedAt(),
});

export const filmStats = pgTable("film_stats", {
  tmdbId: integer("tmdb_id").primaryKey(),
  watchedCount: counter("watched_count"),
  likedCount: counter("liked_count"),
  listedCount: counter("listed_count"),
  watchlistCount: counter("watchlist_count"),
  reviewsCount: counter("reviews_count"),
  ratings: integer("ratings").array().notNull().default(DB_DEFAULT),
  ratingsCount: integer("ratings_count").generatedAlwaysAs(DB_GENERATED),
  ratingAverage: numeric("rating_average", {
    mode: "number",
  }).generatedAlwaysAs(DB_GENERATED),
  updatedAt: updatedAt(),
});

export const listItems = pgTable("list_items", {
  listId: uuid("list_id").notNull(),
  tmdbId: tmdbId(),
  ...filmSnapshotColumns(),
  payload: payload(),
  position: counter("position"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const listLikes = pgTable("list_likes", {
  listId: uuid("list_id").notNull(),
  accountId: accountId(),
  createdAt: createdAt(),
});

export const lists = pgTable("lists", {
  id: id(),
  accountId: accountId(),
  slug: defaulted("slug"),
  title: text("title").notNull(),
  description: defaulted("description"),
  posterPath: text("poster_path"),
  backdropPath: text("backdrop_path"),
  isRanked: flag("is_ranked"),
  isPrivate: flag("is_private"),
  kind: text("kind").$type<"movie" | "series">().notNull().default(DB_DEFAULT),
  itemsCount: counter("items_count"),
  likesCount: counter("likes_count"),
  reviewsCount: counter("reviews_count"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const movieRatings = pgTable(
  "movie_ratings",
  {
    tmdbId: tmdbId(),
    kind: text("kind").notNull().default("movie"),
    ratings: jsonb("ratings"),
    fetchedAt: timestamptz("fetched_at"),
    attemptedAt: stamp("attempted_at"),
    refreshAt: timestamptz("refresh_at"),
    lastStatus: smallint("last_status"),
  },
  (table) => [primaryKey({ columns: [table.tmdbId, table.kind] })],
);

export const notifications = pgTable("notifications", {
  id: id(),
  userId: uuid("user_id").notNull(),
  actorId: uuid("actor_id"),
  type: text("type").notNull(),
  payload: payload(),
  listId: uuid("list_id"),
  reviewId: uuid("review_id"),
  seriesReviewId: uuid("series_review_id"),
  postId: uuid("post_id"),
  dedupeKey: text("dedupe_key"),
  read: flag("read"),
  readAt: timestamptz("read_at"),
  createdAt: createdAt(),
});

export const reviewLikes = pgTable("review_likes", {
  reviewId: uuid("review_id").notNull(),
  accountId: accountId(),
  createdAt: createdAt(),
});

export const reviewReplies = pgTable("review_replies", {
  id: id(),
  reviewId: uuid("review_id"),
  seriesReviewId: uuid("series_review_id"),
  accountId: accountId(),
  content: text("content").notNull(),
  createdAt: createdAt(),
  editedAt: timestamptz("edited_at"),
});

export const reviews = pgTable("reviews", {
  id: id(),
  accountId: accountId(),
  tmdbId: integer("tmdb_id"),
  listId: uuid("list_id"),
  title: text("title"),
  posterPath: text("poster_path"),
  backdropPath: text("backdrop_path"),
  releaseDate: date("release_date", { mode: "string" }),
  content: defaulted("content"),
  rating: numeric("rating", { mode: "number" }),
  isSpoiler: flag("is_spoiler"),
  likesCount: counter("likes_count"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const accountSeries = pgTable(
  "account_series",
  {
    accountId: accountId(),
    tmdbId: tmdbId(),
    ...seriesSnapshotColumns(),
    payload: payload(),
    cursorSeason: integer("cursor_season"),
    cursorEpisode: integer("cursor_episode"),
    watchedCount: counter("watched_count"),
    airedTotal: counter("aired_total"),
    rewatchCount: counter("rewatch_count"),
    startedAt: timestamptz("started_at"),
    lastWatchedAt: timestamptz("last_watched_at"),
    completedAt: timestamptz("completed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  byAccountAndTitle,
);

export const accountSeriesRatings = pgTable("account_series_ratings", {
  accountId: accountId(),
  tmdbId: tmdbId(),
  seasonNumber: integer("season_number").notNull(),
  episodeNumber: integer("episode_number"),
  rating: numeric("rating", { mode: "number" }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const accountSeriesReviews = pgTable(
  "account_series_reviews",
  {
    id: uuid("id").notNull().default(DB_DEFAULT),
    accountId: accountId(),
    tmdbId: tmdbId(),
    ...seriesSnapshotColumns(),
    content: defaulted("content"),
    rating: numeric("rating", { mode: "number" }),
    isSpoiler: flag("is_spoiler"),
    likesCount: counter("likes_count"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  byAccountAndTitle,
);

export const accountSeriesReviewLikes = pgTable(
  "account_series_review_likes",
  {
    authorId: uuid("author_id").notNull(),
    tmdbId: tmdbId(),
    accountId: accountId(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.authorId, table.tmdbId, table.accountId] }),
  ],
);

export const accountSeriesDiary = pgTable("account_series_diary", {
  id: id(),
  accountId: accountId(),
  tmdbId: tmdbId(),
  ...seriesSnapshotColumns(),
  seasonNumber: integer("season_number").notNull(),
  episodeNumber: integer("episode_number").notNull(),
  watchedOn: date("watched_on", { mode: "string" })
    .notNull()
    .default(DB_DEFAULT),
  watchedAt: stamp("watched_at"),
  isRewatch: flag("is_rewatch"),
  createdAt: createdAt(),
});

export const accountSeriesLikes = pgTable(
  "account_series_likes",
  seriesShelfColumns(),
  byAccountAndTitle,
);

export const accountSeriesFavorites = pgTable(
  "account_series_favorites",
  {
    accountId: accountId(),
    tmdbId: tmdbId(),
    position: smallint("position").notNull(),
    createdAt: createdAt(),
  },
  byAccountAndTitle,
);

export const accountSeriesWatchlist = pgTable(
  "account_series_watchlist",
  seriesShelfColumns(),
  byAccountAndTitle,
);

export const posts = pgTable("posts", {
  id: id(),
  accountId: accountId(),
  parentId: uuid("parent_id"),
  rootId: uuid("root_id"),
  content: defaulted("content"),
  isSpoiler: flag("is_spoiler"),
  reviewId: uuid("review_id"),
  seriesReviewId: uuid("series_review_id"),
  listId: uuid("list_id"),
  likesCount: counter("likes_count"),
  repliesCount: counter("replies_count"),
  createdAt: createdAt(),
  editedAt: timestamptz("edited_at"),
  deletedAt: timestamptz("deleted_at"),
});

export const postMedia = pgTable("post_media", {
  id: id(),
  accountId: accountId(),
  postId: uuid("post_id"),
  position: smallint("position").notNull().default(DB_DEFAULT),
  key: text("key").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  alt: defaulted("alt"),
  createdAt: createdAt(),
});

export const postTags = pgTable(
  "post_tags",
  {
    postId: uuid("post_id").notNull(),
    kind: text("kind").notNull(),
    tmdbId: tmdbId(),
    name: text("name").notNull(),
    imagePath: text("image_path"),
    position: smallint("position").notNull().default(DB_DEFAULT),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.kind, table.tmdbId] }),
  ],
);

export const postLikes = pgTable(
  "post_likes",
  {
    postId: uuid("post_id").notNull(),
    accountId: accountId(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.postId, table.accountId] })],
);
