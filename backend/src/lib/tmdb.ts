import { err, ok, type Result } from "@omerdlw/core/result";
import {
  type SeriesSearchPage,
  type TitleLogo,
  TMDB_DEFAULT_LANGUAGE,
  TMDB_REVALIDATE,
} from "@guffin/shared/lib/tmdb";
import {
  featuredMoviePageSchema,
  movieDetailsSchema,
  movieImagesSchema,
  movieKeywordsSchema,
  movieSearchPageSchema,
  seasonDetailsSchema,
  seriesAiringSchema,
  seriesDetailsSchema,
  seriesFactsSchema,
  seriesImagesSchema,
  seriesSearchPageSchema,
  titleVideosSchema,
} from "@guffin/shared/lib/tmdb.schemas";
import type { z } from "zod";
import {
  FEATURE_MINUTES,
  isSeries,
  isShort,
} from "@guffin/shared/lib/tmdb.rules";
import { perRequest } from "#lib/request";
import { getTitleLogo } from "#lib/tmdb.artwork";
import { onlyFeatures, onlySeries } from "#lib/tmdb.length";
import {
  checkId,
  checkLanguage,
  checkPage,
  checkSearchInput,
  firstProblem,
  getTmdbTransport,
  isTmdbId,
  type TmdbError,
  tmdbErrors,
  type TmdbRequest,
} from "#lib/tmdb.transport";

export {
  getAmbientPalette,
  getBackdropFocus,
  getCoverPalette,
  getLogoInk,
  getTitleLogo,
} from "#lib/tmdb.artwork";
export {
  getMovieAwards,
  getPersonAwards,
  getSeriesAwards,
} from "#lib/tmdb.awards";
export {
  checkLanguage,
  checkSearchInput,
  createTmdbTransport,
  getTmdbTransport,
  isTmdbId,
  type TmdbConfig,
  type TmdbError,
  tmdbErrors,
} from "#lib/tmdb.transport";

function send<T>(
  invalid: TmdbError | null,
  request: TmdbRequest<T>,
): Promise<Result<T, TmdbError>> {
  return invalid
    ? Promise.resolve(err(invalid))
    : getTmdbTransport().request(request);
}

async function featuresOf<T extends { results: { id: number }[] }>(
  asked: Promise<Result<T, TmdbError>>,
): Promise<Result<T, TmdbError>> {
  const page = await asked;
  if (!page.success) return page;
  return ok({ ...page.data, results: await onlyFeatures(page.data.results) });
}

