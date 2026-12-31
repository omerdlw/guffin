import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  lt,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { Session } from "#lib/db";
import {
  accountFollows,
  accountDiary,
  accountLikes,
  accounts,
  reviewLikes,
  reviewReplies,
  reviews,
  accountSeriesDiary,
  accountSeriesLikes,
  accountSeriesReviewLikes,
  accountSeriesReviews,
  lists,
} from "#lib/schema";
import {
  type MentionCandidate,
  type MovieReview,
  type MovieReviewFilter,
  type MovieReviewSort,
  type ReplyFilter,
  type ReplyFocus,
  type ReplySort,
  type ReplyThread,
  type ReviewRepliesPage,
  type ReviewReply,
  type ReviewStats,
  REPLIES_PAGE_SIZE,
  type ReviewKind,
  REVIEW_BOARD_MORE,
  REVIEWS_PAGE_SIZE,
  type ReviewSort,
  type ReviewsPage,
  type ReviewSummary,
  getReplyValidationError,
  getReviewValidationError,
  MOVIE_REVIEW_FILTERS,
  MOVIE_REVIEW_SORTS,
  OWN_REVIEW_REPLY,
  REPLY_FILTERS,
  REPLY_SORTS,
  replySearchTerm,
  REVIEW_KINDS,
  REVIEW_SORTS,
} from "@guffin/shared/features/reviews/model";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import {
  getAmbientPalette,
  getMovieDetails,
  getAnySeriesDetails,
} from "#lib/tmdb";
import { unhidden } from "#features/safety";
import { z } from "zod";
import {
  ID,
  readAction,
  TMDB_ID,
  writeAction,
  OFFSET,
  oneOf,
  pageLoader,
  forViewer,
} from "#lib/action";
import { type ActionResult, fail, ok } from "@guffin/shared/lib/result";
import { loadAccountPage } from "#features/account";

interface ReviewRow {
  author: {
    avatar_url: string | null;
    display_name: string | null;
    id: string;
    username: string;
  } | null;
  content: string;
  created_at: string;
  id: string;
  is_spoiler: boolean;
  likes_count: number;
  rating: number | null;
  replies_count: number;
  updated_at: string;
}

const REVIEW_COLUMNS = {
  author: {
    avatar_url: accounts.avatarUrl,
    display_name: accounts.displayName,
    id: accounts.id,
    username: sql<string>`${accounts.username}`,
  },
  content: reviews.content,
  created_at: reviews.createdAt,
  id: reviews.id,
  is_spoiler: reviews.isSpoiler,
  likes_count: reviews.likesCount,
  rating: reviews.rating,
  replies_count: sql<number>`(select count(*)::int from ${reviewReplies} where ${reviewReplies.reviewId} = ${reviews.id})`,
  updated_at: reviews.updatedAt,
};

const REVIEW_ORDER: Record<MovieReviewSort, SQL> = {
  likes_asc: sql`${reviews.likesCount} asc nulls last`,
  likes_desc: sql`${reviews.likesCount} desc nulls last`,
  newest: sql`${reviews.updatedAt} desc nulls last`,
  oldest: sql`${reviews.updatedAt} asc nulls last`,
  rating_asc: sql`${reviews.rating} asc nulls last`,
  rating_desc: sql`${reviews.rating} desc nulls last`,
};

export const toRating = (rating: string | number | null) =>
  rating === null ? null : Number(rating);

const toMember = ({
  avatarUrl,
  displayName,
  id,
  username,
}: {
  avatarUrl: string | null;
  displayName: string | null;
  id: string;
  username: string;
}) => ({ avatarUrl, displayName: displayName || username, id, username });

export async function posterTint(
  posterPath: string | null,
): Promise<string | null> {
  const palette = await getAmbientPalette(
    tmdbImageUrl("poster", posterPath, "w185"),
  );
  return palette?.regions.bottom.color ?? null;
}

async function idSet<T>(
  wanted: boolean,
  lookup: () => PromiseLike<{ id: T }[]>,
): Promise<Set<T>> {
  return new Set(wanted ? (await lookup()).map((row) => row.id) : []);
}

export function summarizeRatings(
  rows: readonly {
    rating: string | number | null;
    total: number;
    written: boolean;
  }[],
): ReviewSummary {
  const distribution = new Array<number>(10).fill(0);
  let sum = 0;
  let rated = 0;
  let written = 0;
  for (const row of rows) {
    if (row.written) written += row.total;
    const score = Number(row.rating ?? 0);
    const step = Math.round(score * 2) - 1;
    if (step < 0 || step > 9) continue;
    distribution[step] += row.total;
    rated += row.total;
    sum += score * row.total;
  }
  return {
    average: rated > 0 ? sum / rated : null,
    distribution,
    rated,
    written,
  };
}

function toMovieReview(
  row: ReviewRow,
  author: NonNullable<ReviewRow["author"]>,
  liked: boolean,
  lovedBy: ReadonlySet<string>,
): MovieReview {
  return {
    author: toMember({
      avatarUrl: author.avatar_url,
      displayName: author.display_name,
      id: author.id,
      username: author.username,
    }),
    authorLiked: lovedBy.has(author.id),
    content: row.content,
    createdAt: row.created_at,
    id: row.id,
    isSpoiler: row.is_spoiler,
    liked,
    likesCount: row.likes_count,
    rating: toRating(row.rating),
    repliesCount: Number(row.replies_count ?? 0),
    updatedAt: row.updated_at,
  };
}

