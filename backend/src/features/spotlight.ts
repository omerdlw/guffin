import {
  getMovieDetails,
  getSeriesDetails,
  getTmdbTransport,
  movieSnapshot,
  getAiredEpisodes,
} from "#lib/tmdb";
import { collectionSearchSchema } from "@guffin/shared/lib/tmdb.schemas";
import { TMDB_REVALIDATE, TMDB_SEARCH_LIMITS } from "@guffin/shared/lib/tmdb";
import { getCollection } from "#features/movie";
import {
  type SpotlightCollection,
  type SpotlightKind,
  type SpotlightPerson,
  impliedParts,
  SPOTLIGHT_TITLES_MAX,
  type SpotlightChange,
  type SpotlightLog,
  type SpotlightPart,
  type SpotlightSaved,
  type SpotlightTarget,
} from "@guffin/shared/features/spotlight/model";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  loadSeries,
  readSeriesLog,
  SERIES_DIARY_ERRORS,
  DIARY_INSERT_ERRORS,
  NOT_OUT_YET,
  readMovieLog,
} from "#features/log";
import {
  cursorFor,
  reconcile,
} from "@guffin/shared/features/log/series/progress";
import { ID, readAction, TMDB_ID, writeAction } from "#lib/action";
import type { Session } from "#lib/db";
import { lists } from "#lib/schema";
import { isReleased } from "@guffin/shared/lib/format";
import {
  type ActionResult,
  BAD_REQUEST,
  fail,
  ok,
} from "@guffin/shared/lib/result";
import { LIST_TITLE_MAX } from "@guffin/shared/features/lists/model";
import { loadTitle, loadTitles } from "#features/lists";
import { getReviewValidationError } from "@guffin/shared/features/reviews/model";
import { latestToday, LOG_WRITE } from "@guffin/shared/features/log/model";
import { route } from "#lib/route";

const COLLECTIONS = 3;

const LEADING = 12;

const QUERY_MIN = 2;

export async function searchCollections(query: string, signal?: AbortSignal) {
  const wanted = query.trim().replace(/\s+/g, " ");
  if (wanted.length < QUERY_MIN)
    return { complete: true, data: [], success: true as const };

  const found = await getTmdbTransport().request({
    path: "/search/collection",
    query: { include_adult: false, query: wanted },
    revalidate: TMDB_REVALIDATE.search,
    schema: collectionSearchSchema,
    signal,
  });
  if (!found.success) return found;

  const details = await Promise.all(
    found.data.results.slice(0, COLLECTIONS).map(({ id }) => getCollection(id)),
  );
  const data = details.flatMap((result): SpotlightCollection[] => {
    if (!result.success || result.data.parts.length < 2) return [];
    const { id, name, parts, posterPath } = result.data;
    const films = parts.map((film) => ({ id: film.id, title: film.title }));
    return [{ films, id, name, posterPath: posterPath ?? null }];
  });
  const complete = details.every((result) => result.success);
  return { complete, data, success: true as const };
}

export async function getLeadingCast(
  kind: SpotlightKind,
  id: number,
): Promise<SpotlightPerson[] | null> {
  const details = await (kind === "movie"
    ? getMovieDetails(id)
    : getSeriesDetails(id));
  if (!details.success) return null;
  const people = new Map<number, SpotlightPerson>();
  for (const person of details.data.credits.cast) {
    if (people.size === LEADING) break;
    if (people.has(person.id)) continue;
    people.set(person.id, {
      id: person.id,
      name: person.name,
      profilePath: person.profilePath,
      role: person.character || null,
    });
  }
  return [...people.values()];
}

const KIND = z.enum(["movie", "series"]);

const YES = z.literal(true).optional();

const CHANGE = z
  .strictObject({
    day: z.iso.date().nullable().optional(),
    liked: YES,
    rating: z.number().optional(),
    season: z.int().min(1).max(999).optional(),
    watchlist: YES,
  })
  .refine((change) => Object.values(change).some((part) => part !== undefined));

const TITLES = z
  .array(TMDB_ID)
  .min(1)
  .max(SPOTLIGHT_TITLES_MAX * 10)
  .transform((ids) => [...new Set(ids)])
  .refine(
    (ids) => ids.length <= SPOTLIGHT_TITLES_MAX,
    `A list made here holds up to ${SPOTLIGHT_TITLES_MAX} titles`,
  );

