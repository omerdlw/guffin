import {
  and,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNotNull,
  type SQL,
  sql,
} from "drizzle-orm";
import type { PostCursor } from "@guffin/shared/features/posts/model";
import type { Candidate, Interest, Taste } from "#features/posts.rank";
import type { Session } from "#lib/db";
import {
  accountFollows,
  accountLikes,
  accounts,
  accountSeries,
  accountSeriesLikes,
  accountSeriesReviews,
  accountSeriesWatchlist,
  accountWatched,
  accountWatchlist,
  posts,
  postTags,
  reviews,
} from "#lib/schema";

export interface Reader {
  session: Session;
  viewerId: string | null;
}

const NEWEST = 150;

const NEWEST_FOLLOWED = 50;

const TALKED_ABOUT = 50;

const TALK = sql<number>`${posts.likesCount} + 3 * ${posts.repliesCount}`;

const selectRows = ({ db }: Session) =>
  db
    .select({
      authorId: posts.accountId,
      createdAt: posts.createdAt,
      id: posts.id,
      isNewMember: sql<boolean>`${accounts.createdAt} > now() - interval '30 days'`,
      isSpoiler: posts.isSpoiler,
      likes: posts.likesCount,
      replies: posts.repliesCount,
      reviewId: posts.reviewId,
      seriesReviewId: posts.seriesReviewId,
    })
    .from(posts)
    .innerJoin(
      accounts,
      and(eq(accounts.id, posts.accountId), isNotNull(accounts.username)),
    );

type Row = Awaited<ReturnType<typeof selectRows>>[number];

const isFollowed = (viewerId: string): SQL =>
  sql`exists (select 1 from ${accountFollows} f where f.follower_id = ${viewerId} and f.following_id = ${posts.accountId} and f.status = 'accepted')`;

const present = (ids: readonly (string | null)[]): string[] =>
  ids.filter((id) => id !== null);

async function readSubjects({ db }: Session, rows: readonly Row[]) {
  const ids = rows.map(({ id }) => id);
  const reviewIds = present(rows.map((row) => row.reviewId));
  const seriesIds = present(rows.map((row) => row.seriesReviewId));
  const [tags, films, series] = await Promise.all([
    db
      .select()
      .from(postTags)
      .where(
        and(
          inArray(postTags.postId, ids),
          inArray(postTags.kind, ["movie", "series"]),
        ),
      )
      .orderBy(postTags.position),
    reviewIds.length
      ? db
          .select({
            id: reviews.id,
            name: reviews.title,
            tmdbId: reviews.tmdbId,
          })
          .from(reviews)
          .where(inArray(reviews.id, reviewIds))
      : [],
    seriesIds.length
      ? db
          .select({
            id: accountSeriesReviews.id,
            name: accountSeriesReviews.title,
            tmdbId: accountSeriesReviews.tmdbId,
          })
          .from(accountSeriesReviews)
          .where(inArray(accountSeriesReviews.id, seriesIds))
      : [],
  ]);
  const reviewed = new Map(
    [
      ...films.map((film) => ({ ...film, media: "movie" })),
      ...series.map((show) => ({ ...show, media: "series" })),
    ].flatMap(({ id, media, name, tmdbId }) =>
      tmdbId === null
        ? []
        : [[id, { key: `${media}:${tmdbId}`, name: name ?? "" }] as const],
    ),
  );
  return new Map(
    rows.map((row) => {
      const review = reviewed.get(row.reviewId ?? row.seriesReviewId ?? "");
      return [
        row.id,
        [
          ...tags
            .filter(({ postId }) => postId === row.id)
            .map(({ kind, name, tmdbId }) => ({
              key: `${kind}:${tmdbId}`,
              name,
            })),
          ...(review ? [review] : []),
        ],
      ] as const;
    }),
  );
}

async function countAnswerers({ db }: Session, rows: readonly Row[]) {
  const answered = rows.filter(({ replies }) => replies > 0);
  if (answered.length === 0) return new Map<string, number>();
  const found = await db
    .select({ authorId: posts.accountId, id: posts.parentId })
    .from(posts)
    .where(
      and(
        inArray(
          posts.parentId,
          answered.map(({ id }) => id),
        ),
        sql`${posts.deletedAt} is null`,
      ),
    )
    .groupBy(posts.parentId, posts.accountId);
  return new Map(
    answered.map((row) => [
      row.id,
      found.filter(
        ({ authorId, id }) => id === row.id && authorId !== row.authorId,
      ).length,
    ]),
  );
}

async function readFollowed(
  { session, viewerId }: Reader,
  rows: readonly Row[],
): Promise<Set<string>> {
  if (!viewerId) return new Set();
  const found = await session.db
    .select({ id: accountFollows.followingId })
    .from(accountFollows)
    .where(
      and(
        eq(accountFollows.followerId, viewerId),
        eq(accountFollows.status, "accepted"),
        inArray(accountFollows.followingId, [
          ...new Set(rows.map(({ authorId }) => authorId)),
        ]),
      ),
    );
  return new Set(present(found.map(({ id }) => id)));
}