function movieReviewsWhere({
  authorId,
  filter,
  tmdbId,
  username,
  viewerId,
  withRatings,
}: {
  authorId?: string | null;
  filter: MovieReviewFilter;
  tmdbId: number;
  username?: string | null;
  viewerId: string | null;
  withRatings: boolean;
}): SQL | undefined {
  const stars = filter === "all" ? null : Number(filter);
  return and(
    eq(reviews.tmdbId, tmdbId),
    authorId ? eq(reviews.accountId, authorId) : undefined,
    username ? eq(accounts.username, username.toLowerCase()) : undefined,
    viewerId && !authorId && !username
      ? unhidden(reviews.accountId)
      : undefined,
    withRatings ? undefined : ne(reviews.content, ""),
    ...(stars === null
      ? []
      : [gte(reviews.rating, stars), lt(reviews.rating, stars + 1)]),
  );
}

async function movieReactions(
  session: Session,
  tmdbId: number,
  rows: readonly { author: { id: string }; id: string }[],
  viewerId: string | null,
) {
  const [liked, lovedBy] = await Promise.all([
    idSet(viewerId !== null && rows.length > 0, () =>
      session.db
        .select({ id: reviewLikes.reviewId })
        .from(reviewLikes)
        .where(
          and(
            eq(reviewLikes.accountId, viewerId!),
            inArray(
              reviewLikes.reviewId,
              rows.map((row) => row.id),
            ),
          ),
        ),
    ),
    idSet(rows.length > 0, () =>
      session.db
        .select({ id: accountLikes.accountId })
        .from(accountLikes)
        .where(
          and(
            eq(accountLikes.tmdbId, tmdbId),
            inArray(
              accountLikes.accountId,
              rows.map((row) => row.author.id),
            ),
          ),
        ),
    ),
  ]);
  return { liked, lovedBy };
}

export async function getMovieReviews({
  authorId,
  filter = "all",
  from = 0,
  limit,
  session,
  sort,
  tmdbId,
  username,
  viewerId,
  withRatings = false,
}: {
  authorId?: string | null;
  filter?: MovieReviewFilter;
  from?: number;
  limit: number;
  session: Session;
  sort: MovieReviewSort;
  tmdbId: number;
  username?: string | null;
  viewerId: string | null;
  withRatings?: boolean;
}): Promise<{ reviews: MovieReview[]; total: number }> {
  const where = movieReviewsWhere({
    authorId,
    filter,
    tmdbId,
    username,
    viewerId,
    withRatings,
  });
  const [rows, [counted]] = await Promise.all([
    session.db
      .select(REVIEW_COLUMNS)
      .from(reviews)
      .innerJoin(accounts, eq(accounts.id, reviews.accountId))
      .where(where)
      .orderBy(REVIEW_ORDER[sort], asc(reviews.id))
      .limit(limit)
      .offset(from),
    session.db
      .select({ total: count() })
      .from(reviews)
      .innerJoin(accounts, eq(accounts.id, reviews.accountId))
      .where(where),
  ]);
  const { liked, lovedBy } = await movieReactions(
    session,
    tmdbId,
    rows,
    viewerId,
  );

  return {
    reviews: rows.map((row) =>
      toMovieReview(row, row.author, liked.has(row.id), lovedBy),
    ),
    total: counted?.total ?? 0,
  };
}

export async function getReviewStats({
  session,
  tmdbId,
  username,
}: {
  session: Session;
  tmdbId: number;
  username?: string | null;
}): Promise<ReviewStats> {
  const name = username ? username.toLowerCase() : null;
  const [data, [written]] = await Promise.all([
    session.call("get_review_stats", { p_tmdb_id: tmdbId, p_username: name }),
    session.db
      .select({ total: count() })
      .from(reviews)
      .innerJoin(accounts, eq(accounts.id, reviews.accountId))
      .where(
        and(
          eq(reviews.tmdbId, tmdbId),
          ne(reviews.content, ""),
          name ? eq(accounts.username, name) : undefined,
        ),
      ),
  ]);

  const stats = data[0];
  const average = stats?.average ?? null;
  return {
    average: average === null ? null : Number(average),
    rated: Number(stats?.rated ?? 0),
    total: written?.total ?? 0,
  };
}

const ACCOUNT_ORDER: Record<ReviewSort, SQL> = {
  likes_desc: sql`${reviews.likesCount} desc`,
  newest: sql`${reviews.updatedAt} desc`,
  oldest: sql`${reviews.updatedAt} asc`,
  rating_asc: sql`${reviews.rating} asc nulls last`,
  rating_desc: sql`${reviews.rating} desc nulls last`,
};

function reviewPage<Row>(rows: Row[], offset: number) {
  return {
    page: rows.slice(0, REVIEWS_PAGE_SIZE),
    next: rows.length > REVIEWS_PAGE_SIZE ? offset + REVIEWS_PAGE_SIZE : null,
  };
}

const gridTints = (
  kind: ReviewKind,
  page: readonly { posterPath: string | null }[],
) =>
  kind === "ratings"
    ? Promise.all(page.map((row) => posterTint(row.posterPath)))
    : [];

function theirs(accountId: string) {
  return and(eq(reviews.accountId, accountId), isNotNull(reviews.tmdbId));
}

