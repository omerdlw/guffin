import {
  type AnyColumn,
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  isNotNull,
  sql,
  countDistinct,
  inArray,
} from "drizzle-orm";
import type { Session } from "#lib/db";
import {
  accountSeries,
  accountSeriesDiary,
  accountSeriesFavorites,
  accountSeriesLikes,
  accountSeriesReviews,
  accountSeriesWatchlist,
  accountActivity,
  accountDiary,
  accountFavorites,
  accountLikes,
  accountStats,
  accountWatched,
  accountWatchlist,
  reviews,
} from "#lib/schema";
import type { AccountList } from "@guffin/shared/features/lists/model";
import { getListsPage } from "#features/lists";
import { seriesProgressWhere } from "#features/library";
import type {
  ReviewSummary,
  AccountReview,
} from "@guffin/shared/features/reviews/model";
import {
  activityStart,
  FAVORITES_MAX,
  type ActivityDays,
  foldActivityDays,
  ACTIVITY_GROUPS,
  type ActivityMedia,
} from "@guffin/shared/features/account/model";
import {
  seriesReviewColumns,
  getReviewsPage,
  getReviewSummary,
  posterTint,
  summarizeRatings,
  toRating,
} from "#features/reviews";
import type { AccountStats } from "#features/account";
import { forViewer, withSession } from "#lib/action";

const CONTINUING = 6;

const RECENT = 6;

const RECENT_SCAN = 80;

const WATCHLIST = 9;

const REVIEWS = 5;

const LISTS = 3;

interface SeriesEpisode {
  episode: number;
  isRewatch: boolean;
  posterPath: string | null;
  season: number;
  title: string;
  tmdbId: number;
}

export interface SeriesContinuing {
  airedTotal: number;
  episode: number | null;
  lastWatchedAt: string | null;
  posterPath: string | null;
  season: number | null;
  title: string;
  tmdbId: number;
  watchedCount: number;
}

interface SeriesTitle {
  posterPath: string | null;
  title: string;
  tmdbId: number;
}

interface SeriesStats {
  completed: number;
  episodes: number;
  episodesThisYear: number;
  started: number;
  watchlist: number;
}

interface SeriesReviewRow {
  authorId: string;
  content: string;
  firstAirDate: string | null;
  id: string;
  isSpoiler: boolean;
  liked: boolean;
  likes: number;
  posterPath: string | null;
  rating: number | null;
  title: string;
  tmdbId: number;
  updatedAt: string;
}

export interface SeriesOverview {
  activity: ActivityDays;
  favorites: SeriesTitle[];
  continuing: SeriesContinuing[];
  lists: AccountList[];
  recent: SeriesEpisode[];
  reviews: SeriesReviewRow[];
  stats: SeriesStats;
  popular: SeriesReviewRow[];
  summary: ReviewSummary;
  watchlist: SeriesTitle[];
}

const yearStart = () => `${new Date().getUTCFullYear()}-01-01`;

function continuingShows(
  session: Session,
  accountId: string,
): Promise<SeriesContinuing[]> {
  return session.db
    .select({
      airedTotal: accountSeries.airedTotal,
      episode: accountSeries.cursorEpisode,
      lastWatchedAt: accountSeries.lastWatchedAt,
      posterPath: accountSeries.posterPath,
      season: accountSeries.cursorSeason,
      title: accountSeries.title,
      tmdbId: accountSeries.tmdbId,
      watchedCount: accountSeries.watchedCount,
    })
    .from(accountSeries)
    .where(seriesProgressWhere("watching", accountId))
    .orderBy(desc(accountSeries.lastWatchedAt))
    .limit(CONTINUING);
}

async function recentEpisodes(
  session: Session,
  accountId: string,
): Promise<SeriesEpisode[]> {
  const rows = await session.db
    .select({
      episode: accountSeriesDiary.episodeNumber,
      isRewatch: accountSeriesDiary.isRewatch,
      posterPath: accountSeriesDiary.posterPath,
      season: accountSeriesDiary.seasonNumber,
      title: accountSeriesDiary.title,
      tmdbId: accountSeriesDiary.tmdbId,
    })
    .from(accountSeriesDiary)
    .where(eq(accountSeriesDiary.accountId, accountId))
    .orderBy(
      desc(accountSeriesDiary.watchedAt),
      desc(accountSeriesDiary.createdAt),
    )
    .limit(RECENT_SCAN);

  const seen = new Set<number>();
  const shows: SeriesEpisode[] = [];
  for (const row of rows) {
    if (seen.has(row.tmdbId)) continue;
    seen.add(row.tmdbId);
    shows.push(row);
    if (shows.length === RECENT) break;
  }
  return shows;
}