async function realSeriesOf(
  asked: Promise<Result<SeriesSearchPage, TmdbError>>,
): Promise<Result<SeriesSearchPage, TmdbError>> {
  const page = await asked;
  if (!page.success) return page;
  return ok({ ...page.data, results: await onlySeries(page.data.results) });
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const today = () => new Date().toISOString().slice(0, 10);

const SERIES_LISTS = [
  "airing_today",
  "on_the_air",
  "popular",
  "top_rated",
] as const;

type SeriesList = (typeof SERIES_LISTS)[number];

const MOVIE_LISTS = [
  "now_playing",
  "popular",
  "top_rated",
  "upcoming",
] as const;

type MovieList = (typeof MOVIE_LISTS)[number];

const TRENDING_WINDOWS = ["day", "week"] as const;

type TrendingWindow = (typeof TRENDING_WINDOWS)[number];

const DISCOVER_SORTS = [
  "popularity.desc",
  "vote_count.desc",
  "primary_release_date.desc",
  "primary_release_date.asc",
  "vote_average.desc",
] as const;

type DiscoverSort = (typeof DISCOVER_SORTS)[number];

const MIN_VOTES: Record<DiscoverSort, number> = {
  "popularity.desc": 150,
  "vote_count.desc": 0,
  "primary_release_date.desc": 40,
  "primary_release_date.asc": 300,
  "vote_average.desc": 1000,
};

const COMPANY_MIN_VOTES = 5;

const KEYWORD_MIN_VOTES = 40;

const SERIES_DISCOVER_SORTS = [
  "popularity.desc",
  "vote_count.desc",
  "first_air_date.desc",
  "first_air_date.asc",
  "vote_average.desc",
] as const;

type SeriesDiscoverSort = (typeof SERIES_DISCOVER_SORTS)[number];

const OWNER_MIN_VOTES = 5;

interface PageOptions {
  page?: number;
  signal?: AbortSignal;
}

interface ListOptions extends PageOptions {
  language?: string;
}

interface SearchOptions extends ListOptions {
  year?: number;
}

const APPENDED_RESOURCES = [
  "credits",
  "images",
  "videos",
  "release_dates",
  "recommendations",
  "watch/providers",
  "external_ids",
  "keywords",
].join(",");

const SERIES_APPENDED_RESOURCES = [
  "aggregate_credits",
  "images",
  "videos",
  "content_ratings",
  "recommendations",
  "watch/providers",
  "keywords",
].join(",");

function detailsQuery(language: string, appended: string) {
  const code = language.slice(0, 2);
  return {
    language,
    append_to_response: appended,
    include_image_language: `${code},null`,
    include_video_language: `${code},en,null`,
  };
}

async function fetchMovieDetails(
  id: number,
  language: string = TMDB_DEFAULT_LANGUAGE,
) {
  const found = await send(checkId(id, "Movie") ?? checkLanguage(language), {
    path: `/movie/${id}`,
    query: detailsQuery(language, APPENDED_RESOURCES),
    schema: movieDetailsSchema,
    revalidate: TMDB_REVALIDATE.movie,
  });
  return found.success && isShort(found.data.runtimeMinutes)
    ? err(tmdbErrors.notFound("Short films are not in Guffin"))
    : found;
}

export const getMovieDetails = perRequest(fetchMovieDetails);

export const getAnySeriesDetails = perRequest((id: number) =>
  send(checkId(id, "Series"), {
    path: `/tv/${id}`,
    query: detailsQuery(TMDB_DEFAULT_LANGUAGE, SERIES_APPENDED_RESOURCES),
    schema: seriesDetailsSchema,
    revalidate: TMDB_REVALIDATE.movie,
  }),
);

export const getSeriesDetails = perRequest(async (id: number) => {
  const found = await getAnySeriesDetails(id);
  if (!found.success) return found;
  const series = found.data;
  const isReal = isSeries({
    episodes: series.episodeCount,
    format: series.format,
    genreIds: series.genres.map((genre) => genre.id),
    minutes: series.episodeMinutes,
    originalTitle: series.originalTitle,
    title: series.title,
  });
  if (!isReal) return err(tmdbErrors.notFound("Only series are in Guffin"));
  return ok({
    ...series,
    recommendations: await onlySeries(series.recommendations),
  });
});

export const getSeasonDetails = perRequest((id: number, number: number) =>
  send(
    firstProblem([
      [
        !isTmdbId(id) || !Number.isInteger(number) || number < 0,
        "Series or season number is invalid",
      ],
    ]),
    {
      path: `/tv/${id}/season/${number}`,
      query: { language: TMDB_DEFAULT_LANGUAGE, append_to_response: "credits" },
      schema: seasonDetailsSchema,
      revalidate: TMDB_REVALIDATE.movie,
    },
  ),
);

function titleResource<T>(
  noun: string,
  path: (id: number) => string,
  schema: z.ZodType<T, unknown>,
  revalidate: number,
) {
  return perRequest((id: number) =>
    send(checkId(id, noun), { path: path(id), schema, revalidate }),
  );
}

export const getMovieImages = titleResource(
  "Movie",
  (id) => `/movie/${id}/images`,
  movieImagesSchema,
  TMDB_REVALIDATE.movie,
);

export const getMovieKeywords = titleResource(
  "Movie",
  (id) => `/movie/${id}/keywords`,
  movieKeywordsSchema,
  TMDB_REVALIDATE.keywords,
);

export const getSeriesImages = titleResource(
  "Series",
  (id) => `/tv/${id}/images`,
  seriesImagesSchema,
  TMDB_REVALIDATE.movie,
);

export const getSeriesFacts = titleResource(
  "Series",
  (id) => `/tv/${id}`,
  seriesFactsSchema,
  TMDB_REVALIDATE.company,
);

export const getSeriesAiring = perRequest((id: number) =>
  send(checkId(id, "Series", "positive"), {
    path: `/tv/${id}`,
    query: { language: TMDB_DEFAULT_LANGUAGE },
    schema: seriesAiringSchema,
    revalidate: TMDB_REVALIDATE.feed,
  }),
);

export const getTitleVideos = perRequest(
  (media: "movie" | "series", id: number) =>
    send(checkId(id, "Title", "positive"), {
      path: `/${media === "series" ? "tv" : "movie"}/${id}/videos`,
      query: { language: "en-US" },
      schema: titleVideosSchema,
      revalidate: TMDB_REVALIDATE.feed,
    }),
);

function searchTitles<T>(
  path: string,
  schema: z.ZodType<T, unknown>,
  yearKey: string,
  query: string,
  {
    language = TMDB_DEFAULT_LANGUAGE,
    page = 1,
    signal,
    year,
  }: SearchOptions = {},
): Promise<Result<T, TmdbError>> {
  const checked = checkSearchInput(query, page, language);
  if ("error" in checked) return Promise.resolve(err(checked.error));
  return getTmdbTransport().request({
    path,
    query: {
      query: checked.query,
      language,
      page,
      include_adult: false,
      ...(year ? { [yearKey]: year } : {}),
    },
    schema,
    revalidate: TMDB_REVALIDATE.search,
    signal,
  });
}

export const searchAnyMovies = (query: string, options?: SearchOptions) =>
  searchTitles(
    "/search/movie",
    movieSearchPageSchema,
    "primary_release_year",
    query,
    options,
  );

export const searchMovies = (query: string, options?: SearchOptions) =>
  featuresOf(searchAnyMovies(query, options));

export const searchSeries = (query: string, options?: SearchOptions) =>
  realSeriesOf(
    searchTitles(
      "/search/tv",
      seriesSearchPageSchema,
      "first_air_date_year",
      query,
      options,
    ),
  );

export function getTrendingMovies(
  window: TrendingWindow,
  { language = TMDB_DEFAULT_LANGUAGE, page = 1, signal }: ListOptions = {},
) {
  const invalid =
    checkLanguage(language) ??
    checkPage(page) ??
    firstProblem([
      [!TRENDING_WINDOWS.includes(window), `Unknown window "${window}"`],
    ]);
  return featuresOf(
    send(invalid, {
      path: `/trending/movie/${window}`,
      query: { language, page },
      schema: featuredMoviePageSchema,
      revalidate: TMDB_REVALIDATE.feed,
      signal,
    }),
  );
}

export function getMovieList(
  list: MovieList,
  { language = TMDB_DEFAULT_LANGUAGE, page = 1, signal }: ListOptions = {},
) {
  const invalid =
    checkLanguage(language) ??
    checkPage(page) ??
    firstProblem([[!MOVIE_LISTS.includes(list), `Unknown list "${list}"`]]);
  return featuresOf(
    send(invalid, {
      path: `/movie/${list}`,
      query: { language, page, region: "US" },
      schema: featuredMoviePageSchema,
      revalidate: TMDB_REVALIDATE.feed,
      signal,
    }),
  );
}

function seriesFeed(
  path: string,
  query: Record<string, string | number | boolean>,
  invalid: TmdbError | null,
  signal?: AbortSignal,
) {
  return realSeriesOf(
    send(invalid, {
      path,
      query: { language: TMDB_DEFAULT_LANGUAGE, ...query },
      schema: seriesSearchPageSchema,
      revalidate: TMDB_REVALIDATE.feed,
      signal,
    }),
  );
}

export function getSeriesList(
  list: SeriesList,
  { page = 1, signal }: PageOptions = {},
) {
  const invalid =
    checkPage(page) ??
    firstProblem([[!SERIES_LISTS.includes(list), `Unknown list "${list}"`]]);
  return seriesFeed(`/tv/${list}`, { page }, invalid, signal);
}

export function getTrendingSeries({ page = 1, signal }: PageOptions = {}) {
  return seriesFeed("/trending/tv/week", { page }, checkPage(page), signal);
}

const DAILY_GENRES = "10767,10763,10766";

export function getSeriesAired({
  from,
  page = 1,
  to,
}: {
  from: string;
  page?: number;
  to: string;
}) {
  const invalid = checkPage(page) ?? firstProblem([dateRule(from, to)]);
  return seriesFeed(
    "/discover/tv",
    {
      page,
      include_adult: false,
      sort_by: "popularity.desc",
      "air_date.gte": from,
      "air_date.lte": to,
      without_genres: DAILY_GENRES,
    },
    invalid,
  );
}

const dateRule = (from: string | null, to: string | null) =>
  [
    (from !== null && !ISO_DAY.test(from)) ||
      (to !== null && !ISO_DAY.test(to)),
    "Dates must be YYYY-MM-DD",
  ] as const;

const votesRule = (minVotes: number | null) =>
  [
    minVotes !== null && !(Number.isSafeInteger(minVotes) && minVotes >= 0),
    "Votes must be a whole number",
  ] as const;

const ownerRule = (noun: string, id: number | null) =>
  [id !== null && !isTmdbId(id), `${noun} must be a TMDB id`] as const;

interface DiscoverOptions extends ListOptions {
  company?: number | null;
  genre?: number | null;
  keyword?: number | null;
  decade?: number | null;
  from?: string | null;
  to?: string | null;
  minVotes?: number | null;
  sort?: DiscoverSort;
}

function releaseWindow(
  decade: number | null,
  from: string | null,
  to: string | null,
  sort: DiscoverSort,
) {
  if (decade !== null) {
    return { gte: `${decade}-01-01`, lte: `${decade + 9}-12-31` };
  }
  return {
    gte: from ?? undefined,
    lte: to ?? (sort === "primary_release_date.desc" ? today() : undefined),
  };
}

function voteFloor(
  company: number | null,
  keyword: number | null,
  sort: DiscoverSort,
): number {
  if (company !== null) return COMPANY_MIN_VOTES;
  return keyword !== null ? KEYWORD_MIN_VOTES : MIN_VOTES[sort];
}

export function discoverMovies({
  company = null,
  decade = null,
  from = null,
  genre = null,
  keyword = null,
  language = TMDB_DEFAULT_LANGUAGE,
  minVotes = null,
  page = 1,
  signal,
  sort = "popularity.desc",
  to = null,
}: DiscoverOptions = {}) {
  const invalid =
    checkLanguage(language) ??
    checkPage(page) ??
    firstProblem([
      [!DISCOVER_SORTS.includes(sort), `Unknown sort "${sort}"`],
      [
        genre !== null && !Number.isSafeInteger(genre),
        "Genre must be an integer",
      ],
      ownerRule("Company", company),
      ownerRule("Keyword", keyword),
      [
        decade !== null && !Number.isSafeInteger(decade),
        "Decade must be an integer",
      ],
      dateRule(from, to),
      votesRule(minVotes),
    ]);
  if (invalid) return Promise.resolve(err(invalid));

  const released = releaseWindow(decade, from, to, sort);
  const toCome = released.gte !== undefined && released.gte > today();
  const asked = getTmdbTransport().request({
    path: "/discover/movie",
    query: {
      language,
      page,
      include_adult: false,
      include_video: false,
      sort_by: sort,
      with_companies: company ?? undefined,
      with_genres: genre ?? undefined,
      with_keywords: keyword ?? undefined,
      "primary_release_date.gte": released.gte,
      "primary_release_date.lte": released.lte,
      "vote_count.gte": minVotes ?? voteFloor(company, keyword, sort),
      "with_runtime.gte": toCome ? undefined : FEATURE_MINUTES,
    },
    schema: featuredMoviePageSchema,
    revalidate: keyword === null ? TMDB_REVALIDATE.feed : TMDB_REVALIDATE.movie,
    signal,
  });
  return toCome ? featuresOf(asked) : asked;
}

export interface SeriesDiscoverOptions extends ListOptions {
  company?: number | null;
  from?: string | null;
  minVotes?: number | null;
  network?: number | null;
  sort?: SeriesDiscoverSort;
  to?: string | null;
}

export function discoverSeries({
  company = null,
  from = null,
  language = TMDB_DEFAULT_LANGUAGE,
  minVotes = null,
  network = null,
  page = 1,
  signal,
  sort = "popularity.desc",
  to = null,
}: SeriesDiscoverOptions = {}) {
  const invalid =
    checkLanguage(language) ??
    checkPage(page) ??
    firstProblem([
      [!SERIES_DISCOVER_SORTS.includes(sort), `Unknown sort "${sort}"`],
      ownerRule("Company", company),
      ownerRule("Network", network),
      dateRule(from, to),
      votesRule(minVotes),
    ]);
  return realSeriesOf(
    send(invalid, {
      path: "/discover/tv",
      query: {
        language,
        page,
        include_adult: false,
        sort_by: sort,
        with_companies: company ?? undefined,
        with_networks: network ?? undefined,
        "first_air_date.gte": from ?? undefined,
        "first_air_date.lte":
          to ?? (sort === "first_air_date.desc" ? today() : undefined),
        "vote_count.gte": minVotes ?? OWNER_MIN_VOTES,
      },
      schema: seriesSearchPageSchema,
      revalidate: TMDB_REVALIDATE.feed,
      signal,
    }),
  );
}

async function byTitleId<T>(
  ids: readonly number[],
  limit: number,
  load: (id: number) => Promise<T | null>,
): Promise<Record<number, T>> {
  const found = await Promise.all(
    [...new Set(ids)].slice(0, limit).map(async (id) => {
      const value = await load(id).catch(() => null);
      return value === null ? null : ([id, value] as const);
    }),
  );
  return Object.fromEntries(found.filter((entry) => entry !== null));
}

const SEASON_COUNT_LIMIT = 24;

export function getSeasonCounts(
  ids: readonly number[],
  limit = SEASON_COUNT_LIMIT,
): Promise<Record<number, number>> {
  return byTitleId(ids, limit, async (id) => {
    const result = await getSeriesFacts(id);
    return result.success && result.data.seasons > 0
      ? result.data.seasons
      : null;
  });
}

const FILM_LOGO_LIMIT = 40;

export function getFilmLogos(
  ids: readonly number[],
  limit = FILM_LOGO_LIMIT,
): Promise<Record<number, TitleLogo>> {
  return byTitleId(ids, limit, async (id) => {
    const result = await getMovieImages(id);
    return result.success ? getTitleLogo(result.data.logos) : null;
  });
}

interface AiredEpisode {
  airDate: string;
  episode: number;
  season: number;
}

const SEASON_BATCH = 8;

interface AiredEpisodeCard {
  airDate: string;
  name: string;
  number: number;
  still: string | null;
}

export interface AiredSeason {
  episodes: AiredEpisodeCard[];
  name: string;
  season: number;
  still: string | null;
}

function airedSeason(
  season: z.output<typeof seasonDetailsSchema>,
  day: string,
): AiredSeason | null {
  const aired = season.episodes
    .filter(
      (episode) =>
        episode.number >= 1 && episode.airDate && episode.airDate <= day,
    )
    .sort((a, b) => a.number - b.number);
  if (aired.length === 0) return null;
  const [best] = aired
    .filter((episode) => episode.stillPath)
    .sort((a, b) => b.voteAverage - a.voteAverage);
  return {
    episodes: aired.map((episode) => ({
      airDate: episode.airDate!,
      name: episode.name,
      number: episode.number,
      still: episode.stillPath,
    })),
    name: season.name,
    season: season.number,
    still: best?.stillPath ?? null,
  };
}

export async function getAiredSeasons(
  seriesId: number,
  day = today(),
): Promise<AiredSeason[] | null> {
  const series = await getSeriesDetails(seriesId);
  if (!series.success) return null;

  const numbers = series.data.seasons.map((season) => season.number);
  const found: AiredSeason[] = [];
  for (let i = 0; i < numbers.length; i += SEASON_BATCH) {
    const batch = await Promise.all(
      numbers
        .slice(i, i + SEASON_BATCH)
        .map((number) => getSeasonDetails(seriesId, number)),
    );
    for (const season of batch) {
      if (!season.success) return null;
      const aired = airedSeason(season.data, day);
      if (aired) found.push(aired);
    }
  }
  return found.sort((a, b) => a.season - b.season);
}

export async function getAiredEpisodes(
  seriesId: number,
  day?: string,
): Promise<AiredEpisode[] | null> {
  const seasons = await getAiredSeasons(seriesId, day);
  return (
    seasons?.flatMap((season) =>
      season.episodes.map((episode) => ({
        airDate: episode.airDate,
        episode: episode.number,
        season: season.season,
      })),
    ) ?? null
  );
}

const TMDB_PATH = /^\/[A-Za-z0-9._-]{1,200}$/;

const imagePath = (value: string | null) =>
  value && TMDB_PATH.test(value) ? value : null;

const isoDay = (value: string | null) =>
  value && ISO_DAY.test(value) ? value : null;

interface SnapshotSource {
  backdropPath: string | null;
  genres: { id: number }[];
  originalTitle: string | null;
  posterPath: string | null;
  title: string;
  voteAverage?: number | null;
}

function titleSnapshot(source: SnapshotSource) {
  return {
    backdropPath: imagePath(source.backdropPath),
    payload: {
      genre_ids: source.genres.map((genre) => genre.id),
      vote_average: source.voteAverage ?? null,
    },
    posterPath: imagePath(source.posterPath),
    title: (
      source.title.trim() ||
      source.originalTitle?.trim() ||
      "Untitled"
    ).slice(0, 300),
  };
}

export function movieSnapshot(
  movie: SnapshotSource & { releaseDate: string | null },
) {
  return { ...titleSnapshot(movie), releaseDate: isoDay(movie.releaseDate) };
}

export function seriesSnapshot(
  series: SnapshotSource & { firstAirDate: string | null },
) {
  return {
    ...titleSnapshot(series),
    firstAirDate: isoDay(series.firstAirDate),
  };
}