export async function getReviewsPage({
  accountId,
  kind,
  offset = 0,
  session,
  sort,
  viewerId,
}: {
  accountId: string;
  kind: ReviewKind;
  offset?: number;
  session: Session;
  sort: ReviewSort;
  viewerId: string | null;
}): Promise<ReviewsPage> {
  const rows = await session.db
    .select({
      content: reviews.content,
      id: reviews.id,
      isSpoiler: reviews.isSpoiler,
      likesCount: reviews.likesCount,
      posterPath: reviews.posterPath,
      rating: reviews.rating,
      releaseDate: reviews.releaseDate,
      title: reviews.title,
      tmdbId: reviews.tmdbId,
      updatedAt: reviews.updatedAt,
      total: sql<number>`count(*) over()`.mapWith(Number),
    })
    .from(reviews)
    .where(
      and(
        theirs(accountId),
        kind === "written" ? ne(reviews.content, "") : undefined,
        kind === "ratings" ? eq(reviews.content, "") : undefined,
      ),
    )
    .orderBy(
      ACCOUNT_ORDER[sort],
      sql`${reviews.updatedAt} desc`,
      asc(reviews.id),
    )
    .limit(REVIEWS_PAGE_SIZE + 1)
    .offset(offset);

  const { page, next } = reviewPage(rows, offset);
  const liked = await idSet(viewerId !== null && page.length > 0, () =>
    session.db
      .select({ id: reviewLikes.reviewId })
      .from(reviewLikes)
      .where(
        and(
          eq(reviewLikes.accountId, viewerId!),
          inArray(
            reviewLikes.reviewId,
            page.map((row) => row.id),
          ),
        ),
      ),
  );
  const ids = page.flatMap((row) => (row.tmdbId === null ? [] : [row.tmdbId]));
  const filmLiked = await idSet(ids.length > 0, () =>
    session.db
      .select({ id: accountLikes.tmdbId })
      .from(accountLikes)
      .where(
        and(
          eq(accountLikes.accountId, accountId),
          inArray(accountLikes.tmdbId, ids),
        ),
      ),
  );
  const rewatched = await idSet(kind === "ratings" && ids.length > 0, () =>
    session.db
      .selectDistinct({ id: accountDiary.tmdbId })
      .from(accountDiary)
      .where(
        and(
          eq(accountDiary.accountId, accountId),
          eq(accountDiary.isRewatch, true),
          inArray(accountDiary.tmdbId, ids),
        ),
      ),
  );
  const tints = await gridTints(kind, page);

  return {
    items: page.flatMap((row, index) =>
      row.tmdbId === null
        ? []
        : [
            {
              content: row.content.trim(),
              filmLiked: filmLiked.has(row.tmdbId),
              id: row.id,
              isRewatch: rewatched.has(row.tmdbId),
              isSpoiler: row.isSpoiler,
              liked: liked.has(row.id),
              likesCount: row.likesCount,
              posterPath: row.posterPath,
              rating: toRating(row.rating),
              tint: tints[index] ?? null,
              title: row.title ?? "A film",
              tmdbId: row.tmdbId,
              updatedAt: row.updatedAt,
              year: row.releaseDate?.slice(0, 4) ?? null,
            },
          ],
    ),
    next,
    total: rows[0]?.total ?? 0,
  };
}

export async function getReviewSummary({
  accountId,
  session,
}: {
  accountId: string;
  session: Session;
}): Promise<ReviewSummary> {
  const written = sql<boolean>`${reviews.content} <> ''`;
  const rows = await session.db
    .select({ rating: reviews.rating, total: count(), written })
    .from(reviews)
    .where(theirs(accountId))
    .groupBy(reviews.rating, written);

  return summarizeRatings(rows);
}

const REPLY_COLUMNS = {
  authorId: accounts.id,
  avatarUrl: accounts.avatarUrl,
  content: reviewReplies.content,
  createdAt: reviewReplies.createdAt,
  displayName: accounts.displayName,
  editedAt: reviewReplies.editedAt,
  id: reviewReplies.id,
  username: sql<string>`${accounts.username}`,
};

type ReplyRow = {
  authorId: string;
  avatarUrl: string | null;
  content: string;
  createdAt: string;
  displayName: string | null;
  editedAt: string | null;
  id: string;
  username: string;
};

function toReply(row: ReplyRow): ReviewReply {
  return {
    author: toMember({ ...row, id: row.authorId }),
    content: row.content,
    createdAt: row.createdAt,
    editedAt: row.editedAt,
    id: row.id,
  };
}

const repliesTo = (reviewId: string) =>
  or(
    eq(reviewReplies.reviewId, reviewId),
    eq(reviewReplies.seriesReviewId, reviewId),
  );

const selectReplies = (session: Session) =>
  session.db
    .select(REPLY_COLUMNS)
    .from(reviewReplies)
    .innerJoin(accounts, eq(accounts.id, reviewReplies.accountId));

function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

function replyFilter(filter: ReplyFilter, viewerId: string | null) {
  if (!viewerId || filter === "all") return undefined;
  if (filter === "following") {
    return sql`exists (select 1 from ${accountFollows} f where f.follower_id = ${viewerId} and f.following_id = ${reviewReplies.accountId} and f.status = 'accepted')`;
  }
  return sql`${reviewReplies.content} ~* ('(^|[^a-z0-9_@-])@' || (select a.username from ${accounts} a where a.id = ${viewerId}) || '([^a-z0-9_-]|$)')`;
}

function replyCursor(after: string, newest: boolean): SQL {
  const past = sql.raw(newest ? "<" : ">");
  return sql`(${reviewReplies.createdAt}, ${reviewReplies.id}) ${past} (select r.created_at, r.id from ${reviewReplies} r where r.id = ${after})`;
}

