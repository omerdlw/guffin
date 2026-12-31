import { report } from "@omerdlw/core/utils";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNotNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { getViewerSession } from "#lib/auth";
import {
  type Session,
  onPgError,
  pgErrorCode,
  pick,
  type SnakeRow,
} from "#lib/db";
import {
  accounts,
  filmCatalog,
  listItems,
  listLikes,
  lists,
  reviewLikes,
  reviews,
} from "#lib/schema";
import {
  type PopularList,
  type EntryFilters,
  type EntrySort,
  LIST_COMMENTS_SHOWN,
  LIST_ITEMS_PAGE_SIZE,
  type ListComment,
  type ListDetail,
  type ListEntriesPage,
  type ListKind,
  LISTS_PAGE_SIZE,
  type ListSort,
  type ListsPage,
  HELD_TITLES_MAX,
  LIST_DESCRIPTION_MAX,
  LIST_TITLE_MAX,
  type ListOrderItem,
  type MovieListSummary,
  ENTRY_SORTS,
  LIST_SORTS,
} from "@guffin/shared/features/lists/model";
import type { TitleFacets } from "@guffin/shared/features/library/model";
import { unhidden } from "#features/safety";
import {
  contains,
  genreIds,
  titleConditions,
  toFacets,
  TITLE_FILTERS,
} from "#features/library";
import {
  getMovieDetails,
  getSeriesDetails,
  movieSnapshot,
  seriesSnapshot,
} from "#lib/tmdb";
import { z } from "zod";
import {
  ID,
  TMDB_ID,
  writeAction,
  OFFSET,
  oneOf,
  pageLoader,
  forViewer,
} from "#lib/action";
import { type ActionResult, fail, ok } from "@guffin/shared/lib/result";
import { loadAccountPage } from "#features/account";

const PREVIEW_BATCH = 50;

const POPULAR_LISTS_SHOWN = 3;

const POPULAR_PREVIEW_POSTERS = 5;

type Previews = Map<string, (string | null)[]>;

function chunk<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

export async function readListPreviews(
  session: Session,
  listIds: readonly string[],
  limit: number,
  { dropEmpty = false }: { dropEmpty?: boolean } = {},
): Promise<Previews> {
  const results = await Promise.all(
    chunk(listIds, PREVIEW_BATCH).map((batch) =>
      session.call("get_list_previews", { p_limit: limit, p_list_ids: batch }),
    ),
  );

  const previews: Previews = new Map();
  for (const item of results.flat()) {
    if (dropEmpty && !item.poster_path) continue;
    const posters = previews.get(item.list_id) ?? [];
    posters.push(item.poster_path);
    previews.set(item.list_id, posters);
  }
  return previews;
}

function readListsWithTitle(
  session: Session,
  kind: "movie" | "series",
  tmdbId: number,
) {
  const holdsTitle = session.db
    .select({ one: listItems.listId })
    .from(listItems)
    .where(and(eq(listItems.listId, lists.id), eq(listItems.tmdbId, tmdbId)));

  return session.db
    .select({
      description: lists.description,
      id: lists.id,
      items_count: lists.itemsCount,
      kind: lists.kind,
      likes_count: lists.likesCount,
      owner: {
        avatar_url: accounts.avatarUrl,
        display_name: accounts.displayName,
        username: accounts.username,
      },
      reviews_count: lists.reviewsCount,
      slug: lists.slug,
      title: lists.title,
    })
    .from(lists)
    .innerJoin(accounts, eq(accounts.id, lists.accountId))
    .where(
      and(
        eq(lists.isPrivate, false),
        eq(lists.kind, kind),
        isNotNull(accounts.username),
        exists(holdsTitle),
      ),
    )
    .orderBy(desc(lists.likesCount), desc(lists.itemsCount))
    .limit(POPULAR_LISTS_SHOWN);
}