async function seriesActivity(
  session: Session,
  accountId: string,
): Promise<ActivityDays> {
  const total = sql<number>`count(*)::int`;
  const day = sql<string>`${accountSeriesDiary.watchedOn}::text`;
  const rows = await session.db
    .select({ day, total })
    .from(accountSeriesDiary)
    .where(
      and(
        eq(accountSeriesDiary.accountId, accountId),
        gte(
          accountSeriesDiary.watchedOn,
          new Date(activityStart()).toISOString().slice(0, 10),
        ),
      ),
    )
    .groupBy(accountSeriesDiary.watchedOn);
  return foldActivityDays(rows).days;
}

async function seriesStats(
  session: Session,
  accountId: string,
): Promise<SeriesStats> {
  const [[shows], [thisYear], [queued]] = await Promise.all([
    session.db
      .select({
        completed: sql<number>`count(${accountSeries.completedAt})::int`,
        episodes: sql<number>`coalesce(sum(${accountSeries.watchedCount}), 0)::int`,
        started: count(),
      })
      .from(accountSeries)
      .where(
        and(
          eq(accountSeries.accountId, accountId),
          isNotNull(accountSeries.cursorSeason),
        ),
      ),
    session.db
      .select({ total: count() })
      .from(accountSeriesDiary)
      .where(
        and(
          eq(accountSeriesDiary.accountId, accountId),
          gte(accountSeriesDiary.watchedOn, yearStart()),
        ),
      ),
    session.db
      .select({ total: count() })
      .from(accountSeriesWatchlist)
      .where(eq(accountSeriesWatchlist.accountId, accountId)),
  ]);
  return {
    completed: shows?.completed ?? 0,
    episodes: shows?.episodes ?? 0,
    episodesThisYear: thisYear?.total ?? 0,
    started: shows?.started ?? 0,
    watchlist: queued?.total ?? 0,
  };
}

