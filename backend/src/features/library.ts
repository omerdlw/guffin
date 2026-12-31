import {
  and,
  type AnyColumn,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import type { Session } from "#lib/db";
import {
  accountFavorites,
  accountLikes,
  accountSeries,
  accountSeriesFavorites,
  accountSeriesLikes,
  accountSeriesWatchlist,
  accountWatched,
  accountWatchlist,
  filmCatalog,
} from "#lib/schema";
import { GENRE_NAMES } from "@guffin/shared/lib/tmdb";
import {
  LIBRARY_PAGE_SIZE,
  type LibraryFilters,
  type LibraryKind,
  type LibraryPage,
  type LibrarySort,
  QUERY_MAX,
  type SeriesSegment,
  type SeriesShelfKind,
  type TitleFacets,
  type TitleFilters,
  LIBRARY_SORTS,
} from "@guffin/shared/features/library/model";
import { OFFSET, oneOf, pageLoader, forViewer, withSession } from "#lib/action";
import { loadAccountPage } from "#features/account";

const WHOLE = z.int().positive();

export const TITLE_FILTERS = {
  decade: WHOLE.multipleOf(10).nullable().catch(null),
  genre: WHOLE.nullable().catch(null),
  query: z
    .string()
    .catch("")
    .transform((query) => query.slice(0, QUERY_MAX)),
};

export function contains(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

const payloadGenres = (payload: AnyColumn) =>
  sql`array(select jsonb_array_elements_text(${payload} -> 'genre_ids')::int)`;

export function genreIds(payload: AnyColumn): SQL<number[]> {
  return sql<number[]>`case
    when jsonb_typeof(${payload} -> 'genre_ids') = 'array'
      and jsonb_array_length(${payload} -> 'genre_ids') > 0
    then ${payloadGenres(payload)}
    else coalesce(${filmCatalog.genreIds}, '{}'::int[])
  end`;
}

const seriesGenres = (payload: AnyColumn): SQL<number[]> =>
  sql<number[]>`case
    when jsonb_typeof(${payload} -> 'genre_ids') = 'array'
    then ${payloadGenres(payload)}
    else '{}'::int[]
  end`;

export function titleConditions(
  filters: TitleFilters,
  columns: { genres: unknown; release: unknown; title: unknown },
): (SQL | undefined)[] {
  const text = filters.query.trim();
  const { decade, genre } = filters;
  return [
    text ? sql`${columns.title} ilike ${contains(text)}` : undefined,
    genre !== null
      ? sql`${columns.genres} @> array[${genre}]::int[]`
      : undefined,
    decade !== null
      ? sql`extract(year from ${columns.release}) between ${decade} and ${decade + 9}`
      : undefined,
  ];
}

export function toFacets(
  rows: { genreIds: number[] | null; releaseDate: string | null }[],
): TitleFacets {
  const genres = new Map<number, number>();
  const decades = new Set<number>();
  for (const row of rows) {
    for (const id of row.genreIds ?? []) {
      if (GENRE_NAMES[id]) genres.set(id, (genres.get(id) ?? 0) + 1);
    }
    const year = Number(row.releaseDate?.slice(0, 4));
    if (year > 0) decades.add(Math.floor(year / 10) * 10);
  }
  return {
    decades: [...decades].sort((a, b) => b - a),
    genres: [...genres]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => ({ id, label: GENRE_NAMES[id] })),
  };
}

const facetsOf = (rows: Parameters<typeof toFacets>[0]) =>
  rows.length > 0 ? toFacets(rows) : null;

function sortClause(
  sort: LibrarySort,
  columns: { added: unknown; release: unknown; title: unknown },
  addedTail = sql``,
): SQL {
  const { added, release, title } = columns;
  const clauses: Record<LibrarySort, SQL> = {
    added_asc: sql`${added} asc${addedTail}`,
    added_desc: sql`${added} desc${addedTail}`,
    release_asc: sql`${release} asc nulls last`,
    release_desc: sql`${release} desc nulls last`,
    title: sql`lower(${title}) asc`,
  };
  return clauses[sort];
}

const TABLES = {
  likes: accountLikes,
  watched: accountWatched,
  watchlist: accountWatchlist,
} as const;

function shelf(session: Session, kind: LibraryKind, accountId: string) {
  const table = TABLES[kind];
  return session.db
    .select({
      addedAt: sql<string>`${
        kind === "watched" ? accountWatched.lastWatchedAt : table.createdAt
      }`.as("added_at"),
      genreIds: genreIds(table.payload).as("genre_ids"),
      posterPath: table.posterPath,
      releaseDate: table.releaseDate,
      title: table.title,
      tmdbId: table.tmdbId,
    })
    .from(table)
    .leftJoin(filmCatalog, eq(filmCatalog.tmdbId, table.tmdbId))
    .where(eq(table.accountId, accountId))
    .as("shelf");
}

async function getLibraryPage({
  accountId,
  filters,
  kind,
  offset = 0,
  session,
}: {
  accountId: string;
  filters: LibraryFilters;
  kind: LibraryKind;
  offset?: number;
  session: Session;
}): Promise<LibraryPage> {
  const rows = shelf(session, kind, accountId);
  const [page, pinned] = await Promise.all([
    session.db
      .select({
        posterPath: rows.posterPath,
        releaseDate: rows.releaseDate,
        title: rows.title,
        tmdbId: rows.tmdbId,
        total: sql<number>`count(*) over()`.mapWith(Number),
      })
      .from(rows)
      .where(
        and(
          ...titleConditions(filters, {
            genres: rows.genreIds,
            release: rows.releaseDate,
            title: rows.title,
          }),
        ),
      )
      .orderBy(
        sortClause(filters.sort, {
          added: rows.addedAt,
          release: rows.releaseDate,
          title: rows.title,
        }),
        desc(rows.tmdbId),
      )
      .limit(LIBRARY_PAGE_SIZE + 1)
      .offset(offset),
    kind === "likes"
      ? session.db
          .select({ tmdbId: accountFavorites.tmdbId })
          .from(accountFavorites)
          .where(eq(accountFavorites.accountId, accountId))
      : Promise.resolve([]),
  ]);
  const favorites = new Set(pinned.map((row) => row.tmdbId));

  return {
    items: page.slice(0, LIBRARY_PAGE_SIZE).map((row) => ({
      pinned: favorites.has(row.tmdbId),
      posterPath: row.posterPath,
      title: row.title,
      tmdbId: row.tmdbId,
      year: row.releaseDate?.slice(0, 4) ?? null,
    })),
    next: page.length > LIBRARY_PAGE_SIZE ? offset + LIBRARY_PAGE_SIZE : null,
    total: page[0]?.total ?? 0,
  };
}

async function getLibraryFacets({
  accountId,
  kind,
  session,
}: {
  accountId: string;
  kind: LibraryKind;
  session: Session;
}): Promise<TitleFacets | null> {
  const rows = shelf(session, kind, accountId);
  const all = await session.db
    .select({ genreIds: rows.genreIds, releaseDate: rows.releaseDate })
    .from(rows);
  return facetsOf(all);
}

const SERIES_LIMIT = 120;

interface SeriesOptions {
  filters?: LibraryFilters;
  limit?: number;
}

function seriesNarrowing(
  filters: LibraryFilters | undefined,
  table: {
    firstAirDate: AnyColumn;
    payload: AnyColumn;
    title: AnyColumn;
  },
): SQL | undefined {
  if (!filters) return undefined;
  return and(
    ...titleConditions(filters, {
      genres: seriesGenres(table.payload),
      release: table.firstAirDate,
      title: table.title,
    }),
  );
}

const seriesOrder = (
  sort: LibrarySort = "added_desc",
  columns: { added: AnyColumn; release: AnyColumn; title: AnyColumn },
) => sortClause(sort, columns, sql` nulls last`);

export function seriesProgressWhere(segment: SeriesSegment, accountId: string) {
  return and(
    eq(accountSeries.accountId, accountId),
    or(
      isNotNull(accountSeries.cursorSeason),
      gt(accountSeries.rewatchCount, 0),
    ),
    segment === "completed"
      ? isNotNull(accountSeries.completedAt)
      : isNull(accountSeries.completedAt),
  );
}

function getSeriesProgress(
  session: Session,
  accountId: string,
  segment: SeriesSegment,
  { filters, limit = SERIES_LIMIT }: SeriesOptions = {},
) {
  return session.db
    .select({
      airedTotal: accountSeries.airedTotal,
      posterPath: accountSeries.posterPath,
      title: accountSeries.title,
      tmdbId: accountSeries.tmdbId,
      watchedCount: accountSeries.watchedCount,
    })
    .from(accountSeries)
    .where(
      and(
        seriesProgressWhere(segment, accountId),
        seriesNarrowing(filters, accountSeries),
      ),
    )
    .orderBy(
      seriesOrder(filters?.sort, {
        added: accountSeries.lastWatchedAt,
        release: accountSeries.firstAirDate,
        title: accountSeries.title,
      }),
    )
    .limit(limit);
}

async function getSeriesProgressFacets(
  session: Session,
  accountId: string,
  segment: SeriesSegment,
): Promise<TitleFacets | null> {
  const all = await session.db
    .select({
      genreIds: seriesGenres(accountSeries.payload),
      releaseDate: accountSeries.firstAirDate,
    })
    .from(accountSeries)
    .where(seriesProgressWhere(segment, accountId));
  return facetsOf(all);
}

const SERIES_SHELVES = {
  likes: accountSeriesLikes,
  watchlist: accountSeriesWatchlist,
} as const;

function getSeriesShelf(
  session: Session,
  accountId: string,
  kind: SeriesShelfKind,
  filters?: LibraryFilters,
) {
  const table = SERIES_SHELVES[kind];
  return session.db
    .select({
      posterPath: table.posterPath,
      title: table.title,
      tmdbId: table.tmdbId,
    })
    .from(table)
    .where(and(eq(table.accountId, accountId), seriesNarrowing(filters, table)))
    .orderBy(
      seriesOrder(filters?.sort, {
        added: table.createdAt,
        release: table.firstAirDate,
        title: table.title,
      }),
    )
    .limit(SERIES_LIMIT);
}

async function getSeriesShelfFacets(
  session: Session,
  accountId: string,
  kind: SeriesShelfKind,
): Promise<TitleFacets | null> {
  const table = SERIES_SHELVES[kind];
  const all = await session.db
    .select({
      genreIds: seriesGenres(table.payload),
      releaseDate: table.firstAirDate,
    })
    .from(table)
    .where(eq(table.accountId, accountId));
  return facetsOf(all);
}

async function getSeriesFavoriteIds(
  session: Session,
  accountId: string,
): Promise<Set<number>> {
  const rows = await session.db
    .select({ tmdbId: accountSeriesFavorites.tmdbId })
    .from(accountSeriesFavorites)
    .where(eq(accountSeriesFavorites.accountId, accountId));
  return new Set(rows.map((row) => row.tmdbId));
}

const loadLibraryPage = pageLoader(
  z.object({
    filters: z.object({
      ...TITLE_FILTERS,
      sort: oneOf(LIBRARY_SORTS, "added_desc"),
    }),
    kind: z.enum(["likes", "watched", "watchlist"]),
    offset: OFFSET,
    username: z.string(),
  }),
  async ({ filters, kind, offset, username }) => {
    const { account, session } = await loadAccountPage(username);
    return getLibraryPage({
      accountId: account.id,
      filters,
      kind,
      offset,
      session,
    });
  },
);

export const actions = {
  loadLibraryPage,
};

export const reads = {
  getLibraryFacets: forViewer(getLibraryFacets),
  getLibraryPage: forViewer(getLibraryPage),
  getSeriesFavoriteIds: withSession(async (session, id: string) => [
    ...(await getSeriesFavoriteIds(session, id)),
  ]),
  getSeriesProgress: withSession(getSeriesProgress),
  getSeriesProgressFacets: withSession(getSeriesProgressFacets),
  getSeriesShelf: withSession(getSeriesShelf),
  getSeriesShelfFacets: withSession(getSeriesShelfFacets),
};