function toPopularList(
  row: Awaited<ReturnType<typeof readListsWithTitle>>[number],
  previews: (string | null)[],
): PopularList {
  return {
    description: row.description ?? "",
    id: row.id,
    itemsCount: row.items_count,
    kind: row.kind,
    likesCount: row.likes_count,
    owner: {
      avatarUrl: row.owner?.avatar_url ?? null,
      displayName: row.owner?.display_name || row.owner?.username || "",
      username: row.owner?.username ?? "",
    },
    previews,
    reviewsCount: row.reviews_count,
    slug: row.slug,
    title: row.title,
  };
}

async function getPopularLists(
  kind: "movie" | "series",
  tmdbId: number,
): Promise<PopularList[]> {
  try {
    const session = await getViewerSession();
    const rows = await readListsWithTitle(session, kind, tmdbId);
    if (rows.length === 0) return [];

    const previews = await readListPreviews(
      session,
      rows.map((row) => row.id),
      POPULAR_PREVIEW_POSTERS,
    );
    return rows.map((row) => toPopularList(row, previews.get(row.id) ?? []));
  } catch (error) {
    report("Popular lists read", error);
    return [];
  }
}

const ORDER: Record<ListSort, SQL> = {
  items: sql`${lists.itemsCount} desc`,
  likes: sql`${lists.likesCount} desc`,
  newest: sql`${lists.createdAt} desc`,
  title: sql`lower(${lists.title}) asc`,
  updated: sql`${lists.updatedAt} desc`,
};

const PREVIEW_POSTERS = 5;

const COLUMNS = {
  description: lists.description,
  id: lists.id,
  isPrivate: lists.isPrivate,
  isRanked: lists.isRanked,
  itemsCount: lists.itemsCount,
  kind: lists.kind,
  likesCount: lists.likesCount,
  reviewsCount: lists.reviewsCount,
  slug: lists.slug,
  title: lists.title,
  updatedAt: lists.updatedAt,
};

export async function getListsPage({
  accountId,
  kind,
  offset = 0,
  query = "",
  session,
  sort,
}: {
  accountId: string;
  kind: ListKind;
  offset?: number;
  query?: string;
  session: Session;
  sort: ListSort;
}): Promise<ListsPage> {
  const text = query.trim();
  const rows = await session.db
    .select({
      ...COLUMNS,
      total: sql<number>`count(*) over()`.mapWith(Number),
    })
    .from(lists)
    .where(
      and(
        eq(lists.accountId, accountId),
        eq(lists.kind, kind),
        text
          ? or(
              ilike(lists.title, contains(text)),
              ilike(lists.description, contains(text)),
            )
          : undefined,
      ),
    )
    .orderBy(ORDER[sort], desc(lists.updatedAt), asc(lists.id))
    .limit(LISTS_PAGE_SIZE + 1)
    .offset(offset);

  const page = rows.slice(0, LISTS_PAGE_SIZE);
  const previews = await readListPreviews(
    session,
    page.map((row) => row.id),
    PREVIEW_POSTERS,
  );
  return {
    items: page.map(({ total: _, ...row }) => ({
      ...row,
      previews: previews.get(row.id) ?? [],
    })),
    next: rows.length > LISTS_PAGE_SIZE ? offset + LISTS_PAGE_SIZE : null,
    total: rows[0]?.total ?? 0,
  };
}

async function getListDetail({
  accountId,
  session,
  slug,
  viewerId,
}: {
  accountId: string;
  session: Session;
  slug: string;
  viewerId: string | null;
}): Promise<ListDetail | null> {
  const [row] = await session.db
    .select({
      ...COLUMNS,
      posterPath: lists.posterPath,
    })
    .from(lists)
    .where(and(eq(lists.accountId, accountId), eq(lists.slug, slug)))
    .limit(1);
  if (!row) return null;

  const liked = viewerId
    ? (
        await session.db
          .select({ id: listLikes.listId })
          .from(listLikes)
          .where(
            and(
              eq(listLikes.listId, row.id),
              eq(listLikes.accountId, viewerId),
            ),
          )
          .limit(1)
      ).length > 0
    : false;

  const previews = await readListPreviews(
    session,
    [row.id],
    SUMMARY_PREVIEW_POSTERS,
    { dropEmpty: true },
  );

  return { ...row, liked, previews: previews.get(row.id) ?? [] };
}

