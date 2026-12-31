import { err, ok, type Result } from "@omerdlw/core/result";
import { report, USER_MESSAGES } from "@omerdlw/core/utils";
import { z } from "zod";
import { route } from "#lib/route";
import { getViewerSession } from "#lib/auth";
import { admin } from "#lib/db";
import {
  discoverMovies,
  discoverSeries,
  getSeasonCounts,
  searchAnyMovies,
  searchMovies,
  searchSeries,
  type TmdbError,
} from "#lib/tmdb";
import { getPersonDetails, searchPeople } from "#features/person";
import { namesKeptFrom } from "#features/safety";
import { lookUps, respell } from "#features/search.spelling";
import {
  foldText,
  isSearchable,
  type ListSearchResponse,
  MATCH_SCORE,
  type MovieSearchResponse,
  normalizeQuery,
  type PersonSearchResponse,
  type ReviewSearchResponse,
  SEARCH_FALLBACK_MESSAGE,
  type SearchFailure,
  type SearchFailureCode,
  type SearchResponse,
  type SeriesSearchResponse,
  type SearchType,
  type UserSearchResponse,
} from "@guffin/shared/features/search/model";
import { uniqueById } from "@guffin/shared/lib/array";

interface FilmCandidate {
  backdropPath?: string | null;
  id: number;
  originalTitle: string | null;
  popularity: number;
  posterPath: string | null;
  releaseYear: number | null;
  title: string;
  voteCount: number;
}

interface SearchOptions {
  page?: number;
  signal?: AbortSignal;
}

type SearchRunner = (
  query: string,
  options: Required<SearchOptions>,
) => Promise<Result<SearchResponse<unknown>, SearchFailure>>;

const COMMUNITY_SEARCH_TYPES: readonly SearchType[] = [
  "users",
  "lists",
  "reviews",
];

const SEARCH_COMMUNITY_LIMIT = 12;

const ARTICLE_PATTERN = /^(?:the|a|an) (?=\S)/;

const ACRONYM_PATTERN = /^[\p{L}\p{N}]{2,8}$/u;

const SUBTITLE_PATTERN = /\s*(?::|\s[-–—]\s)/;

const SEQUEL_PATTERN = / (?:(?:vol(?:ume)?|part|chapter) )?(?:\d+|[ivx]+)$/;

const FRANCHISE_PATTERN = / and .*$/;

const RENOWN_VOTES = 20_000;

const RENOWN_WEIGHT = Object.freeze({
  follows: 1_000,
  likes: 300,
  movie: 100,
  person: 30,
  series: 100,
});

const CATALOG_PAGES = {
  "popularity.desc": 5,
  "vote_count.desc": 25,
} as const;

const CATALOG_SERIES_PAGES = 10;

const CATALOG_MATCH_LIMIT = 8;

const CATALOG_MIN_FILMS = 100;

const CATALOG_LIFETIME_MS = 6 * 60 * 60 * 1000;

const INVALID_QUERY_FAILURE: SearchFailure = {
  code: "invalid_query",
  message: "Enter a valid search term",
};

const UNAVAILABLE_FAILURE: SearchFailure = {
  code: "unavailable",
  message: SEARCH_FALLBACK_MESSAGE,
};

const COMMUNITY_CANDIDATES = SEARCH_COMMUNITY_LIMIT * 2;

const FAILURE_MESSAGES: Record<SearchFailureCode, string> = {
  aborted: "The search was cancelled",
  invalid_query: "Enter a valid search term",
  rate_limited: USER_MESSAGES.rateLimited,
  unavailable: SEARCH_FALLBACK_MESSAGE,
};

const FAME_WEIGHT = 0.5;

const ORDER_WEIGHT = 0.15;

const YEAR_BONUS = 0.4;

const NO_PICTURE_PENALTY = 0.2;

const CREDIT_MATCH = 0.75;

const CREDIT_FILMS = 8;