async function seriesRatings(
  session: Session,
  accountId: string,
  viewerId: string | null,
): Promise<{
  reviews: SeriesReviewRow[];
  summary: ReviewSummary;
  popular: SeriesReviewRow[];
}> {
  const rows = await session.db
    .select(seriesReviewColumns(viewerId))
    .from(accountSeriesReviews)
    .where(eq(accountSeriesReviews.accountId, accountId))
    .orderBy(desc(accountSeriesReviews.updatedAt));

  const texts = rows
    .filter((row) => row.content.trim())
    .map((row) => ({ ...row, rating: toRating(row.rating) }));
  const latest = texts.slice(0, REVIEWS);
  const popular = texts
    .filter((row) => row.likes > 0)
    .sort((a, b) => b.likes - a.likes || (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, REVIEWS);
  const summary = summarizeRatings(
    rows.map((row) => ({
      rating: row.rating,
      total: 1,
      written: row.content.trim() !== "",
    })),
  );
  return { reviews: latest, popular, summary };
}

function favoriteShows(session: Session, accountId: string) {
  return session.db
    .select({
      posterPath: accountSeriesLikes.posterPath,
      title: accountSeriesLikes.title,
      tmdbId: accountSeriesLikes.tmdbId,
    })
    .from(accountSeriesFavorites)
    .innerJoin(
      accountSeriesLikes,
      and(
        eq(accountSeriesLikes.accountId, accountSeriesFavorites.accountId),
        eq(accountSeriesLikes.tmdbId, accountSeriesFavorites.tmdbId),
      ),
    )
    .where(eq(accountSeriesFavorites.accountId, accountId))
    .orderBy(asc(accountSeriesFavorites.position))
    .limit(FAVORITES_MAX);
}

function queuedShows(session: Session, accountId: string) {
  return session.db
    .select({
      posterPath: accountSeriesWatchlist.posterPath,
      title: accountSeriesWatchlist.title,
      tmdbId: accountSeriesWatchlist.tmdbId,
    })
    .from(accountSeriesWatchlist)
    .where(eq(accountSeriesWatchlist.accountId, accountId))
    .orderBy(desc(accountSeriesWatchlist.createdAt))
    .limit(WATCHLIST);
}

async function getSeriesOverview({
  accountId,
  session,
  viewerId,
}: {
  accountId: string;
  session: Session;
  viewerId: string | null;
}): Promise<SeriesOverview> {
  const [
    activity,
    continuing,
    favorites,
    lists,
    recent,
    ratings,
    stats,
    watchlist,
  ] = await Promise.all([
    seriesActivity(session, accountId),
    continuingShows(session, accountId),
    favoriteShows(session, accountId),
    getListsPage({ accountId, kind: "series", session, sort: "updated" }),
    recentEpisodes(session, accountId),
    seriesRatings(session, accountId, viewerId),
    seriesStats(session, accountId),
    queuedShows(session, accountId),
  ]);

  return {
    activity,
    continuing,
    favorites,
    lists: lists.items.slice(0, LISTS),
    recent,
    reviews: ratings.reviews,
    stats,
    summary: ratings.summary,
    popular: ratings.popular,
    watchlist,
  };
}

export interface AccountNumbers {
  activity: ActivityDays;
  stats: AccountStats;
}

async function watchedThisYear(
  session: Session,
  accountId: string,
): Promise<number> {
  const [row] = await session.db
    .select({ total: countDistinct(accountDiary.tmdbId) })
    .from(accountDiary)
    .where(
      and(
        eq(accountDiary.accountId, accountId),
        gte(accountDiary.watchedOn, yearStart()),
      ),
    );
  return row?.total ?? 0;
}

async function activityDays(
  session: Session,
  accountId: string,
  media: ActivityMedia = "movies",
): Promise<ActivityDays> {
  const day = sql<string>`(${accountActivity.createdAt} at time zone 'UTC')::date`;
  const total = sql<number>`count(*)::int`;
  const rows = await session.db
    .select({ day, total })
    .from(accountActivity)
    .where(
      and(
        eq(accountActivity.accountId, accountId),
        inArray(accountActivity.type, [...ACTIVITY_GROUPS[media].all.types]),
        gte(accountActivity.createdAt, new Date(activityStart()).toISOString()),
      ),
    )
    .groupBy(day);
  return foldActivityDays(rows).days;
}

async function getAccountNumbers({
  accountId,
  session,
}: {
  accountId: string;
  session: Session;
}): Promise<AccountNumbers | null> {
  const [[row], thisYear, activity] = await Promise.all([
    session.db
      .select()
      .from(accountStats)
      .where(eq(accountStats.accountId, accountId)),
    watchedThisYear(session, accountId),
    activityDays(session, accountId),
  ]);
  if (!row) return null;

  return {
    activity,
    stats: {
      followers: row.followersCount,
      following: row.followingCount,
      lists: row.listsCount,
      thisYear,
      watched: row.watchedCount,
      watchlist: row.watchlistCount,
    },
  };
}

export interface OverviewTitle {
  posterPath: string | null;
  rating: number | null;
  title: string;
  tmdbId: number;
  year: string | null;
}

export interface RecentTitle extends OverviewTitle {
  hasReview: boolean;
  isRewatch: boolean;
  liked: boolean;
  tint: string | null;
}

export interface AccountOverview {
  favorites: OverviewTitle[];
  lists: AccountList[];
  popular: AccountReview[];
  recent: RecentTitle[];
  reviews: AccountReview[];
  summary: ReviewSummary;
  watchlist: OverviewTitle[];
}

const ownReview = (accountId: string, tmdbId: AnyColumn) =>
  and(eq(reviews.accountId, accountId), eq(reviews.tmdbId, tmdbId));

function recentTitles(session: Session, accountId: string) {
  return session.db
    .select({
      hasReview: sql<boolean>`coalesce(${reviews.content} <> '', false)`,
      isRewatch: sql<boolean>`exists (select 1 from ${accountDiary} where ${accountDiary.accountId} = ${accountWatched.accountId} and ${accountDiary.tmdbId} = ${accountWatched.tmdbId} and ${accountDiary.isRewatch})`,
      liked: sql<boolean>`${accountLikes.tmdbId} is not null`,
      posterPath: accountWatched.posterPath,
      rating: reviews.rating,
      releaseDate: accountWatched.releaseDate,
      title: accountWatched.title,
      tmdbId: accountWatched.tmdbId,
    })
    .from(accountWatched)
    .leftJoin(reviews, ownReview(accountId, accountWatched.tmdbId))
    .leftJoin(
      accountLikes,
      and(
        eq(accountLikes.accountId, accountId),
        eq(accountLikes.tmdbId, accountWatched.tmdbId),
      ),
    )
    .where(eq(accountWatched.accountId, accountId))
    .orderBy(desc(accountWatched.lastWatchedAt), desc(accountWatched.tmdbId))
    .limit(RECENT);
}

const toTitle = (row: {
  posterPath: string | null;
  rating: string | number | null;
  releaseDate: string | null;
  title: string;
  tmdbId: number;
}): OverviewTitle => ({
  posterPath: row.posterPath,
  rating: toRating(row.rating),
  title: row.title,
  tmdbId: row.tmdbId,
  year: row.releaseDate?.slice(0, 4) ?? null,
});

function favoriteFilms(session: Session, accountId: string) {
  return session.db
    .select({
      posterPath: accountLikes.posterPath,
      rating: reviews.rating,
      releaseDate: accountLikes.releaseDate,
      title: accountLikes.title,
      tmdbId: accountLikes.tmdbId,
    })
    .from(accountFavorites)
    .innerJoin(
      accountLikes,
      and(
        eq(accountLikes.accountId, accountFavorites.accountId),
        eq(accountLikes.tmdbId, accountFavorites.tmdbId),
      ),
    )
    .leftJoin(reviews, ownReview(accountId, accountFavorites.tmdbId))
    .where(eq(accountFavorites.accountId, accountId))
    .orderBy(asc(accountFavorites.position))
    .limit(FAVORITES_MAX);
}

function queuedFilms(session: Session, accountId: string) {
  return session.db
    .select({
      posterPath: accountWatchlist.posterPath,
      rating: sql<null>`null`,
      releaseDate: accountWatchlist.releaseDate,
      title: accountWatchlist.title,
      tmdbId: accountWatchlist.tmdbId,
    })
    .from(accountWatchlist)
    .where(eq(accountWatchlist.accountId, accountId))
    .orderBy(desc(accountWatchlist.createdAt), desc(accountWatchlist.tmdbId))
    .limit(WATCHLIST);
}

async function getAccountOverview({
  accountId,
  session,
  viewerId,
}: {
  accountId: string;
  session: Session;
  viewerId: string | null;
}): Promise<AccountOverview> {
  const written = (sort: "likes_desc" | "newest") =>
    getReviewsPage({
      accountId,
      kind: "written",
      session,
      sort,
      viewerId,
    });
  const [favorites, recent, watchlist, newest, popular, summary, lists] =
    await Promise.all([
      favoriteFilms(session, accountId),
      recentTitles(session, accountId),
      queuedFilms(session, accountId),
      written("newest"),
      written("likes_desc"),
      getReviewSummary({ accountId, session }),
      getListsPage({ accountId, kind: "movie", session, sort: "updated" }),
    ]);
  const tints = await Promise.all(
    recent.map((row) => posterTint(row.posterPath)),
  );

  return {
    favorites: favorites.map(toTitle),
    lists: lists.items.slice(0, LISTS),
    recent: recent.map((row, index) => ({
      ...toTitle(row),
      hasReview: Boolean(row.hasReview),
      isRewatch: Boolean(row.isRewatch),
      liked: Boolean(row.liked),
      tint: tints[index] ?? null,
    })),
    popular: popular.items.filter((r) => r.likesCount > 0).slice(0, REVIEWS),
    reviews: newest.items.slice(0, REVIEWS),
    summary,
    watchlist: watchlist.map(toTitle),
  };
}

export const reads = {
  activityDays: withSession(activityDays),
  getAccountNumbers: forViewer(getAccountNumbers),
  getAccountOverview: forViewer(getAccountOverview),
  getSeriesOverview: forViewer(getSeriesOverview),
};