function rankedItems(session: Session, listId: string) {
  return session.db
    .select({
      addedAt: sql<string>`${listItems.createdAt}`.as("added_at"),
      genreIds: genreIds(listItems.payload).as("genre_ids"),
      place:
        sql<number>`row_number() over (order by ${listItems.position}, ${listItems.createdAt})`
          .mapWith(Number)
          .as("place"),
      posterPath: listItems.posterPath,
      releaseDate: listItems.releaseDate,
      title: listItems.title,
      tmdbId: listItems.tmdbId,
    })
    .from(listItems)
    .leftJoin(
      filmCatalog,
      and(
        eq(filmCatalog.tmdbId, listItems.tmdbId),
        sql`exists (select 1 from ${lists} where ${lists.id} = ${listItems.listId} and ${lists.kind} = 'movie')`,
      ),
    )
    .where(eq(listItems.listId, listId))
    .as("ranked");
}

async function getListEntries({
  filters,
  listId,
  limit = LIST_ITEMS_PAGE_SIZE,
  offset = 0,
  session,
}: {
  filters: EntryFilters;
  limit?: number;
  listId: string;
  offset?: number;
  session: Session;
}): Promise<ListEntriesPage> {
  const ranked = rankedItems(session, listId);
  const order: Record<EntrySort, SQL> = {
    added: sql`${ranked.addedAt} desc`,
    position: sql`${ranked.place} asc`,
    release_asc: sql`${ranked.releaseDate} asc nulls last`,
    release_desc: sql`${ranked.releaseDate} desc nulls last`,
    title: sql`lower(${ranked.title}) asc`,
  };
  const rows = await session.db
    .select({
      place: ranked.place,
      posterPath: ranked.posterPath,
      releaseDate: ranked.releaseDate,
      title: ranked.title,
      tmdbId: ranked.tmdbId,
      total: sql<number>`count(*) over()`.mapWith(Number),
    })
    .from(ranked)
    .where(
      and(
        ...titleConditions(filters, {
          genres: ranked.genreIds,
          release: ranked.releaseDate,
          title: ranked.title,
        }),
      ),
    )
    .orderBy(order[filters.sort], asc(ranked.place))
    .limit(limit + 1)
    .offset(offset);

  return {
    items: rows.slice(0, limit).map((row) => ({
      place: row.place,
      posterPath: row.posterPath,
      title: row.title,
      tmdbId: row.tmdbId,
      year: row.releaseDate?.slice(0, 4) ?? null,
    })),
    next: rows.length > limit ? offset + limit : null,
    total: rows[0]?.total ?? 0,
  };
}

async function getListFacets({
  listId,
  session,
}: {
  listId: string;
  session: Session;
}): Promise<TitleFacets> {
  const ranked = rankedItems(session, listId);
  const rows = await session.db
    .select({ genreIds: ranked.genreIds, releaseDate: ranked.releaseDate })
    .from(ranked);
  return toFacets(rows);
}

function readCommentRows(
  session: Session,
  listId: string,
  viewerId: string | null,
) {
  return session.db
    .select({
      accountId: reviews.accountId,
      avatarUrl: accounts.avatarUrl,
      content: reviews.content,
      createdAt: reviews.createdAt,
      displayName: accounts.displayName,
      id: reviews.id,
      likesCount: reviews.likesCount,
      username: accounts.username,
    })
    .from(reviews)
    .innerJoin(accounts, eq(accounts.id, reviews.accountId))
    .where(
      and(
        eq(reviews.listId, listId),
        viewerId ? unhidden(reviews.accountId) : undefined,
      ),
    )
    .orderBy(desc(reviews.createdAt), asc(reviews.id))
    .limit(LIST_COMMENTS_SHOWN);
}