function replyMatches(search: string): SQL | undefined {
  const pattern = likePattern(search);
  return or(
    ilike(reviewReplies.content, pattern),
    ilike(accounts.username, pattern),
    ilike(accounts.displayName, pattern),
  );
}

export async function getReviewReplies({
  after,
  authorId = null,
  filter = "all",
  limit = REPLIES_PAGE_SIZE,
  reviewId,
  search = null,
  session,
  sort = "oldest",
  viewerId,
}: {
  after: string | null;
  authorId?: string | null;
  filter?: ReplyFilter;
  limit?: number;
  reviewId: string;
  search?: string | null;
  session: Session;
  sort?: ReplySort;
  viewerId: string | null;
}): Promise<ReviewRepliesPage> {
  const visible = and(
    repliesTo(reviewId),
    viewerId && !authorId ? unhidden(reviewReplies.accountId) : undefined,
    authorId ? eq(reviewReplies.accountId, authorId) : undefined,
    replyFilter(filter, viewerId),
    search ? replyMatches(search) : undefined,
  );
  const newest = sort === "newest";
  const direction = newest ? desc : asc;

  const [rows, counted] = await Promise.all([
    selectReplies(session)
      .where(and(visible, after ? replyCursor(after, newest) : undefined))
      .orderBy(direction(reviewReplies.createdAt), direction(reviewReplies.id))
      .limit(limit + 1),
    after
      ? null
      : session.db
          .select({ total: count() })
          .from(reviewReplies)
          .innerJoin(accounts, eq(accounts.id, reviewReplies.accountId))
          .where(visible),
  ]);

  const page = rows.slice(0, limit);
  return {
    items: page.map(toReply),
    next: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
    total: counted ? (counted[0]?.total ?? 0) : null,
  };
}

async function getFocusReply({
  focus,
  reviewId,
  session,
}: {
  focus: ReplyFocus;
  reviewId: string;
  session: Session;
}): Promise<ReviewReply | null> {
  if (!focus.replyId && !focus.from) return null;
  const [row] = await selectReplies(session)
    .where(
      and(
        repliesTo(reviewId),
        focus.replyId
          ? eq(reviewReplies.id, focus.replyId)
          : eq(accounts.username, focus.from ?? ""),
      ),
    )
    .orderBy(desc(reviewReplies.createdAt), desc(reviewReplies.id))
    .limit(1);
  return row ? toReply(row) : null;
}

export async function getReplyThread({
  focus = { from: null, replyId: null },
  reviewId,
  session,
  viewerId,
}: {
  focus?: ReplyFocus;
  reviewId: string;
  session: Session;
  viewerId: string | null;
}): Promise<ReplyThread> {
  const [all, own, linked] = await Promise.all([
    getReviewReplies({ after: null, limit: 0, reviewId, session, viewerId }),
    viewerId
      ? getReviewReplies({
          after: null,
          authorId: viewerId,
          limit: 1,
          reviewId,
          session,
          sort: "newest",
          viewerId,
        })
      : null,
    getFocusReply({ focus, reviewId, session }),
  ]);
  return {
    focus: linked,
    mine: own?.items[0] ?? null,
    total: all.total ?? 0,
  };
}

async function getReviewReply({
  id,
  session,
}: {
  id: string;
  session: Session;
}): Promise<ReviewReply | null> {
  const [row] = await selectReplies(session)
    .where(eq(reviewReplies.id, id))
    .limit(1);
  return row ? toReply(row) : null;
}

const MENTION_LIMIT = 6;

async function searchMentionCandidates({
  query,
  session,
  viewerId,
}: {
  query: string;
  session: Session;
  viewerId: string;
}): Promise<MentionCandidate[]> {
  const pattern = likePattern(query).slice(1);
  const rows = await session.db
    .select({
      avatarUrl: accounts.avatarUrl,
      displayName: accounts.displayName,
      id: accounts.id,
      username: sql<string>`${accounts.username}`,
    })
    .from(accounts)
    .where(
      and(
        eq(accounts.isActive, true),
        isNotNull(accounts.username),
        ne(accounts.id, viewerId),
        unhidden(accounts.id),
        or(
          ilike(accounts.username, pattern),
          ilike(accounts.displayName, pattern),
        ),
      ),
    )
    .orderBy(
      sql`(${accounts.username} ilike ${pattern}) desc`,
      asc(accounts.username),
    )
    .limit(MENTION_LIMIT);
  return rows.map(toMember);
}

export function seriesReviewColumns(viewerId: string | null) {
  const likes = accountSeriesReviewLikes;
  const mine = and(
    eq(likes.authorId, accountSeriesReviews.accountId),
    eq(likes.tmdbId, accountSeriesReviews.tmdbId),
  );
  return {
    authorId: accountSeriesReviews.accountId,
    content: accountSeriesReviews.content,
    firstAirDate: accountSeriesReviews.firstAirDate,
    id: accountSeriesReviews.id,
    isSpoiler: accountSeriesReviews.isSpoiler,
    liked: viewerId
      ? sql<boolean>`exists (select 1 from ${likes} where ${mine} and ${eq(likes.accountId, viewerId)})`
      : sql<boolean>`false`,
    likes: accountSeriesReviews.likesCount,
    posterPath: accountSeriesReviews.posterPath,
    rating: accountSeriesReviews.rating,
    title: accountSeriesReviews.title,
    tmdbId: accountSeriesReviews.tmdbId,
    updatedAt: accountSeriesReviews.updatedAt,
  };
}