const DRAFT = z.object({
  isPrivate: z.boolean(),
  kind: KIND,
  title: z.string().trim().min(1).max(LIST_TITLE_MAX),
});

type Saved = { changed: string[] };

const MOVIE_UNAVAILABLE = "Couldn't load this movie. Please try again";

const SERIES_UNAVAILABLE = "Couldn't load this series. Please try again";

const CAST_UNAVAILABLE = "Couldn't load the cast. Please try again";

const LIST_WRITE = { perMinute: 60, scope: "lists" } as const;

type SaveResult = Saved | { error: string };

function filmProblem(
  releaseDate: string | null,
  { day, watchlist }: SpotlightChange,
): string | null {
  if (!watchlist && !isReleased(releaseDate, latestToday())) return NOT_OUT_YET;
  if (!day) return null;
  if (day > latestToday()) return DIARY_INSERT_ERRORS.DIARY_DATE_IN_FUTURE!;
  if (releaseDate && day < releaseDate)
    return "This movie wasn't out yet on that day";
  return null;
}

async function saveFilm(
  session: Session,
  id: string,
  tmdbId: number,
  change: SpotlightChange,
): Promise<SaveResult> {
  if (change.season !== undefined) return { error: BAD_REQUEST };
  const details = await getMovieDetails(tmdbId);
  if (!details.success) return { error: MOVIE_UNAVAILABLE };
  const film = movieSnapshot(details.data);
  const problem = filmProblem(film.releaseDate, change);
  if (problem) return { error: problem };

  const { day, liked, rating, watchlist } = change;
  return session.call("save_film_parts", {
    p_change: {
      ...(day === undefined ? {} : { watched: true }),
      ...(day ? { watchedOn: day } : {}),
      ...(rating === undefined ? {} : { rating }),
      ...(liked ? { liked } : {}),
      ...(watchlist ? { watchlist } : {}),
    },
    p_film: { ...film, tmdbId },
    p_id: id,
  });
}

function seasonProgress(
  aired: Parameters<typeof cursorFor>[0],
  season: number,
  day: string | null | undefined,
):
  | { error: string }
  | (NonNullable<ReturnType<typeof cursorFor>> & {
      airedTotal: number;
      completed: boolean;
      watchedCount: number;
    }) {
  const last = aired.findLast((episode) => episode.season === season);
  if (!last) return { error: "That season hasn't aired yet" };
  if (day && day > latestToday())
    return { error: SERIES_DIARY_ERRORS.DIARY_DATE_IN_FUTURE! };
  if (day && day < last.airDate)
    return { error: "This season wasn't over yet on that day" };
  const cursor = cursorFor(aired, { kind: "season", season })!;
  const { airedTotal, completedAt, watchedCount } = reconcile(
    cursor,
    null,
    aired,
    new Date().toISOString(),
  );
  return {
    ...cursor,
    airedTotal,
    completed: completedAt !== null,
    watchedCount,
  };
}

async function saveSeries(
  session: Session,
  id: string,
  tmdbId: number,
  change: SpotlightChange,
): Promise<SaveResult> {
  const { day, liked, rating, season, watchlist } = change;
  if ((day === undefined) !== (season === undefined))
    return { error: BAD_REQUEST };
  const media = await loadSeries(tmdbId);
  if (!media) return { error: SERIES_UNAVAILABLE };

  const progress =
    season === undefined ? null : seasonProgress(media.aired, season, day);
  if (progress && "error" in progress) return progress;

  return session.call("save_series_parts", {
    p_change: {
      ...(progress ? { progress } : {}),
      ...(day ? { watchedOn: day } : {}),
      ...(rating === undefined
        ? {}
        : season === undefined
          ? { rating }
          : { seasonRating: { rating, season } }),
      ...(liked ? { liked } : {}),
      ...(watchlist ? { watchlist } : {}),
    },
    p_id: id,
    p_series: { ...media.snapshot, tmdbId },
  });
}

async function readLog(
  session: Session,
  userId: string,
  { kind, tmdbId }: SpotlightTarget,
): Promise<SpotlightLog> {
  return kind === "movie"
    ? readMovieLog(session, userId, tmdbId)
    : readSeriesLog(session, userId, tmdbId, await getAiredEpisodes(tmdbId));
}