async function readLikedComments(
  session: Session,
  viewerId: string | null,
  commentIds: string[],
): Promise<Set<string>> {
  if (!viewerId || commentIds.length === 0) return new Set();
  const rows = await session.db
    .select({ id: reviewLikes.reviewId })
    .from(reviewLikes)
    .where(
      and(
        eq(reviewLikes.accountId, viewerId),
        inArray(reviewLikes.reviewId, commentIds),
      ),
    );
  return new Set(rows.map((row) => row.id));
}

async function readOwnComment(
  session: Session,
  listId: string,
  viewerId: string | null,
  loaded: Awaited<ReturnType<typeof readCommentRows>>,
): Promise<string | null> {
  if (!viewerId) return null;
  const mine = loaded.find((row) => row.accountId === viewerId);
  if (mine) return mine.content;
  const [row] = await session.db
    .select({ content: reviews.content })
    .from(reviews)
    .where(and(eq(reviews.listId, listId), eq(reviews.accountId, viewerId)))
    .limit(1);
  return row?.content ?? null;
}

async function getListComments({
  listId,
  session,
  viewerId,
}: {
  listId: string;
  session: Session;
  viewerId: string | null;
}): Promise<{ comments: ListComment[]; own: string | null }> {
  const rows = await readCommentRows(session, listId, viewerId);
  const shown = rows.filter((row) => row.username);
  const liked = await readLikedComments(
    session,
    viewerId,
    shown.map((row) => row.id),
  );
  const own = await readOwnComment(session, listId, viewerId, rows);

  return {
    comments: shown.map((row) => ({
      author: {
        avatarUrl: row.avatarUrl,
        displayName: row.displayName || row.username || "",
        id: row.accountId,
        username: row.username ?? "",
      },
      content: row.content.trim(),
      createdAt: row.createdAt,
      id: row.id,
      liked: liked.has(row.id),
      likesCount: row.likesCount,
    })),
    own,
  };
}

interface ListItemSnapshot {
  backdropPath: string | null;
  payload: Record<string, unknown>;
  posterPath: string | null;
  releaseDate: string | null;
  title: string;
}

const BATCH = 8;

export async function loadTitle(
  kind: ListKind,
  tmdbId: number,
): Promise<ListItemSnapshot | null> {
  if (kind === "series") {
    const result = await getSeriesDetails(tmdbId);
    if (!result.success) return null;
    const { firstAirDate, ...rest } = seriesSnapshot(result.data);
    return { ...rest, releaseDate: firstAirDate };
  }
  const result = await getMovieDetails(tmdbId);
  return result.success ? movieSnapshot(result.data) : null;
}

type LoadedTitle = ListItemSnapshot & { tmdbId: number };

export async function loadTitles(
  kind: ListKind,
  tmdbIds: readonly number[],
): Promise<LoadedTitle[] | null> {
  const loaded: LoadedTitle[] = [];
  for (const ids of chunk(tmdbIds, BATCH)) {
    const titles = await Promise.all(ids.map((id) => loadTitle(kind, id)));
    for (const [index, title] of titles.entries()) {
      if (!title) return null;
      loaded.push({ ...title, tmdbId: ids[index]! });
    }
  }
  return loaded;
}

type TitleListsResult = ActionResult<{
  lists: MovieListSummary[];
  memberships: string[];
}>;

type TitleListChangeResult = ActionResult<{
  inList: boolean;
  list: MovieListSummary;
}>;

type ListRecord = Pick<
  SnakeRow<typeof lists>,
  | "description"
  | "id"
  | "is_private"
  | "items_count"
  | "kind"
  | "poster_path"
  | "title"
>;

const LIST_COLUMNS = pick(lists, [
  "id",
  "title",
  "description",
  "is_private",
  "items_count",
  "kind",
  "poster_path",
]);

const MAX_LISTS = 200;

const SUMMARY_PREVIEW_POSTERS = 4;

const LIST_ITEMS_MAX = 2000;

const toListSummary = (
  row: ListRecord,
  previewPosters?: (string | null)[],
): MovieListSummary => ({
  description: row.description,
  id: row.id,
  isPrivate: row.is_private,
  itemsCount: row.items_count,
  posterPath: row.poster_path,
  previewPosters: previewPosters ?? (row.poster_path ? [row.poster_path] : []),
  title: row.title,
});