export async function getSeriesReviews({
  authorId,
  filter = "all",
  from = 0,
  limit,
  session,
  sort,
  tmdbId,
  username,
  viewerId,
  withRatings = false,
}: {
  authorId?: string | null;
  filter?: MovieReviewFilter;
  from?: number;
  limit: number;
  session: Session;
  sort: MovieReviewSort;
  tmdbId: number;
  username?: string | null;
  viewerId: string | null;
  withRatings?: boolean;
}): Promise<{ reviews: MovieReview[]; total: number }> {
  const table = accountSeriesReviews;
  const columns = seriesReviewColumns(viewerId);
  const stars = filter === "all" ? null : Number(filter);
  const where = and(
    eq(table.tmdbId, tmdbId),
    withRatings ? undefined : ne(table.content, ""),
    authorId ? eq(table.accountId, authorId) : undefined,
    username ? eq(accounts.username, username.toLowerCase()) : undefined,
    viewerId && !authorId && !username ? unhidden(table.accountId) : undefined,
    ...(stars === null
      ? []
      : [gte(table.rating, stars), lt(table.rating, stars + 1)]),
  );
  const order: Record<MovieReviewSort, SQL> = {
    likes_asc: sql`${columns.likes} asc`,
    likes_desc: sql`${columns.likes} desc`,
    newest: sql`${table.updatedAt} desc`,
    oldest: sql`${table.updatedAt} asc`,
    rating_asc: sql`${table.rating} asc nulls last`,
    rating_desc: sql`${table.rating} desc nulls last`,
  };
  const [rows, [counted]] = await Promise.all([
    session.db
      .select({
        ...columns,
        author: REVIEW_COLUMNS.author,
        createdAt: table.createdAt,
        replies: sql<number>`(select count(*)::int from ${reviewReplies} where ${reviewReplies.seriesReviewId} = ${table.id})`,
      })
      .from(table)
      .innerJoin(accounts, eq(accounts.id, table.accountId))
      .where(where)
      .orderBy(order[sort], asc(table.accountId))
      .limit(limit)
      .offset(from),
    session.db
      .select({ total: count() })
      .from(table)
      .innerJoin(accounts, eq(accounts.id, table.accountId))
      .where(where),
  ]);
  const lovedBy = await idSet(rows.length > 0, () =>
    session.db
      .select({ id: accountSeriesLikes.accountId })
      .from(accountSeriesLikes)
      .where(
        and(
          eq(accountSeriesLikes.tmdbId, tmdbId),
          inArray(
            accountSeriesLikes.accountId,
            rows.map((row) => row.authorId),
          ),
        ),
      ),
  );

  return {
    reviews: rows.map((row) =>
      toMovieReview(
        {
          author: row.author,
          content: row.content,
          created_at: row.createdAt,
          id: row.id,
          is_spoiler: row.isSpoiler,
          likes_count: row.likes,
          rating: row.rating,
          replies_count: row.replies,
          updated_at: row.updatedAt,
        },
        row.author,
        row.liked,
        lovedBy,
      ),
    ),
    total: counted?.total ?? 0,
  };
}

export async function getSeriesTitleReviewStats({
  session,
  tmdbId,
}: {
  session: Session;
  tmdbId: number;
}): Promise<ReviewStats> {
  const { content, rating } = accountSeriesReviews;
  const [stats] = await session.db
    .select({
      average: sql<string | null>`round(avg(${rating}), 1)`,
      rated: count(rating),
      total: sql<number>`count(*) filter (where ${ne(content, "")})`.mapWith(
        Number,
      ),
    })
    .from(accountSeriesReviews)
    .where(eq(accountSeriesReviews.tmdbId, tmdbId));
  return {
    average: toRating(stats?.average ?? null),
    rated: stats?.rated ?? 0,
    total: stats?.total ?? 0,
  };
}

function seriesReviewKind(kind: ReviewKind): SQL | undefined {
  const { content } = accountSeriesReviews;
  if (kind === "written") return ne(content, "");
  if (kind === "ratings") return eq(content, "");
  return undefined;
}

export async function getSeriesReviewsPage({
  accountId,
  kind,
  offset = 0,
  session,
  sort,
  viewerId,
}: {
  accountId: string;
  kind: ReviewKind;
  offset?: number;
  session: Session;
  sort: ReviewSort;
  viewerId: string | null;
}): Promise<ReviewsPage> {
  const columns = seriesReviewColumns(viewerId);
  const { rating, tmdbId, updatedAt } = accountSeriesReviews;
  const order: Record<ReviewSort, SQL> = {
    likes_desc: sql`${columns.likes} desc`,
    newest: sql`${updatedAt} desc`,
    oldest: sql`${updatedAt} asc`,
    rating_asc: sql`${rating} asc nulls last`,
    rating_desc: sql`${rating} desc nulls last`,
  };
  const rows = await session.db
    .select({
      ...columns,
      total: sql<number>`count(*) over()`.mapWith(Number),
    })
    .from(accountSeriesReviews)
    .where(
      and(
        eq(accountSeriesReviews.accountId, accountId),
        seriesReviewKind(kind),
      ),
    )
    .orderBy(order[sort], desc(updatedAt), desc(tmdbId))
    .limit(REVIEWS_PAGE_SIZE + 1)
    .offset(offset);
  const { page, next } = reviewPage(rows, offset);
  const ids = page.map((row) => row.tmdbId);
  const liked = await idSet(page.length > 0, () =>
    session.db
      .select({ id: accountSeriesLikes.tmdbId })
      .from(accountSeriesLikes)
      .where(
        and(
          eq(accountSeriesLikes.accountId, accountId),
          inArray(accountSeriesLikes.tmdbId, ids),
        ),
      ),
  );
  const rewatched = await idSet(kind === "ratings" && page.length > 0, () =>
    session.db
      .selectDistinct({ id: accountSeriesDiary.tmdbId })
      .from(accountSeriesDiary)
      .where(
        and(
          eq(accountSeriesDiary.accountId, accountId),
          eq(accountSeriesDiary.isRewatch, true),
          inArray(accountSeriesDiary.tmdbId, ids),
        ),
      ),
  );
  const tints = await gridTints(kind, page);

  return {
    items: page.map((row, index) => ({
      content: row.content.trim(),
      filmLiked: liked.has(row.tmdbId),
      id: row.id,
      isRewatch: rewatched.has(row.tmdbId),
      isSpoiler: row.isSpoiler,
      liked: row.liked,
      likesCount: row.likes,
      posterPath: row.posterPath,
      rating: toRating(row.rating),
      tint: tints[index] ?? null,
      title: row.title,
      tmdbId: row.tmdbId,
      updatedAt: row.updatedAt,
      year: row.firstAirDate?.slice(0, 4) ?? null,
    })),
    next,
    total: rows[0]?.total ?? 0,
  };
}