const STANDOUT_RENOWN = 0.45;

const STANDOUT_LEAD = 1.5;

const FAILURE_STATUS: Record<SearchFailureCode, number> = {
  aborted: 499,
  invalid_query: 400,
  rate_limited: 429,
  unavailable: 503,
};

const PUBLIC_CACHE_CONTROL =
  "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400";

const PRIVATE_CACHE_CONTROL = "private, max-age=30";

const FAILURE_CODE_BY_TMDB_KIND: Readonly<Record<string, SearchFailureCode>> = {
  invalid_request: "invalid_query",
  rate_limited: "rate_limited",
};

function excerpt(text: string, query: string, max = 140): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;

  const at = flat.toLowerCase().indexOf(query.toLowerCase());
  const start =
    at < 0
      ? 0
      : Math.max(0, Math.min(at - Math.floor(max / 4), flat.length - max));
  const end = start + max;
  return `${start > 0 ? "…" : ""}${flat.slice(start, end).trim()}${end < flat.length ? "…" : ""}`;
}

function fold(value: string): string {
  return foldText(value.replace(/&/g, " and ")).trim();
}

function words(folded: string): string[] {
  return folded ? folded.split(" ") : [];
}

function initials(title: string): string {
  return words(title)
    .map((word) => word[0])
    .join("");
}

function isAcronym(text: string, needle: string): boolean {
  if (!ACRONYM_PATTERN.test(needle)) return false;
  const main = fold(text.split(SUBTITLE_PATTERN)[0]);
  const names = [
    fold(text),
    main,
    main.replace(SEQUEL_PATTERN, ""),
    main.replace(FRANCHISE_PATTERN, ""),
  ];
  return names.some(
    (name) =>
      initials(name) === needle ||
      initials(name.replace(ARTICLE_PATTERN, "")) === needle,
  );
}

function textMatch(text: string | null | undefined, query: string): number {
  const haystack = fold(text ?? "");
  const needle = fold(query);
  if (!haystack || !needle) return 0;

  const bareHaystack = haystack.replace(ARTICLE_PATTERN, "");
  const bareNeedle = needle.replace(ARTICLE_PATTERN, "");
  if (haystack === needle || bareHaystack === bareNeedle)
    return MATCH_SCORE.exact;
  if (isAcronym(text ?? "", needle)) return MATCH_SCORE.acronym;
  if (
    haystack.startsWith(`${needle} `) ||
    bareHaystack.startsWith(`${bareNeedle} `)
  ) {
    return MATCH_SCORE.prefix;
  }
  if (haystack.startsWith(needle) || bareHaystack.startsWith(bareNeedle)) {
    return MATCH_SCORE.partialPrefix;
  }

  const have = words(haystack);
  const covered =
    MATCH_SCORE.coverage * Math.min(1, words(needle).length / have.length);
  const padded = ` ${haystack} `;
  if (padded.includes(` ${needle} `)) return MATCH_SCORE.phrase + covered;
  if (padded.includes(` ${needle}`)) return MATCH_SCORE.phraseStart + covered;

  const want = [...new Set(words(needle))];
  const found = want.filter((word) =>
    have.some((candidate) => candidate.startsWith(word)),
  ).length;
  if (found === want.length) return MATCH_SCORE.allWords + covered;
  if (haystack.includes(needle)) return MATCH_SCORE.substring;
  return (MATCH_SCORE.substring * found) / want.length;
}

function bestMatch(
  texts: readonly (string | null | undefined)[],
  query: string,
): number {
  return texts.reduce(
    (best, text) => Math.max(best, textMatch(text, query)),
    0,
  );
}

function splitYear(
  query: string,
  now: Date = new Date(),
): { title: string; year: number } | null {
  const found = /^(.*\S)\s+\(?(\d{4})\)?$/.exec(query.trim());
  if (!found) return null;
  const year = Number(found[2]);
  if (year < 1874 || year > now.getFullYear() + 1) return null;
  return { title: found[1], year };
}