const NAME_THE_LIST = "Give the list a name of up to 120 characters";

const LIST_GONE = "That list no longer exists";

const CREATE_FAILED = "Couldn't create your list. Please try again";

const LIST_TITLE = z.string().trim().min(1).max(LIST_TITLE_MAX);

const LIST_KIND = z.enum(["movie", "series"]);

const LIST_DRAFT = z.object({
  description: z.string().trim().max(LIST_DESCRIPTION_MAX).default(""),
  isPrivate: z.boolean().default(false),
  isRanked: z.boolean().default(false),
  kind: LIST_KIND.default("movie"),
  title: LIST_TITLE,
});

const HELD_TITLES = z
  .array(TMDB_ID)
  .min(1)
  .max(HELD_TITLES_MAX)
  .refine((ids) => new Set(ids).size === ids.length);

const LIST_CHANGE = {
  message: (error: unknown) =>
    pgErrorCode(error) === "54000" ? "That list is full" : null,
  perMinute: 60,
  scope: "lists",
} as const;

const ownList = (listId: string, accountId: string) =>
  and(eq(lists.id, listId), eq(lists.accountId, accountId));

const listEntry = (listId: string, tmdbId: number) =>
  and(eq(listItems.listId, listId), eq(listItems.tmdbId, tmdbId));

async function addItem(
  session: Session,
  listId: string,
  tmdbId: number,
  snapshot: ListItemSnapshot,
): Promise<void> {
  await session.db
    .insert(listItems)
    .values({ listId, tmdbId, ...snapshot })
    .onConflictDoNothing({ target: [listItems.listId, listItems.tmdbId] });
}

const loadFailure = (kind: ListKind) =>
  fail(
    `Couldn't load this ${kind === "series" ? "series" : "movie"}. Please try again`,
  );

async function readList(
  session: Session,
  listId: string,
  accountId: string,
): Promise<ListRecord | null> {
  const [row] = await session.db
    .select(LIST_COLUMNS)
    .from(lists)
    .where(ownList(listId, accountId))
    .limit(1);
  return row ?? null;
}

async function readMemberships(
  session: Session,
  rows: readonly ListRecord[],
  tmdbId: number,
): Promise<string[]> {
  if (rows.length === 0) return [];
  const data = await session.db
    .select({ listId: listItems.listId })
    .from(listItems)
    .where(
      and(
        eq(listItems.tmdbId, tmdbId),
        inArray(
          listItems.listId,
          rows.map((row) => row.id),
        ),
      ),
    );
  return data.map((item) => item.listId);
}

const readSummaryPreviews = (session: Session, rows: readonly ListRecord[]) =>
  readListPreviews(
    session,
    rows.filter((row) => row.items_count > 0).map((row) => row.id),
    SUMMARY_PREVIEW_POSTERS,
    { dropEmpty: true },
  );

async function readItemPosters(session: Session, listId: string) {
  const data = await session.db
    .select({ posterPath: listItems.posterPath })
    .from(listItems)
    .where(eq(listItems.listId, listId))
    .orderBy(asc(listItems.position))
    .limit(SUMMARY_PREVIEW_POSTERS);
  return data.map((item) => item.posterPath).filter(Boolean);
}

async function listChanged(
  session: Session,
  list: ListRecord,
  inList: boolean,
): Promise<TitleListChangeResult> {
  const posters = await readItemPosters(session, list.id);
  return ok({ inList, list: toListSummary(list, posters) });
}

const getTitleListsAction = writeAction(
  {
    fallback: "Couldn't load your lists. Please try again",
    input: [LIST_KIND, TMDB_ID],
    name: "TitleLists read",
    perMinute: null,
  },
  async ([kind, tmdbId], { session, userId }): Promise<TitleListsResult> => {
    const rows = await session.db
      .select(LIST_COLUMNS)
      .from(lists)
      .where(and(eq(lists.accountId, userId), eq(lists.kind, kind)))
      .orderBy(desc(lists.updatedAt))
      .limit(MAX_LISTS);

    const [memberships, previews] = await Promise.all([
      readMemberships(session, rows, tmdbId),
      readSummaryPreviews(session, rows),
    ]);

    return ok({
      lists: rows.map((row) => toListSummary(row, previews.get(row.id) ?? [])),
      memberships,
    });
  },
);