async function getSeriesReviewSummary({
  accountId,
  session,
}: {
  accountId: string;
  session: Session;
}): Promise<ReviewSummary> {
  const rows = await session.db
    .select({
      content: accountSeriesReviews.content,
      rating: accountSeriesReviews.rating,
    })
    .from(accountSeriesReviews)
    .where(eq(accountSeriesReviews.accountId, accountId));
  return summarizeRatings(
    rows.map((row) => ({
      rating: row.rating,
      total: 1,
      written: row.content.trim() !== "",
    })),
  );
}

const REVIEW_WRITE = { perMinute: 60, scope: "review-change" } as const;

const REPLY_FAILED = "Couldn't post your reply. Please try again";

const REPLIES_UNAVAILABLE = "Couldn't load replies. Please try again";

const LIKE_FAILED = "Couldn't update your like. Please try again";

const REVIEW_GONE = "That review isn't here anymore";

const USERNAME = z.string().min(1);

const MEDIA = z.enum(["movie", "series"]);

async function findReview(
  session: Session,
  id: string,
): Promise<{
  accountId: string;
  media: "list" | "movie" | "series";
  tmdbId: number;
} | null> {
  const [[review], [series]] = await Promise.all([
    session.db
      .select({ accountId: reviews.accountId, tmdbId: reviews.tmdbId })
      .from(reviews)
      .where(eq(reviews.id, id))
      .limit(1),
    session.db
      .select({
        accountId: accountSeriesReviews.accountId,
        tmdbId: accountSeriesReviews.tmdbId,
      })
      .from(accountSeriesReviews)
      .where(eq(accountSeriesReviews.id, id))
      .limit(1),
  ]);
  if (series) return { ...series, media: "series" };
  if (!review) return null;
  return {
    accountId: review.accountId,
    media: review.tmdbId === null ? "list" : "movie",
    tmdbId: review.tmdbId ?? 0,
  };
}

async function readReviewSubject(media: "movie" | "series", tmdbId: number) {
  if (media === "series") {
    const found = await getAnySeriesDetails(tmdbId);
    if (!found.success) return null;
    const { firstAirYear, posterPath, title } = found.data;
    return { posterPath, title, year: firstAirYear ?? null };
  }
  const found = await getMovieDetails(tmdbId);
  if (!found.success) return null;
  const { posterPath, releaseYear, title } = found.data;
  return { posterPath, title, year: releaseYear ?? null };
}

const BOARD_QUERY = z.object({
  filter: z.enum(MOVIE_REVIEW_FILTERS.map((option) => option.value)),
  from: z.int().min(0),
  limit: z.int().min(1).max(REVIEW_BOARD_MORE).default(REVIEWS_PAGE_SIZE),
  sort: z.enum(MOVIE_REVIEW_SORTS.map((option) => option.value)),
});

type ReviewBoardPage = ActionResult<{
  reviews: MovieReview[];
  stats: ReviewStats;
  total: number;
  viewerId: string | null;
}>;

const getMovieReviewsPageAction = readAction(
  {
    fallback: "Couldn't load reviews. Please try again",
    input: [TMDB_ID, BOARD_QUERY.extend({ username: z.string().nullable() })],
    name: "Reviews page read",
  },
  async (
    [tmdbId, { filter, from, limit, sort, username }],
    { session, userId },
  ): Promise<ReviewBoardPage> => {
    const [{ reviews: page, total }, stats] = await Promise.all([
      getMovieReviews({
        session,
        filter,
        from,
        limit,
        sort,
        tmdbId,
        username,
        viewerId: userId,
      }),
      getReviewStats({ session, tmdbId, username }),
    ]);
    return ok({ reviews: page, stats, total, viewerId: userId });
  },
);

const getMemberReviewAction = readAction(
  {
    fallback: "Couldn't load this review. Please try again",
    input: [MEDIA, TMDB_ID, USERNAME],
    name: "Member review read",
  },
  async (
    [media, tmdbId, username],
    { session, userId },
  ): Promise<
    ActionResult<{
      review: MovieReview | null;
      subject: {
        posterPath: string | null;
        title: string;
        year: number | null;
      };
      viewerId: string | null;
    }>
  > => {
    const read = media === "series" ? getSeriesReviews : getMovieReviews;
    const [{ reviews: found }, subject] = await Promise.all([
      read({
        limit: 1,
        session,
        sort: "newest",
        tmdbId,
        username,
        viewerId: userId,
        withRatings: true,
      }),
      readReviewSubject(media, tmdbId),
    ]);
    if (!subject) return fail("Couldn't load this title. Please try again");
    return ok({
      review: found[0] ?? null,
      subject,
      viewerId: userId,
    });
  },
);