async function describe(
  reader: Reader,
  rows: readonly Row[],
): Promise<Candidate[]> {
  if (rows.length === 0) return [];
  const [subjects, answerers, followed] = await Promise.all([
    readSubjects(reader.session, rows),
    countAnswerers(reader.session, rows),
    readFollowed(reader, rows),
  ]);
  return rows.map(
    ({ authorId, createdAt, id, isNewMember, isSpoiler, likes }) => ({
      answerers: answerers.get(id) ?? 0,
      authorId,
      createdAt,
      followed: followed.has(authorId),
      id,
      isNewMember,
      isSpoiler,
      likes,
      subjects: subjects.get(id) ?? [],
    }),
  );
}

export async function readCandidates(
  reader: Reader,
  eligible: SQL | undefined,
): Promise<{
  candidates: Candidate[];
  newest: PostCursor | null;
  tail: PostCursor | null;
}> {
  const { session, viewerId } = reader;
  const newestFirst = [desc(posts.createdAt), desc(posts.id)];
  const [newest, followed, talked] = await Promise.all([
    selectRows(session)
      .where(eligible)
      .orderBy(...newestFirst)
      .limit(NEWEST),
    viewerId
      ? selectRows(session)
          .where(and(eligible, isFollowed(viewerId)))
          .orderBy(...newestFirst)
          .limit(NEWEST_FOLLOWED)
      : [],
    selectRows(session)
      .where(
        and(
          eligible,
          gte(posts.createdAt, sql`now() - interval '7 days'`),
          sql`${TALK} > 0`,
        ),
      )
      .orderBy(desc(TALK), ...newestFirst)
      .limit(TALKED_ABOUT),
  ]);
  const placeOf = (row: Row | undefined): PostCursor | null =>
    row ? { at: row.createdAt, id: row.id } : null;
  const last = newest.length === NEWEST ? newest.at(-1) : undefined;
  const rows = new Map(
    [...newest, ...followed, ...talked].map((row) => [row.id, row]),
  );
  return {
    candidates: await describe(reader, [...rows.values()]),
    newest: placeOf(newest[0]),
    tail: placeOf(last),
  };
}

export async function readChosen(
  reader: Reader,
  ids: readonly string[],
  eligible: SQL | undefined,
): Promise<Candidate[]> {
  if (ids.length === 0) return [];
  const found = await describe(
    reader,
    await selectRows(reader.session).where(
      and(eligible, inArray(posts.id, [...ids])),
    ),
  );
  const byId = new Map(found.map((post) => [post.id, post]));
  return [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
}

const SHELVES = {
  movie: [
    ["liked", accountLikes],
    ["watched", accountWatched],
    ["watchlist", accountWatchlist],
  ],
  series: [
    ["liked", accountSeriesLikes],
    ["watched", accountSeries],
    ["watchlist", accountSeriesWatchlist],
  ],
} as const;

export async function readTitles(
  { session: { db }, viewerId }: Reader,
  candidates: readonly Candidate[],
): Promise<Taste["titles"]> {
  if (!viewerId) return new Map();
  const keys = new Set(
    candidates.flatMap(({ subjects }) => subjects.map(({ key }) => key)),
  );
  const found = await Promise.all(
    (["movie", "series"] as const).flatMap((media) => {
      const ids = [...keys].flatMap((key) => {
        const [kind, id] = key.split(":");
        return kind === media ? Number(id) : [];
      });
      if (ids.length === 0) return [];
      return SHELVES[media].map(async ([interest, table]) => {
        const { accountId, tmdbId } = getTableColumns(table);
        const rows = await db
          .select({ id: tmdbId })
          .from(table)
          .where(and(eq(accountId, viewerId), inArray(tmdbId, ids)));
        return rows.map(({ id }) => [`${media}:${id}`, interest] as const);
      });
    }),
  );
  const titles = new Map<string, Interest>();
  for (const [key, interest] of found.flat())
    if (!titles.has(key)) titles.set(key, interest);
  return titles;
}

async function readContacts(
  { db }: Session,
  viewerId: string,
): Promise<Map<string, number>> {
  const { rows } = await db.execute<{ id: string; times: number }>(sql`
    select id, count(*)::integer as times
    from (
      select p.account_id as id
      from public.post_likes l join public.posts p on p.id = l.post_id
      where l.account_id = ${viewerId}::uuid
        and l.created_at > now() - interval '90 days'
      union all
      select p.account_id
      from public.posts r join public.posts p on p.id = r.parent_id
      where r.account_id = ${viewerId}::uuid and r.deleted_at is null
        and r.created_at > now() - interval '90 days'
    ) contacts
    where id <> ${viewerId}::uuid
    group by id
  `);
  return new Map(rows.map(({ id, times }) => [id, times]));
}

export async function readTaste(
  reader: Reader,
  candidates: readonly Candidate[],
): Promise<Taste> {
  const { session, viewerId } = reader;
  if (!viewerId || candidates.length === 0)
    return { authors: new Map(), titles: new Map() };
  const [authors, titles] = await Promise.all([
    readContacts(session, viewerId),
    readTitles(reader, candidates),
  ]);
  return { authors, titles };
}