const setListMembershipAction = writeAction(
  {
    ...LIST_CHANGE,
    fallback: "Couldn't update your list. Please try again",
    input: [LIST_KIND, TMDB_ID, ID, z.boolean()],
    name: "TitleLists write",
  },
  async (
    [kind, tmdbId, listId, active],
    { session, userId },
  ): Promise<TitleListChangeResult> => {
    const found = await readList(session, listId, userId);
    if (!found) return fail(LIST_GONE);
    if (found.kind !== kind) {
      return fail(
        kind === "series"
          ? "Series can only go in a series list"
          : "Films can only go in a film list",
      );
    }

    if (active) {
      const title = await loadTitle(kind, tmdbId);
      if (!title) return loadFailure(kind);
      await addItem(session, listId, tmdbId, title);
    } else {
      await session.db.delete(listItems).where(listEntry(listId, tmdbId));
    }

    const list = await readList(session, listId, userId);
    if (!list) return fail(LIST_GONE);
    return listChanged(session, list, active);
  },
);

const createTitleListAction = writeAction(
  {
    ...LIST_CHANGE,
    fallback: CREATE_FAILED,
    input: [LIST_KIND, TMDB_ID, LIST_TITLE, z.boolean()],
    invalid: NAME_THE_LIST,
    name: "TitleLists create",
  },
  async (
    [kind, tmdbId, title, isPrivate],
    { session, userId },
  ): Promise<TitleListChangeResult> => {
    const entry = await loadTitle(kind, tmdbId);
    if (!entry) return loadFailure(kind);

    const [created] = await session.db
      .insert(lists)
      .values({ accountId: userId, isPrivate, kind, title })
      .returning(LIST_COLUMNS);
    if (!created) throw new Error("List insert returned no row");

    await addItem(session, created.id, tmdbId, entry);

    const list = await readList(session, created.id, userId);
    return listChanged(session, list ?? created, true);
  },
);

export const createListWithTitlesAction = writeAction(
  {
    ...LIST_CHANGE,
    fallback: CREATE_FAILED,
    input: [LIST_DRAFT, HELD_TITLES],
    invalid: NAME_THE_LIST,
    name: "List create with titles",
  },
  async (
    [list, tmdbIds],
    { session },
  ): Promise<ActionResult<{ slug: string }>> => {
    const titles = await Promise.all(
      tmdbIds.map((id) => loadTitle(list.kind, id)),
    );
    if (titles.some((title) => title === null)) return loadFailure(list.kind);
    const slug = await session.call("create_titled_list", {
      p_items: titles.map((title, index) => ({
        ...title,
        tmdbId: tmdbIds[index],
      })),
      p_list: list,
    });
    return ok({ slug });
  },
);

const setListLikeAction = writeAction(
  {
    fallback: "Couldn't update your like. Please try again",
    input: [ID, z.boolean()],
    name: "List like",
  },
  async ([listId, liked], { session, userId }): Promise<ActionResult> => {
    const [list] = await session.db
      .select({ accountId: lists.accountId })
      .from(lists)
      .where(eq(lists.id, listId))
      .limit(1);
    if (!list) return fail(LIST_GONE);
    if (list.accountId === userId) {
      return fail("You can't like your own list");
    }

    if (liked) {
      await session.db
        .insert(listLikes)
        .values({ accountId: userId, listId })
        .onConflictDoNothing();
    } else {
      await session.db
        .delete(listLikes)
        .where(
          and(eq(listLikes.listId, listId), eq(listLikes.accountId, userId)),
        );
    }
    return ok();
  },
);