const getViewerMovieReviewAction = readAction(
  {
    fallback: "Couldn't load your review. Please try again",
    input: [TMDB_ID],
    name: "Viewer review read",
  },
  async (
    [tmdbId],
    { session, userId },
  ): Promise<ActionResult<{ review: MovieReview | null }>> => {
    if (!userId) return ok({ review: null });
    const { reviews: own } = await getMovieReviews({
      authorId: userId,
      limit: 1,
      session,
      sort: "newest",
      tmdbId,
      viewerId: userId,
    });
    return ok({ review: own[0] ?? null });
  },
);

const getSeriesTitleReviewsAction = readAction(
  {
    fallback: "Couldn't load reviews. Please try again",
    input: [TMDB_ID, BOARD_QUERY],
    name: "Series title reviews read",
  },
  async ([tmdbId, query], { session, userId }): Promise<ReviewBoardPage> => {
    const [{ reviews: page, total }, stats] = await Promise.all([
      getSeriesReviews({ ...query, session, tmdbId, viewerId: userId }),
      getSeriesTitleReviewStats({ session, tmdbId }),
    ]);
    return ok({ reviews: page, stats, total, viewerId: userId });
  },
);

const getViewerSeriesReviewAction = readAction(
  {
    fallback: "Couldn't load your review. Please try again",
    input: [TMDB_ID],
    name: "Viewer series review read",
  },
  async (
    [tmdbId],
    { session, userId },
  ): Promise<ActionResult<{ review: MovieReview | null }>> => {
    if (!userId) return ok({ review: null });
    const { reviews: own } = await getSeriesReviews({
      authorId: userId,
      limit: 1,
      session,
      sort: "newest",
      tmdbId,
      viewerId: userId,
    });
    return ok({ review: own[0] ?? null });
  },
);

const saveListCommentAction = writeAction(
  {
    ...REVIEW_WRITE,
    fallback: "Couldn't post your comment. Please try again",
    input: [
      ID,
      z
        .string()
        .trim()
        .superRefine((content, context) => {
          const problem = getReviewValidationError({
            allowRating: false,
            content,
            rating: null,
            requireText: true,
            textLabel: "comment",
          });
          if (problem) context.addIssue({ code: "custom", message: problem });
        }),
    ],
    name: "List comment",
  },
  async ([listId, content], { session, userId }): Promise<ActionResult> => {
    const [list] = await session.db
      .select({ accountId: lists.accountId })
      .from(lists)
      .where(eq(lists.id, listId))
      .limit(1);
    if (!list) return fail("That list no longer exists");
    if (list.accountId === userId) {
      return fail("You can't comment on your own list");
    }

    await session.db
      .insert(reviews)
      .values({ accountId: userId, content, listId })
      .onConflictDoUpdate({
        set: { content },
        target: [reviews.accountId, reviews.listId],
      });
    return ok();
  },
);

const deleteReviewAction = writeAction(
  {
    ...REVIEW_WRITE,
    fallback: "Couldn't delete this review. Please try again",
    input: [ID],
    name: "Review delete",
  },
  async ([id], { session, userId }): Promise<ActionResult> => {
    for (const table of [reviews, accountSeriesReviews]) {
      await session.db
        .delete(table)
        .where(and(eq(table.id, id), eq(table.accountId, userId)));
    }
    return ok();
  },
);

async function writeSeriesReviewLike(
  session: Session,
  accountId: string,
  review: { accountId: string; tmdbId: number },
  liked: boolean,
): Promise<void> {
  const likes = accountSeriesReviewLikes;
  const like = {
    accountId,
    authorId: review.accountId,
    tmdbId: review.tmdbId,
  };
  if (liked) {
    await session.db.insert(likes).values(like).onConflictDoNothing();
    return;
  }
  await session.db
    .delete(likes)
    .where(
      and(
        eq(likes.authorId, like.authorId),
        eq(likes.tmdbId, like.tmdbId),
        eq(likes.accountId, accountId),
      ),
    );
}

const setReviewLikeAction = writeAction(
  {
    ...REVIEW_WRITE,
    fallback: LIKE_FAILED,
    input: [ID, z.boolean()],
    name: "Review like",
  },
  async ([reviewId, liked], { session, userId }): Promise<ActionResult> => {
    const review = await findReview(session, reviewId);
    if (!review) return fail(REVIEW_GONE);
    if (review.media === "series") {
      await writeSeriesReviewLike(session, userId, review, liked);
    } else if (liked) {
      await session.db
        .insert(reviewLikes)
        .values({ accountId: userId, reviewId })
        .onConflictDoNothing();
    } else {
      await session.db
        .delete(reviewLikes)
        .where(
          and(
            eq(reviewLikes.reviewId, reviewId),
            eq(reviewLikes.accountId, userId),
          ),
        );
    }
    return ok();
  },
);

const REPLY_CONTENT = z
  .string()
  .trim()
  .superRefine((content, context) => {
    const problem = getReplyValidationError(content);
    if (problem) context.addIssue({ code: "custom", message: problem });
  });

