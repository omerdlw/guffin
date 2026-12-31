import { perRequest } from "#lib/request";
import { err, ok, type Result } from "@omerdlw/core/result";
import {
  getTmdbTransport,
  checkLanguage,
  checkSearchInput,
  isTmdbId,
  type TmdbError,
  tmdbErrors,
} from "#lib/tmdb";
import {
  type PersonDetails,
  type PersonSearchPage,
  TMDB_DEFAULT_LANGUAGE,
  TMDB_REVALIDATE,
} from "@guffin/shared/lib/tmdb";
import {
  personDetailsSchema,
  personSearchPageSchema,
} from "@guffin/shared/lib/tmdb.schemas";
import { getShortsWith, onlySeries } from "#lib/tmdb.length";
import { report } from "@omerdlw/core/utils";
import {
  getKnownFor,
  getSeriesKnownFor,
  getBackdropPath,
} from "@guffin/shared/features/person/credits";
import {
  FEATURED_PEOPLE,
  type KnownForMap,
  type PersonEntry,
} from "@guffin/shared/features/detail/model";
import { z } from "zod";
import { route } from "#lib/route";
import { parsePersonId } from "@guffin/shared/features/person/model";

interface PersonSearchOptions {
  language?: string;
  page?: number;
  signal?: AbortSignal;
}

const APPENDED_RESOURCES = [
  "movie_credits",
  "tv_credits",
  "images",
  "external_ids",
].join(",");

async function fetchPersonDetails(
  id: number,
  language: string = TMDB_DEFAULT_LANGUAGE,
): Promise<Result<PersonDetails, TmdbError>> {
  if (!isTmdbId(id)) {
    return err(
      tmdbErrors.invalidRequest("Person id must be a positive integer"),
    );
  }
  const languageError = checkLanguage(language);
  if (languageError) return err(languageError);

  const [found, shorts] = await Promise.all([
    getTmdbTransport().request({
      path: `/person/${id}`,
      query: { language, append_to_response: APPENDED_RESOURCES },
      schema: personDetailsSchema,
      revalidate: TMDB_REVALIDATE.person,
    }),
    getShortsWith(id),
  ]);
  if (!found.success) return found;
  const long = (film: { id: number }) => !shorts.has(film.id);
  const { cast, crew } = found.data.credits;
  return ok({
    ...found.data,
    credits: { cast: cast.filter(long), crew: crew.filter(long) },
  });
}

export const getPersonDetails = perRequest(fetchPersonDetails);

async function getPersonPage(
  id: number,
): Promise<Result<PersonDetails, TmdbError>> {
  const found = await getPersonDetails(id);
  if (!found.success) return found;
  const { cast, crew } = found.data.seriesCredits;
  const [seen, made] = await Promise.all([onlySeries(cast), onlySeries(crew)]);
  return ok({ ...found.data, seriesCredits: { cast: seen, crew: made } });
}

export async function searchPeople(
  query: string,
  {
    language = TMDB_DEFAULT_LANGUAGE,
    page = 1,
    signal,
  }: PersonSearchOptions = {},
): Promise<Result<PersonSearchPage, TmdbError>> {
  const checked = checkSearchInput(query, page, language);
  if ("error" in checked) return err(checked.error);

  return getTmdbTransport().request({
    path: "/search/person",
    query: { query: checked.query, language, page, include_adult: false },
    schema: personSearchPageSchema,
    revalidate: TMDB_REVALIDATE.search,
    signal,
  });
}

const CAST_KNOWN_FOR = 4;

async function getPeopleKnownFor(
  people: { cast: readonly PersonEntry[]; crew: readonly PersonEntry[] },
  skipId: number,
  of: "movie" | "series" = "movie",
): Promise<KnownForMap> {
  const pick = of === "series" ? getSeriesKnownFor : getKnownFor;
  const load = async (kind: "cast" | "crew") => {
    const entries = await Promise.all(
      people[kind].slice(0, FEATURED_PEOPLE).map(async ({ id }) => {
        const result = await getPersonDetails(id);
        const known = result.success
          ? pick(result.data, kind, skipId, CAST_KNOWN_FOR)
          : [];
        return [id, known] as const;
      }),
    );
    return Object.fromEntries(entries);
  };
  try {
    const [cast, crew] = await Promise.all([load("cast"), load("crew")]);
    return { cast, crew };
  } catch (error) {
    report("Cast known-for read", error);
    return { cast: {}, crew: {} };
  }
}

const CACHE_CONTROL =
  "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

async function personBackdrop(raw: string): Promise<string | null> {
  const id = parsePersonId(raw);
  const result = id === null ? null : await getPersonDetails(id);
  return result?.success ? getBackdropPath(result.data) : null;
}

export const reads = {
  getPeopleKnownFor,
  getPersonDetails: getPersonPage,
};

export const routes = {
  "/api/backdrop": {
    GET: route(
      {
        limit: { perMinute: 120, scope: "picture" },
        query: z.object({
          id: z.string().catch(""),
          kind: z.literal("person"),
        }),
      },
      async ({ query }) =>
        Response.json(
          { path: await personBackdrop(query.id) },
          { headers: { "Cache-Control": CACHE_CONTROL } },
        ),
    ),
  },
};