const saveListAction = writeAction(
  {
    fallback: "Couldn't save your list. Please try again",
    input: [ID.nullable(), LIST_DRAFT],
    invalid: NAME_THE_LIST,
    name: "List save",
  },
  async (
    [id, list],
    { session, userId },
  ): Promise<ActionResult<{ slug: string }>> => {
    const { kind, ...edits } = list;
    const [saved] = id
      ? await session.db
          .update(lists)
          .set(edits)
          .where(ownList(id, userId))
          .returning({ slug: lists.slug })
      : await session.db
          .insert(lists)
          .values({ ...edits, accountId: userId, kind })
          .returning({ slug: lists.slug });
    if (!saved) return fail(LIST_GONE);
    return ok({ slug: saved.slug });
  },
);

const deleteListAction = writeAction(
  {
    fallback: "Couldn't delete this list. Please try again",
    input: [ID],
    name: "List delete",
  },
  async ([listId], { session, userId }): Promise<ActionResult> => {
    await session.db.delete(lists).where(ownList(listId, userId));
    return ok();
  },
);

const getListOrderAction = writeAction(
  {
    fallback: "Couldn't load this list. Please try again",
    input: [ID],
    name: "List order read",
  },
  async (
    [listId],
    { session, userId },
  ): Promise<ActionResult<{ items: ListOrderItem[] }>> => {
    const [list] = await session.db
      .select({ id: lists.id })
      .from(lists)
      .where(ownList(listId, userId))
      .limit(1);
    if (!list) return fail(LIST_GONE);

    const data = await session.db
      .select({
        posterPath: listItems.posterPath,
        releaseDate: listItems.releaseDate,
        title: listItems.title,
        tmdbId: listItems.tmdbId,
      })
      .from(listItems)
      .where(eq(listItems.listId, listId))
      .orderBy(asc(listItems.position))
      .limit(LIST_ITEMS_MAX);
    return ok({
      items: data.map((row) => ({
        posterPath: row.posterPath,
        title: row.title,
        tmdbId: row.tmdbId,
        year: row.releaseDate?.slice(0, 4) || null,
      })),
    });
  },
);

const reorderListAction = writeAction(
  {
    fallback: "Couldn't save the new order. Please try again",
    input: [ID, z.array(TMDB_ID).min(1).max(LIST_ITEMS_MAX)],
    name: "List reorder",
  },
  ([listId, tmdbIds], { session }): Promise<ActionResult> =>
    onPgError(
      "22023",
      async () => {
        await session.call("reorder_list_items", {
          p_list_id: listId,
          p_tmdb_ids: tmdbIds,
        });
        return ok();
      },
      () =>
        fail("The list changed while you were arranging it. Please try again"),
    ),
);

const loadListsPage = pageLoader(
  z.object({
    kind: LIST_KIND.catch("movie"),
    offset: OFFSET,
    query: TITLE_FILTERS.query,
    sort: oneOf(LIST_SORTS, "updated"),
    username: z.string(),
  }),
  async ({ kind, offset, query, sort, username }) => {
    const { account, session } = await loadAccountPage(username);
    return getListsPage({
      accountId: account.id,
      kind,
      offset,
      query,
      session,
      sort,
    });
  },
);

const loadListEntries = pageLoader(
  z.object({
    filters: z.object({
      ...TITLE_FILTERS,
      sort: oneOf(ENTRY_SORTS, "position"),
    }),
    listId: ID,
    offset: OFFSET,
  }),
  async ({ filters, listId, offset }) =>
    getListEntries({
      filters,
      listId,
      offset,
      session: await getViewerSession(),
    }),
);

export const actions = {
  getTitleListsAction,
  setListMembershipAction,
  createTitleListAction,
  createListWithTitlesAction,
  setListLikeAction,
  saveListAction,
  deleteListAction,
  getListOrderAction,
  reorderListAction,
  loadListsPage,
  loadListEntries,
};

export const reads = {
  getPopularLists,
  getListComments: forViewer(getListComments),
  getListDetail: forViewer(getListDetail),
  getListEntries: forViewer(getListEntries),
  getListFacets: forViewer(getListFacets),
  getListsPage: forViewer(getListsPage),
};