const REPLY_GONE = "That reply isn't here anymore";

const getReviewRepliesAction = readAction(
  {
    fallback: REPLIES_UNAVAILABLE,
    input: [
      ID,
      z.object({
        after: ID.nullable(),
        filter: z.enum(REPLY_FILTERS.map((option) => option.value)),
        search: z.string().max(200),
        sort: z.enum(REPLY_SORTS.map((option) => option.value)),
      }),
    ],
    name: "Review replies read",
  },
  async (
    [reviewId, { after, filter, search, sort }],
    { session, userId },
  ): Promise<ActionResult<ReviewRepliesPage>> =>
    ok(
      await getReviewReplies({
        after,
        filter,
        reviewId,
        search: replySearchTerm(search),
        session,
        sort,
        viewerId: userId,
      }),
    ),
);

const getReplyThreadAction = readAction(
  {
    fallback: REPLIES_UNAVAILABLE,
    input: [
      ID,
      z
        .object({
          from: z
            .string()
            .regex(/^[a-z0-9_-]{3,30}$/)
            .nullable(),
          replyId: ID.nullable(),
        })
        .default({ from: null, replyId: null }),
    ],
    name: "Reply thread read",
  },
  async (
    [reviewId, focus],
    { session, userId },
  ): Promise<ActionResult<ReplyThread>> =>
    ok(await getReplyThread({ focus, reviewId, session, viewerId: userId })),
);

const searchMentionsAction = readAction(
  {
    fallback: "Couldn't look up people right now",
    input: [
      z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9_-]{1,30}$/),
    ],
    name: "Mention search",
  },
  async (
    [query],
    { session, userId },
  ): Promise<ActionResult<{ people: MentionCandidate[] }>> =>
    ok({
      people: userId
        ? await searchMentionCandidates({ query, session, viewerId: userId })
        : [],
    }),
);

const postReplyAction = writeAction(
  {
    fallback: REPLY_FAILED,
    input: [ID, REPLY_CONTENT],
    name: "Review reply",
    perMinute: 20,
    scope: "review-reply",
  },
  async (
    [reviewId, content],
    { session, userId },
  ): Promise<ActionResult<{ reply: ReviewReply }>> => {
    const review = await findReview(session, reviewId);
    if (!review || review.media === "list") return fail(REVIEW_GONE);
    if (review.accountId === userId) return fail(OWN_REVIEW_REPLY);

    const [created] = await session.db
      .insert(reviewReplies)
      .values({
        accountId: userId,
        content,
        ...(review.media === "series"
          ? { seriesReviewId: reviewId }
          : { reviewId }),
      })
      .returning({ id: reviewReplies.id });
    const reply = created
      ? await getReviewReply({ id: created.id, session })
      : null;
    if (!reply) return fail(REPLY_FAILED);
    return ok({ reply });
  },
);

const editReplyAction = writeAction(
  {
    ...REVIEW_WRITE,
    fallback: "Couldn't save your reply. Please try again",
    input: [ID, REPLY_CONTENT],
    name: "Review reply edit",
  },
  async (
    [id, content],
    { session, userId },
  ): Promise<ActionResult<{ reply: ReviewReply }>> => {
    const [changed] = await session.db
      .update(reviewReplies)
      .set({ content })
      .where(and(eq(reviewReplies.id, id), eq(reviewReplies.accountId, userId)))
      .returning({ id: reviewReplies.id });
    const reply = changed ? await getReviewReply({ id, session }) : null;
    return reply ? ok({ reply }) : fail(REPLY_GONE);
  },
);

const deleteReplyAction = writeAction(
  {
    ...REVIEW_WRITE,
    fallback: "Couldn't delete this reply. Please try again",
    input: [ID],
    name: "Review reply delete",
  },
  async ([id], { session }): Promise<ActionResult> => {
    const [removed] = await session.db
      .delete(reviewReplies)
      .where(eq(reviewReplies.id, id))
      .returning({ id: reviewReplies.id });
    return removed ? ok() : fail(REPLY_GONE);
  },
);

const REVIEWS_QUERY = z.object({
  kind: oneOf(REVIEW_KINDS, "all"),
  offset: OFFSET,
  sort: oneOf(REVIEW_SORTS, "newest"),
  username: z.string(),
});

const accountReviewsLoader = (load: typeof getReviewsPage) =>
  pageLoader(REVIEWS_QUERY, async ({ username, ...query }) => {
    const { account, session, viewerId } = await loadAccountPage(username);
    return load({ ...query, accountId: account.id, session, viewerId });
  });

const loadReviewsPage = accountReviewsLoader(getReviewsPage);

const loadSeriesReviewsPage = accountReviewsLoader(getSeriesReviewsPage);

export const actions = {
  getMovieReviewsPageAction,
  getMemberReviewAction,
  getViewerMovieReviewAction,
  getSeriesTitleReviewsAction,
  getViewerSeriesReviewAction,
  saveListCommentAction,
  deleteReviewAction,
  setReviewLikeAction,
  getReviewRepliesAction,
  getReplyThreadAction,
  searchMentionsAction,
  postReplyAction,
  editReplyAction,
  deleteReplyAction,
  loadReviewsPage,
  loadSeriesReviewsPage,
};

export const reads = {
  getReviewSummary: forViewer(getReviewSummary),
  getReviewsPage: forViewer(getReviewsPage),
  getSeriesReviewSummary: forViewer(getSeriesReviewSummary),
  getSeriesReviewsPage: forViewer(getSeriesReviewsPage),
};