const blend = (p: number, v: number) =>
  0.6 * Math.max(p, v) + 0.4 * ((p + v) / 2);

function fame(
  rows: readonly { popularity: number; votes?: number }[],
): number[] {
  const loudest = (pick: (row: (typeof rows)[number]) => number) =>
    Math.log1p(Math.max(0, ...rows.map(pick)));
  const popularity = loudest((row) => row.popularity);
  const votes = loudest((row) => row.votes ?? 0);

  return rows.map((row) => {
    const p = popularity ? Math.log1p(row.popularity) / popularity : 0;
    if (row.votes === undefined) return p;
    const v = votes ? Math.log1p(row.votes) / votes : 0;
    return blend(p, v);
  });
}

function renown(
  row: { popularity: number; votes?: number },
  reference: number,
): number {
  const scale = (value: number, top: number) =>
    Math.min(1, Math.log1p(Math.max(0, value)) / Math.log1p(top));
  const p = scale(row.popularity, reference);
  if (row.votes === undefined) return p;
  return blend(p, scale(row.votes, RENOWN_VOTES));
}

function orderWeight(index: number, length: number): number {
  return length > 1 ? 1 - index / length : 1;
}

function prepareQuery(query: string, { handle = false } = {}): string | null {
  const normalized = normalizeQuery(handle ? query.replace(/^@+/, "") : query);
  if (!isSearchable(normalized)) return null;

  const text = normalized
    .replace(/[\\%_,()*"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length < 2 ? null : text;
}

function searchResponse<Hit>(hits: Hit[]): SearchResponse<Hit> {
  return { hits, page: 1, totalPages: 1, totalResults: hits.length };
}

function failUnavailable(
  name: string,
  error: unknown,
): Result<never, SearchFailure> {
  report(name, error);
  return err(UNAVAILABLE_FAILURE);
}

function toSearchFailure(error: TmdbError): SearchFailure {
  const code = FAILURE_CODE_BY_TMDB_KIND[error.kind] ?? "unavailable";
  return { code, message: FAILURE_MESSAGES[code] };
}

function byScore<T>(rows: { hit: T; score: number }[]): T[] {
  return rows.sort((a, b) => b.score - a.score).map(({ hit }) => hit);
}

function lasting<T>(load: () => Promise<T[]>, fewest: number) {
  let kept: { at: number; rows: Promise<T[]> } | null = null;
  return () => {
    if (!kept || Date.now() - kept.at > CATALOG_LIFETIME_MS) {
      const rows = load().then((found) => {
        if (found.length < fewest) kept = null;
        return found;
      });
      kept = { at: Date.now(), rows };
    }
    return kept.rows;
  };
}

const getCatalog = lasting<FilmCandidate>(async () => {
  const requests = Object.entries(CATALOG_PAGES).flatMap(([sort, pages]) =>
    Array.from({ length: pages }, (_, index) =>
      discoverMovies({
        page: index + 1,
        sort: sort as keyof typeof CATALOG_PAGES,
      }),
    ),
  );
  const pages = await Promise.all(requests);

  const films = new Map<number, FilmCandidate>();
  for (const page of pages) {
    if (!page.success) continue;
    for (const movie of page.data.results) {
      films.set(movie.id, {
        backdropPath: movie.backdropPath,
        id: movie.id,
        originalTitle: null,
        popularity: movie.popularity,
        posterPath: movie.posterPath,
        releaseYear: movie.releaseYear,
        title: movie.title,
        voteCount: movie.voteCount,
      });
    }
  }
  return [...films.values()];
}, CATALOG_MIN_FILMS);

const getSeriesCatalog = lasting<{ title: string; voteCount: number }>(
  async () => {
    const pages = await Promise.all(
      Array.from({ length: CATALOG_SERIES_PAGES }, (_, index) =>
        discoverSeries({ page: index + 1, sort: "vote_count.desc" }),
      ),
    );
    return pages.flatMap((page) => (page.success ? page.data.results : []));
  },
  CATALOG_MIN_FILMS,
);

async function catalogMatches(
  query: string,
  limit = CATALOG_MATCH_LIMIT,
): Promise<FilmCandidate[]> {
  const films = await getCatalog().catch(() => []);
  return films
    .map((film) => ({ film, match: textMatch(film.title, query) }))
    .filter(({ match }) => match >= MATCH_SCORE.phraseStart)
    .sort((a, b) => b.match - a.match || b.film.voteCount - a.film.voteCount)
    .slice(0, limit)
    .map(({ film }) => film);
}

const nameOr = (name: string | null, fallback: string) =>
  name?.trim() || fallback;

function topMatches<Hit extends { match: number }>(
  hits: Hit[],
  popularity: (hit: Hit) => number,
): Hit[] {
  return hits
    .sort((a, b) => b.match - a.match || popularity(b) - popularity(a))
    .slice(0, SEARCH_COMMUNITY_LIMIT);
}

type CommunitySearch<Response> = (
  query: string,
) => Promise<Result<Response, SearchFailure>>;

function communitySearch<Hit>(
  name: string,
  load: (text: string) => Promise<Hit[]>,
  options?: { handle: boolean },
) {
  return async (
    query: string,
  ): Promise<Result<SearchResponse<Hit>, SearchFailure>> => {
    const text = prepareQuery(query, options);
    if (!text) return err(INVALID_QUERY_FAILURE);
    try {
      return ok(searchResponse(await load(text)));
    } catch (error) {
      return failUnavailable(name, error);
    }
  };
}

const candidates = (text: string) => ({
  p_limit: COMMUNITY_CANDIDATES,
  p_query: text,
});

export const searchUserHits: CommunitySearch<UserSearchResponse> =
  communitySearch(
    "Search users",
    async (text) => {
      const [session, data] = await Promise.all([
        getViewerSession(),
        admin().call("search_accounts", candidates(text)),
      ]);
      const blocked = await namesKeptFrom(
        session,
        data.map((row) => row.username),
        "blocked",
      );
      const hits = data.flatMap((row) => {
        if (!row.username || blocked.has(row.username)) return [];
        const followersCount = row.followers_count ?? 0;
        const match = bestMatch([row.username, row.display_name], text);
        return [
          {
            avatarUrl: row.avatar_url,
            displayName: nameOr(row.display_name, row.username),
            followersCount,
            id: row.id,
            isPrivate: row.is_private,
            match,
            score:
              match +
              renown({ popularity: followersCount }, RENOWN_WEIGHT.follows),
            username: row.username,
          },
        ];
      });
      return topMatches(hits, (hit) => hit.followersCount);
    },
    { handle: true },
  );

const searchListHits: CommunitySearch<ListSearchResponse> = communitySearch(
  "Search lists",
  async (text) => {
    const session = await getViewerSession();
    const data = await session.call("search_lists", candidates(text));
    const hits = data.flatMap((row) => {
      if (!row.owner_username) return [];
      const match = textMatch(row.title, text);
      return [
        {
          id: row.id,
          itemsCount: row.items_count,
          likesCount: row.likes_count,
          match,
          owner: {
            displayName: nameOr(row.owner_display_name, row.owner_username),
            username: row.owner_username,
          },
          posterPath: row.poster_path,
          score:
            match +
            renown({ popularity: row.likes_count }, RENOWN_WEIGHT.likes),
          slug: row.slug,
          title: row.title,
        },
      ];
    });
    return topMatches(hits, (hit) => hit.likesCount);
  },
);

const searchReviewHits: CommunitySearch<ReviewSearchResponse> = communitySearch(
  "Search reviews",
  async (text) => {
    const session = await getViewerSession();
    const data = await session.call("search_reviews", candidates(text));
    const said = fold(text);
    const hits = data.flatMap((row) => {
      if (!row.author_username) return [];
      const year = Number(row.release_date?.slice(0, 4) ?? NaN);
      const match = Math.max(
        textMatch(row.title, text),
        fold(row.content).includes(said) ? MATCH_SCORE.substring : 0,
      );
      return [
        {
          author: {
            avatarUrl: row.author_avatar_url,
            displayName: nameOr(row.author_display_name, row.author_username),
            username: row.author_username,
          },
          excerpt: row.is_spoiler ? "" : excerpt(row.content, text),
          id: row.id,
          isSpoiler: row.is_spoiler,
          likesCount: row.likes_count,
          match,
          media: row.media,
          posterPath: row.poster_path,
          rating: row.rating === null ? null : Number(row.rating),
          score:
            match +
            renown({ popularity: row.likes_count }, RENOWN_WEIGHT.likes),
          title: row.title ?? "Untitled",
          tmdbId: row.tmdb_id,
          year: Number.isFinite(year) ? year : null,
        },
      ];
    });
    return topMatches(hits, (hit) => hit.likesCount);
  },
);

async function standoutCredits(
  query: string,
  signal?: AbortSignal,
): Promise<{ films: FilmCandidate[]; score: number } | null> {
  const found = await searchPeople(query, { signal });
  if (!found.success) return null;

  const named = found.data.results
    .filter((person) => bestMatch([person.name], query) >= MATCH_SCORE.phrase)
    .sort((a, b) => b.popularity - a.popularity);
  const [first, second] = named;
  if (!first || renown(first, RENOWN_WEIGHT.person) < STANDOUT_RENOWN)
    return null;
  if (second && first.popularity < second.popularity * STANDOUT_LEAD) {
    return null;
  }

  const details = await getPersonDetails(first.id);
  if (!details.success) return null;
  const { credits, knownForDepartment: department } = details.data;
  const work =
    department === "Acting" || !department
      ? credits.cast
      : credits.crew.filter(
          (credit) =>
            credit.department === department &&
            (department !== "Directing" || credit.job === "Director"),
        );

  const films = uniqueById(
    [...work].sort((a, b) => b.voteCount - a.voteCount),
  ).slice(0, CREDIT_FILMS);
  return {
    films,
    score: bestMatch([first.name], query) + renown(first, RENOWN_WEIGHT.person),
  };
}

interface TitlePage<Row> {
  page: number;
  results: readonly Row[];
  totalPages: number;
  totalResults: number;
}

type DatedQuery = ReturnType<typeof splitYear>;

async function searchDated<Row>(
  search: (
    query: string,
    options: SearchOptions & { year?: number },
  ) => Promise<Result<TitlePage<Row>, TmdbError>>,
  query: string,
  dated: DatedQuery,
  options: SearchOptions,
): Promise<
  Result<{ pages: TitlePage<Row>[]; shown: TitlePage<Row> }, SearchFailure>
> {
  const [plain, narrowed] = await Promise.all([
    search(query, options),
    dated
      ? search(dated.title, { ...options, year: dated.year })
      : Promise.resolve(null),
  ]);
  if (!plain.success && !narrowed?.success) {
    return err(toSearchFailure(plain.error));
  }
  const pages = [narrowed, plain].flatMap((result) =>
    result?.success ? [result.data] : [],
  );
  return ok({ pages, shown: plain.success ? plain.data : pages[0]! });
}

const hearer =
  (query: string, dated: DatedQuery) =>
  (title: string | null): number =>
    Math.max(
      bestMatch([title], query),
      dated ? bestMatch([title], dated.title) : 0,
    );

interface Placed<T> {
  item: T;
  order: number;
}

function place<T extends { id: number }>(
  rows: Map<number, Placed<T>>,
  item: T,
  order: number,
): void {
  if (!rows.has(item.id)) rows.set(item.id, { item, order });
}

function placePages<T extends { id: number }>(
  pages: readonly { results: readonly T[] }[],
): Map<number, Placed<T>> {
  const rows = new Map<number, Placed<T>>();
  for (const { results } of pages) {
    results.forEach((item, index) =>
      place(rows, item, orderWeight(index, results.length)),
    );
  }
  return rows;
}

interface Title {
  backdropPath?: string | null;
  id: number;
  originalTitle: string | null;
  popularity: number;
  posterPath: string | null;
  title: string;
  voteCount: number;
  year: number | null;
}

interface Credited {
  ids: ReadonlySet<number>;
  score: number;
}

function rankTitles(
  titles: readonly Placed<Title>[],
  {
    credited = null,
    dated,
    heard,
    weight,
  }: {
    credited?: Credited | null;
    dated: DatedQuery;
    heard: (title: string | null) => number;
    weight: number;
  },
) {
  const known = fame(
    titles.map(({ item }) => ({
      popularity: item.popularity,
      votes: item.voteCount,
    })),
  );

  return byScore(
    titles.map(({ item, order }, index) => {
      const credit = credited?.ids.has(item.id) ? credited : null;
      const byTitle = heard(item.title);
      const byOriginal = heard(item.originalTitle);
      const match = Math.max(byTitle, byOriginal, credit ? CREDIT_MATCH : 0);
      const year = dated && item.year === dated.year ? YEAR_BONUS : 0;
      const signals = { popularity: item.popularity, votes: item.voteCount };
      const standing = match + year + renown(signals, weight);
      return {
        hit: {
          backdropPath: item.backdropPath ?? null,
          id: item.id,
          match,
          originalTitle: byOriginal > byTitle ? item.originalTitle : null,
          posterPath: item.posterPath,
          score: credit ? Math.min(standing, credit.score - 0.01) : standing,
          title: item.title,
          year: item.year,
        },
        score:
          match +
          year +
          FAME_WEIGHT * known[index]! +
          ORDER_WEIGHT * order -
          (item.posterPath ? 0 : NO_PICTURE_PENALTY),
      };
    }),
  );
}

const asTitle = <T extends Omit<Title, "year">>(
  item: T,
  year: number | null,
): Title => ({
  backdropPath: item.backdropPath,
  id: item.id,
  originalTitle: item.originalTitle,
  popularity: item.popularity,
  posterPath: item.posterPath,
  title: item.title,
  voteCount: item.voteCount,
  year,
});

const mostVotes = (films: readonly { voteCount: number }[]) =>
  Math.max(0, ...films.map((film) => film.voteCount));

async function findMovies(
  query: string,
  options: SearchOptions,
): Promise<Result<MovieSearchResponse, SearchFailure>> {
  const dated = splitYear(query);
  const first = (options.page ?? 1) === 1;
  const [found, typed, standout] = await Promise.all([
    searchDated(searchMovies, query, dated, options),
    first ? catalogMatches(query) : Promise.resolve([]),
    first
      ? standoutCredits(query, options.signal).catch(() => null)
      : Promise.resolve(null),
  ]);
  if (!found.success) return found;
  const { pages, shown } = found.data;

  const heard = hearer(query, dated);
  const titled = [...pages.flatMap(({ results }) => results), ...typed].filter(
    (film) =>
      Math.max(heard(film.title), heard(film.originalTitle)) >=
      MATCH_SCORE.strong,
  );
  const credits =
    standout && mostVotes(titled) <= mostVotes(standout.films)
      ? standout
      : null;

  const rows = placePages<FilmCandidate>(pages);
  for (const film of [...typed, ...(credits?.films ?? [])])
    place(rows, film, 0.5);

  const hits = rankTitles(
    [...rows.values()].map(({ item, order }) => ({
      item: asTitle(item, item.releaseYear),
      order,
    })),
    {
      credited: credits && {
        ids: new Set(credits.films.map((film) => film.id)),
        score: credits.score,
      },
      dated,
      heard,
      weight: RENOWN_WEIGHT.movie,
    },
  );

  const { page, totalPages, totalResults } = shown;
  return ok({ hits, page, totalPages, totalResults });
}

const SEASON_COUNT_HITS = 12;

async function findSeries(
  query: string,
  options: SearchOptions,
): Promise<Result<SeriesSearchResponse, SearchFailure>> {
  const dated = splitYear(query);
  const found = await searchDated(searchSeries, query, dated, options);
  if (!found.success) return found;
  const { pages, shown } = found.data;

  const hits = rankTitles(
    [...placePages(pages).values()].map(({ item, order }) => ({
      item: asTitle(item, item.firstAirYear),
      order,
    })),
    { dated, heard: hearer(query, dated), weight: RENOWN_WEIGHT.series },
  );
  const seasons = await getSeasonCounts(
    hits.map((hit) => hit.id),
    SEASON_COUNT_HITS,
  );
  const { page, totalPages, totalResults } = shown;
  return ok({
    hits: hits.map((hit) => ({ ...hit, seasons: seasons[hit.id] ?? null })),
    page,
    totalPages,
    totalResults,
  });
}

async function findPeople(
  query: string,
  options: SearchOptions,
): Promise<Result<PersonSearchResponse, SearchFailure>> {
  const result = await searchPeople(query, options);
  if (!result.success) return err(toSearchFailure(result.error));

  const { page, results, totalPages, totalResults } = result.data;
  const known = fame(results.map(({ popularity }) => ({ popularity })));

  const hits = byScore(
    results.map((person, index) => {
      const match = bestMatch([person.name], query);
      return {
        hit: {
          department: person.knownForDepartment,
          id: person.id,
          knownFor: person.knownFor.slice(0, 2),
          match,
          name: person.name,
          profilePath: person.profilePath,
          score: match + renown(person, RENOWN_WEIGHT.person),
        },
        score:
          match +
          FAME_WEIGHT * known[index] +
          ORDER_WEIGHT * orderWeight(index, results.length) -
          (person.profilePath ? 0 : NO_PICTURE_PENALTY),
      };
    }),
  );

  return ok({ hits, page, totalPages, totalResults });
}

interface Speller {
  known?: () => Promise<readonly string[]>;
  lookUp: (query: string) => Promise<{ popularity: number; names: string[] }[]>;
}

async function meant(
  query: string,
  { known, lookUp }: Speller,
): Promise<string | null> {
  const nearby = known && respell(query, await known().catch(() => []));
  if (nearby) return nearby;

  const found = (await Promise.all(lookUps(query).map(lookUp))).flat();
  return respell(
    query,
    found
      .sort((a, b) => b.popularity - a.popularity)
      .flatMap(({ names }) => names),
  );
}

function asGuess<Hit extends { match: number; score: number }>(hit: Hit): Hit {
  const match = Math.min(hit.match, MATCH_SCORE.corrected);
  return { ...hit, match, score: hit.score - (hit.match - match) };
}

async function forgiving<Hit extends { match: number; score: number }>(
  query: string,
  options: SearchOptions,
  find: (
    query: string,
    options: SearchOptions,
  ) => Promise<Result<SearchResponse<Hit>, SearchFailure>>,
  speller: Speller,
): Promise<Result<SearchResponse<Hit>, SearchFailure>> {
  const typed = await find(query, options);
  if (
    !typed.success ||
    (options.page ?? 1) > 1 ||
    typed.data.hits.some((hit) => hit.match >= MATCH_SCORE.allWords)
  ) {
    return typed;
  }

  const dated = splitYear(query);
  const spelled = await meant(dated?.title ?? query, speller);
  if (!spelled) return typed;

  const again = await find(
    dated ? `${spelled} ${dated.year}` : spelled,
    options,
  );
  if (!again.success || again.data.hits.length === 0) return typed;
  return ok({ ...again.data, hits: again.data.hits.map(asGuess) });
}

const titled = async <
  Row extends {
    originalTitle: string | null;
    popularity: number;
    title: string;
  },
>(
  search: Promise<Result<{ results: readonly Row[] }, TmdbError>>,
) => {
  const found = await search;
  if (!found.success) return [];
  return found.data.results.map(({ originalTitle, popularity, title }) => ({
    names: originalTitle ? [title, originalTitle] : [title],
    popularity,
  }));
};

const movieSpeller: Speller = {
  known: async () =>
    [...(await getCatalog())]
      .sort((a, b) => b.voteCount - a.voteCount)
      .map((film) => film.title),
  lookUp: (query) => titled(searchAnyMovies(query)),
};

const seriesSpeller: Speller = {
  known: async () => (await getSeriesCatalog()).map((show) => show.title),
  lookUp: (query) => titled(searchSeries(query)),
};

const peopleSpeller: Speller = {
  lookUp: async (query) => {
    const found = await searchPeople(query);
    if (!found.success) return [];
    return found.data.results.map(({ name, popularity }) => ({
      names: [name],
      popularity,
    }));
  },
};

export const searchMovieHits = (
  query: string,
  options: SearchOptions = {},
): Promise<Result<MovieSearchResponse, SearchFailure>> =>
  forgiving(query, options, findMovies, movieSpeller);

export const searchSeriesHits = (
  query: string,
  options: SearchOptions = {},
): Promise<Result<SeriesSearchResponse, SearchFailure>> =>
  forgiving(query, options, findSeries, seriesSpeller);

export const searchPersonHits = (
  query: string,
  options: SearchOptions = {},
): Promise<Result<PersonSearchResponse, SearchFailure>> =>
  forgiving(query, options, findPeople, peopleSpeller);

type SearchBatch = Partial<
  Record<SearchType, { hits: unknown[] } | { failure: SearchFailure }>
>;

const failureResponse = ({ code, message }: SearchFailure) =>
  Response.json({ code, error: message }, { status: FAILURE_STATUS[code] });

function createSearchBatchHandler(
  runners: Readonly<Partial<Record<SearchType, SearchRunner>>>,
) {
  return route(
    {
      limit: { perMinute: 60, scope: "search" },
      query: z.object({
        kinds: z.string().catch(""),
        q: z.string().catch(""),
      }),
    },
    async ({ query: { kinds: wanted, q: query }, request }) => {
      const kinds = [...new Set(wanted.split(","))].filter(
        (kind): kind is SearchType => Object.hasOwn(runners, kind),
      );
      if (kinds.length === 0) {
        return failureResponse({
          code: "invalid_query",
          message: FAILURE_MESSAGES.invalid_query,
        });
      }

      const outcomes = await Promise.all(
        kinds.map(async (kind) => ({
          kind,
          result: await runners[kind]!(query, {
            page: 1,
            signal: request.signal,
          }),
        })),
      );
      const failures = outcomes.flatMap(({ result }) =>
        result.success ? [] : [result.error],
      );
      const [failure] = failures;
      if (failure && failures.length === outcomes.length) {
        return failureResponse(failure);
      }

      const data: SearchBatch = Object.fromEntries(
        outcomes.map(({ kind, result }) => [
          kind,
          result.success
            ? { hits: result.data.hits }
            : { failure: result.error },
        ]),
      );
      const personal = kinds.some((kind) =>
        COMMUNITY_SEARCH_TYPES.includes(kind),
      );
      return Response.json(
        { data },
        {
          headers: {
            "Cache-Control":
              personal || failure
                ? PRIVATE_CACHE_CONTROL
                : PUBLIC_CACHE_CONTROL,
          },
        },
      );
    },
  );
}

export const routes = {
  "/api/search": {
    GET: createSearchBatchHandler({
      lists: searchListHits,
      movies: searchMovieHits,
      people: searchPersonHits,
      reviews: searchReviewHits,
      series: searchSeriesHits,
      users: searchUserHits,
    }),
  },
};