export const saveTitleAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't save that. Please try again",
    input: [ID, KIND, TMDB_ID, CHANGE],
    name: "Quick save",
  },
  async (
    [id, kind, tmdbId, change],
    { session, userId },
  ): Promise<ActionResult<SpotlightSaved>> => {
    const problem =
      change.rating === undefined
        ? null
        : getReviewValidationError({ content: "", rating: change.rating });
    if (problem) return fail(problem);
    const saved = await (kind === "movie" ? saveFilm : saveSeries)(
      session,
      id,
      tmdbId,
      change,
    );
    if ("error" in saved) return fail(saved.error);
    const changed = saved.changed as SpotlightPart[];
    return ok({
      canUndo: changed.length > 0,
      changed,
      implied: impliedParts(change, changed),
      log: await readLog(session, userId, { kind, tmdbId }),
    });
  },
);

export const addToListAction = writeAction(
  {
    fallback: "Couldn't update your list. Please try again",
    input: [ID, KIND, TMDB_ID, ID],
    ...LIST_WRITE,
    name: "Quick list title",
  },
  async (
    [id, kind, tmdbId, listId],
    { session, userId },
  ): Promise<ActionResult<{ added: boolean; slug: string; title: string }>> => {
    const [list] = await session.db
      .select({ kind: lists.kind })
      .from(lists)
      .where(and(eq(lists.id, listId), eq(lists.accountId, userId)))
      .limit(1);
    if (!list) return fail("That list no longer exists");
    if (list.kind !== kind) {
      return fail(
        kind === "series"
          ? "Series can only go in a series list"
          : "Films can only go in a film list",
      );
    }
    const title = await loadTitle(kind, tmdbId);
    if (!title) return fail("Couldn't load this title. Please try again");
    return ok(
      await session.call("add_list_title", {
        p_id: id,
        p_item: { ...title, tmdbId },
        p_list_id: listId,
      }),
    );
  },
);

export const createSpotlightListAction = writeAction(
  {
    fallback: "Couldn't create your list. Please try again",
    input: [ID, DRAFT, TITLES],
    invalid: "Give the list a name of up to 120 characters",
    ...LIST_WRITE,
    name: "Quick list",
  },
  async (
    [id, draft, tmdbIds],
    { session },
  ): Promise<ActionResult<{ count: number; slug: string }>> => {
    const titles = await loadTitles(draft.kind, tmdbIds);
    if (!titles) return fail("Couldn't load every title. Please try again");
    const { slug } = await session.call("create_quick_list", {
      p_id: id,
      p_items: titles,
      p_list: draft,
    });
    return ok({ count: titles.length, slug });
  },
);

export const undoSpotlightAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't undo that. Please try again",
    input: [ID, z.object({ kind: KIND, tmdbId: TMDB_ID }).nullable()],
    name: "Quick undo",
  },
  async (
    [id, target],
    { session, userId },
  ): Promise<
    ActionResult<{
      log: SpotlightLog | null;
      outcome: "changed" | "gone" | "undone";
    }>
  > => {
    const outcome = await session.call("undo_quick_save", { p_id: id });
    const log = target ? await readLog(session, userId, target) : null;
    return ok({ log, outcome });
  },
);

const getSpotlightCastAction = readAction(
  {
    fallback: CAST_UNAVAILABLE,
    input: [KIND, TMDB_ID],
    name: "Quick cast",
  },
  async ([kind, tmdbId]): Promise<
    ActionResult<{ cast: SpotlightPerson[] }>
  > => {
    const cast = await getLeadingCast(kind, tmdbId);
    return cast ? ok({ cast }) : fail(CAST_UNAVAILABLE);
  },
);

const PUBLIC =
  "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400";

const PRIVATE = "private, max-age=30";

export const actions = {
  saveTitleAction,
  addToListAction,
  createSpotlightListAction,
  undoSpotlightAction,
  getSpotlightCastAction,
};

export const routes = {
  "/api/spotlight/collections": {
    GET: route(
      {
        limit: { perMinute: 60, scope: "search" },
        query: z.object({
          q: z.string().max(TMDB_SEARCH_LIMITS.maxQueryLength).catch(""),
        }),
      },
      async ({ query, request }) => {
        const found = await searchCollections(query.q, request.signal);
        if (!found.success)
          return Response.json(
            { error: "Couldn't search collections" },
            { status: 503 },
          );
        return Response.json(
          { collections: found.data },
          { headers: { "Cache-Control": found.complete ? PUBLIC : PRIVATE } },
        );
      },
    ),
  },
};
