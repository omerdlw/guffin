import { report } from "@omerdlw/core/utils";
import { eq } from "drizzle-orm";
import { getViewerSession } from "#lib/auth";
import { filmStats } from "#lib/schema";
import {
  type MovieDetails,
  TMDB_DEFAULT_LANGUAGE,
  TMDB_REVALIDATE,
} from "@guffin/shared/lib/tmdb";
import {
  discoverMovies,
  getMovieKeywords,
  getTmdbTransport,
  checkLanguage,
  isTmdbId,
  tmdbErrors,
  getMovieDetails,
  getSeriesDetails,
} from "#lib/tmdb";
import { getPersonDetails } from "#features/person";
import {
  type FilmStats,
  getDirectors,
  type ProviderEntry,
  type RegionProviders,
} from "@guffin/shared/features/movie/model";
import { perRequest } from "#lib/request";
import { onlyFeatures } from "#lib/tmdb.length";
import { err } from "@omerdlw/core/result";
import { collectionDetailsSchema } from "@guffin/shared/lib/tmdb.schemas";
import { action, TMDB_ID } from "#lib/action";
import { type ActionResult, fail, ok } from "@guffin/shared/lib/result";
import { uniqueBy } from "@guffin/shared/lib/array";

export interface MovieKeyword {
  id: number;
  name: string;
}

export interface RankedFilm {
  id: number;
  title: string;
  posterPath: string | null;
  releaseYear: number | null;
  genreIds: readonly number[];
  originalLanguage: string | null;
  voteAverage: number | null;
  voteCount: number;
}

export interface SimilarSource {
  id: number;
  genreIds: readonly number[];
  keywords: readonly MovieKeyword[];
  originalLanguage: string | null;
  releaseYear: number | null;
}

export interface KeywordPage {
  keyword: MovieKeyword;
  results: readonly RankedFilm[];
  total: number;
}

const SIMILAR = Object.freeze({
  probe: 16,
  pool: 30,
  limit: 12,
  min: 4,
  corpus: 30_000,
});

const COMMON_SHARE = 1 / 20;

const PLACE_WEIGHT = 0.4;

const FACT_WEIGHT = 0.25;

const PRODUCTION_FACTS: ReadonlySet<string> = new Set([
  "aftercreditsstinger",
  "duringcreditsstinger",
  "based on novel or book",
  "based on comic",
  "based on manga",
  "based on play or musical",
  "based on short story",
  "based on true story",
  "based on video game",
  "based on tv series",
  "biography",
  "remake",
  "sequel",
  "prequel",
  "woman director",
  "live action remake",
  "anime",
  "black and white",
  "independent film",
  "3d",
]);

const WEIGHTS = Object.freeze({
  keywords: 0.65,
  tmdb: 0.2,
  era: 0.075,
  language: 0.075,
});

const GENRE_FLOOR = 0.4;

const KEYWORD_SCALE = 2.5;

const ERA_YEARS = 30;

const QUALITY_FLOOR = 0.6;

const QUALITY_VOTES = 3.5;

const QUALITY_RATING = 7;

const TMDB_DECAY = 5;

const FALLBACK_GENRES = 0.5;

const FORM_GENRES = [16, 99] as const;

const FORM_MISMATCH = 0.5;

const RELATIVE_FLOOR = 0.5;

const FLOOR_RANK = 2;

function formMatch(a: readonly number[], b: readonly number[]): number {
  return FORM_GENRES.every((form) => a.includes(form) === b.includes(form))
    ? 1
    : FORM_MISMATCH;
}

const SEQUEL_MARK =
  /^(?:\d+|[ivx]+|part|chapter|movie|vol\.?|episode|the|a|an|of|and|in|on)$/;

const STEM_WORDS = 1;

function onePerSeries<T extends { title: string }>(films: readonly T[]): T[] {
  const stems = new Set<string>();
  return films.filter((film) => {
    const stem = seriesStem(film.title);
    if (!stem) return true;
    if (stems.has(stem)) return false;
    stems.add(stem);
    return true;
  });
}

export function seriesStem(title: string): string {
  const head = title.toLowerCase().split(/:| - | – /)[0] ?? "";
  return head
    .split(/\s+/)
    .filter((word) => word && !SEQUEL_MARK.test(word))
    .slice(0, STEM_WORDS)
    .join(" ");
}

function keywordFactor(name: string): number {
  const label = name.toLowerCase();
  if (PRODUCTION_FACTS.has(label)) return FACT_WEIGHT;
  return label.includes(", ") ? PLACE_WEIGHT : 1;
}

export function keywordWeight(
  keyword: MovieKeyword,
  total: number,
  corpus = SIMILAR.corpus,
): number {
  const films = Math.max(1, total);
  if (films > corpus * COMMON_SHARE) return 0;
  return Math.log(corpus / films) * keywordFactor(keyword.name);
}

const middle = (values: readonly number[]): number =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 1;

function themeWeights(
  source: SimilarSource,
  pages: readonly KeywordPage[],
): Map<number, number> {
  const weights = new Map<number, number>();
  for (const page of pages)
    weights.set(page.keyword.id, keywordWeight(page.keyword, page.total));
  const median = middle([...weights.values()].filter((w) => w > 0));
  for (const keyword of source.keywords)
    if (!weights.has(keyword.id))
      weights.set(keyword.id, median * keywordFactor(keyword.name));
  return weights;
}

function genreOverlap(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const set = new Set(a);
  const shared = b.filter((id) => set.has(id)).length;
  return shared / new Set([...a, ...b]).size;
}

interface Candidate {
  film: RankedFilm;
  seed: number;
  tmdb: number;
  tmdbRank: number;
}

export function gatherCandidates(
  source: SimilarSource,
  pages: readonly KeywordPage[],
  recommendations: readonly RankedFilm[],
  exclude: ReadonlySet<number>,
  pool = SIMILAR.pool,
): Candidate[] {
  const weights = themeWeights(source, pages);
  const median = middle([...weights.values()]);
  const candidates = new Map<number, Candidate>();
  const take = (film: RankedFilm) => {
    if (film.id === source.id || exclude.has(film.id) || !film.posterPath)
      return null;
    let candidate = candidates.get(film.id);
    if (!candidate) {
      candidate = { film, seed: 0, tmdb: 0, tmdbRank: Infinity };
      candidates.set(film.id, candidate);
    }
    return candidate;
  };
  for (const page of pages) {
    const weight = weights.get(page.keyword.id) ?? 0;
    if (weight === 0) continue;
    for (const film of page.results) {
      const candidate = take(film);
      if (candidate) candidate.seed += weight;
    }
  }
  recommendations.forEach((film, rank) => {
    const candidate = take(film);
    if (!candidate) return;
    candidate.tmdb = 1 / (1 + rank / TMDB_DECAY);
    candidate.tmdbRank = rank;
    candidate.seed += candidate.tmdb * median;
  });

  return [...candidates.values()]
    .filter(
      (c) =>
        source.genreIds.length === 0 ||
        genreOverlap(source.genreIds, c.film.genreIds) > 0,
    )
    .sort(bySeed)
    .slice(0, pool);
}

function bySeed(a: Candidate, b: Candidate): number {
  return (
    b.seed - a.seed ||
    b.film.voteCount - a.film.voteCount ||
    a.film.id - b.film.id
  );
}

function quality(film: RankedFilm): number {
  const known = Math.min(1, Math.log10(1 + film.voteCount) / QUALITY_VOTES);
  const liked = Math.min(1, (film.voteAverage ?? 0) / QUALITY_RATING);
  return QUALITY_FLOOR + (1 - QUALITY_FLOOR) * known * liked;
}

interface SimilarFilm extends RankedFilm {
  score: number;
  shared: string[];
}

function sharedThemes(
  keywords: readonly MovieKeyword[],
  weights: ReadonlyMap<number, number>,
) {
  return keywords
    .map((keyword) => ({ keyword, weight: weights.get(keyword.id) ?? 0 }))
    .filter((theme) => theme.weight > 0)
    .sort((a, b) => b.weight - a.weight);
}

function eraMatch(a: number | null, b: number | null): number {
  return a && b ? Math.exp(-Math.abs(b - a) / ERA_YEARS) : 0;
}

function similarity(
  source: SimilarSource,
  film: RankedFilm,
  themes: number,
  tmdb: number,
): number {
  const language =
    source.originalLanguage && film.originalLanguage === source.originalLanguage
      ? 1
      : 0;
  const genres =
    GENRE_FLOOR +
    (1 - GENRE_FLOOR) * genreOverlap(source.genreIds, film.genreIds);
  const raw =
    (WEIGHTS.keywords * themes +
      WEIGHTS.tmdb * tmdb +
      WEIGHTS.era * eraMatch(source.releaseYear, film.releaseYear) +
      WEIGHTS.language * language) *
    genres;
  return raw * quality(film) * formMatch(source.genreIds, film.genreIds);
}

function scoreCandidates(
  source: SimilarSource,
  pages: readonly KeywordPage[],
  candidates: readonly Candidate[],
  candidateKeywords: ReadonlyMap<number, readonly MovieKeyword[]>,
): SimilarFilm[] {
  const weights = themeWeights(source, pages);
  const total = [...weights.values()].reduce((sum, w) => sum + w, 0);
  const sourceSize = Math.max(1, source.keywords.length);

  return candidates.flatMap(({ film, tmdb }) => {
    const own = candidateKeywords.get(film.id) ?? [];
    const shared = sharedThemes(own, weights);
    if (shared.length < 2 && !(shared.length === 1 && tmdb > 0)) return [];

    const sharedWeight = shared.reduce((sum, theme) => sum + theme.weight, 0);
    const breadth = Math.max(1, Math.sqrt(own.length / sourceSize));
    const themes =
      total > 0
        ? Math.min(1, (KEYWORD_SCALE * sharedWeight) / total / breadth)
        : 0;
    return {
      ...film,
      score: similarity(source, film, themes, tmdb),
      shared: shared.map((theme) => theme.keyword.name),
    };
  });
}

function fallbackFilms(
  source: SimilarSource,
  candidates: readonly Candidate[],
  row: readonly SimilarFilm[],
): SimilarFilm[] {
  const taken = new Set(row.map((film) => film.id));
  return candidates
    .filter(
      (c) =>
        c.tmdb > 0 &&
        !taken.has(c.film.id) &&
        genreOverlap(source.genreIds, c.film.genreIds) >= FALLBACK_GENRES,
    )
    .sort((a, b) => a.tmdbRank - b.tmdbRank)
    .map((c) => ({ ...c.film, score: 0, shared: [] }));
}

export function rankSimilar(
  source: SimilarSource,
  pages: readonly KeywordPage[],
  candidates: readonly Candidate[],
  candidateKeywords: ReadonlyMap<number, readonly MovieKeyword[]>,
  limit = SIMILAR.limit,
): SimilarFilm[] {
  const scored = scoreCandidates(
    source,
    pages,
    candidates,
    candidateKeywords,
  ).sort(
    (a, b) => b.score - a.score || b.voteCount - a.voteCount || a.id - b.id,
  );
  const anchor = scored[Math.min(FLOOR_RANK, scored.length - 1)]?.score ?? 0;
  const floor = anchor * RELATIVE_FLOOR;
  const row = onePerSeries(scored.filter((film) => film.score >= floor)).slice(
    0,
    limit,
  );
  if (row.length >= SIMILAR.min) return row;
  return [...row, ...fallbackFilms(source, candidates, row)].slice(0, limit);
}

function probeKeywords(source: SimilarSource): MovieKeyword[] {
  return source.keywords.slice(0, SIMILAR.probe);
}

export interface CareerFilm {
  id: number;
  title: string;
  posterPath: string | null;
  releaseYear: number | null;
  voteAverage: number | null;
  voteCount: number;
}

const CAREER_PRIOR = Object.freeze({ votes: 200, rating: 6.5 });

const CAREER_MIN_SHARE = 0.03;

const CAREER_MIN_VOTES = 20;

function careerRating(film: CareerFilm): number {
  const votes = film.voteCount;
  return (
    (votes * (film.voteAverage ?? 0) +
      CAREER_PRIOR.votes * CAREER_PRIOR.rating) /
    (votes + CAREER_PRIOR.votes)
  );
}

export function rankCareerFilms(
  films: readonly CareerFilm[],
  exclude: ReadonlySet<number>,
  limit = SIMILAR.limit,
): CareerFilm[] {
  const most = films.reduce((max, film) => Math.max(max, film.voteCount), 0);
  const floor = Math.max(CAREER_MIN_VOTES, most * CAREER_MIN_SHARE);
  const unique = new Map<number, CareerFilm>();
  for (const film of films)
    if (film.posterPath && film.voteCount >= floor && !exclude.has(film.id))
      unique.set(film.id, film);
  return onePerSeries(
    [...unique.values()].sort(
      (a, b) =>
        careerRating(b) - careerRating(a) ||
        b.voteCount - a.voteCount ||
        a.id - b.id,
    ),
  ).slice(0, limit);
}

async function getFilmStats(tmdbId: number): Promise<FilmStats | null> {
  try {
    const { db } = await getViewerSession();
    const [data] = await db
      .select({
        average: filmStats.ratingAverage,
        liked: filmStats.likedCount,
        listed: filmStats.listedCount,
        rated: filmStats.ratingsCount,
        ratings: filmStats.ratings,
        reviews: filmStats.reviewsCount,
        watched: filmStats.watchedCount,
        watchlist: filmStats.watchlistCount,
      })
      .from(filmStats)
      .where(eq(filmStats.tmdbId, tmdbId))
      .limit(1);
    return data ? { ...data, rated: data.rated ?? 0 } : null;
  } catch (error) {
    report("Film stats read", error);
    return null;
  }
}

const NEIGHBOUR_DIRECTORS = 2;

const CAREER_ROW_MIN = 2;

const STAR_BILLING = 3;

export interface CareerRow {
  names: string[];
  films: CareerFilm[];
}

interface MovieNeighbours {
  director: CareerRow | null;
  star: CareerRow | null;
  similar: SimilarFilm[];
}

const NO_NEIGHBOURS: MovieNeighbours = {
  director: null,
  similar: [],
  star: null,
};

async function getCollectionIds(movie: MovieDetails): Promise<Set<number>> {
  if (!movie.collection) return new Set();
  const result = await getCollection(movie.collection.id);
  return new Set(
    result.success ? result.data.parts.map((part) => part.id) : [],
  );
}

async function getDirectorFilms(movie: MovieDetails): Promise<CareerRow> {
  const directors = getDirectors(movie).slice(0, NEIGHBOUR_DIRECTORS);
  const people = await Promise.all(
    directors.map((director) => getPersonDetails(director.id)),
  );
  return {
    names: directors.map((director) => director.name),
    films: people.flatMap((result) =>
      result.success
        ? result.data.credits.crew.filter((credit) => credit.job === "Director")
        : [],
    ),
  };
}

async function getStarFilms(movie: MovieDetails): Promise<CareerRow | null> {
  const directors = new Set(getDirectors(movie).map((person) => person.id));
  const lead = [...movie.credits.cast]
    .sort((a, b) => a.order - b.order)
    .find((member) => !directors.has(member.id));
  if (!lead) return null;
  const result = await getPersonDetails(lead.id);
  if (!result.success) return null;
  return {
    names: [lead.name],
    films: result.data.credits.cast.filter(
      (credit) => credit.order <= STAR_BILLING,
    ),
  };
}

export function claimCareerRow(
  row: CareerRow | null,
  shown: Set<number>,
): CareerRow | null {
  if (!row) return null;
  const films = rankCareerFilms(row.films, shown);
  if (films.length < CAREER_ROW_MIN) return null;
  for (const film of films) shown.add(film.id);
  return { names: row.names, films };
}

function similarSource(movie: MovieDetails): SimilarSource {
  return {
    genreIds: movie.genres.map((genre) => genre.id),
    id: movie.id,
    keywords: movie.keywords,
    originalLanguage: movie.originalLanguage,
    releaseYear: movie.releaseYear,
  };
}

async function getKeywordPages(source: SimilarSource): Promise<KeywordPage[]> {
  const pages = await Promise.all(
    probeKeywords(source).map(async (keyword) => {
      const result = await discoverMovies({
        keyword: keyword.id,
        sort: "vote_count.desc",
      });
      return result.success
        ? {
            keyword,
            results: result.data.results,
            total: result.data.totalResults,
          }
        : null;
    }),
  );
  return pages.filter((page) => page !== null);
}

async function getSimilar(
  movie: MovieDetails,
  source: SimilarSource,
  pages: readonly KeywordPage[],
  exclude: ReadonlySet<number>,
): Promise<SimilarFilm[]> {
  const candidates = gatherCandidates(
    source,
    pages,
    await onlyFeatures(movie.recommendations),
    exclude,
  );
  const keywords = await Promise.all(
    candidates.map(async ({ film }) => {
      const result = await getMovieKeywords(film.id);
      return [film.id, result.success ? result.data : []] as const;
    }),
  );
  return rankSimilar(
    source,
    pages,
    candidates,
    new Map<number, readonly MovieKeyword[]>(keywords),
  );
}

async function getMovieNeighbours(
  movie: MovieDetails,
): Promise<MovieNeighbours> {
  try {
    const source = similarSource(movie);
    const [collection, pages, directors, lead] = await Promise.all([
      getCollectionIds(movie),
      getKeywordPages(source),
      getDirectorFilms(movie),
      getStarFilms(movie),
    ]);
    const shown = new Set([movie.id, ...collection]);
    const director = claimCareerRow(directors, shown);
    const star = claimCareerRow(lead, shown);
    return {
      director,
      similar: await getSimilar(movie, source, pages, shown),
      star,
    };
  } catch (error) {
    report("Movie neighbours read", error);
    return NO_NEIGHBOURS;
  }
}

export const getCollection = perRequest(
  async (id: number, language: string = TMDB_DEFAULT_LANGUAGE) => {
    if (!isTmdbId(id)) {
      return err(
        tmdbErrors.invalidRequest("Collection id must be a positive integer"),
      );
    }
    const languageError = checkLanguage(language);
    if (languageError) return err(languageError);
    const found = await getTmdbTransport().request({
      path: `/collection/${id}`,
      query: { language },
      schema: collectionDetailsSchema,
      revalidate: TMDB_REVALIDATE.movie,
    });
    if (!found.success) return found;
    const parts = await onlyFeatures(found.data.parts);
    return { ...found, data: { ...found.data, parts } };
  },
);

type WatchProvidersResult = ActionResult<{
  regions: Record<string, RegionProviders>;
}>;

type Provider = {
  displayPriority: number;
  logoPath: string | null;
  name: string;
  providerId: number;
};

const REGION_CODE_PATTERN = /^[A-Z]{2}$/;

const sanitizeProviderLink = (value: string | null | undefined) =>
  typeof value === "string" && value.startsWith("https://www.themoviedb.org/")
    ? value
    : null;

const providerEntries = (
  ...groups: readonly (readonly Provider[])[]
): ProviderEntry[] => {
  const sorted = groups
    .flat()
    .sort((a, b) => a.displayPriority - b.displayPriority);
  return uniqueBy(sorted, (p) => p.providerId).map((p) => ({
    id: p.providerId,
    logoPath: p.logoPath,
    name: p.name,
  }));
};

type RegionalSource = Record<
  string,
  {
    ads: readonly Provider[];
    buy: readonly Provider[];
    flatrate: readonly Provider[];
    free: readonly Provider[];
    link: string | null;
    rent: readonly Provider[];
  }
>;

function toRegions(source: RegionalSource): Record<string, RegionProviders> {
  const regions: Record<string, RegionProviders> = {};
  for (const [code, value] of Object.entries(source)) {
    if (!REGION_CODE_PATTERN.test(code)) continue;
    const region: RegionProviders = {
      buy: providerEntries(value.buy),
      free: providerEntries(value.free, value.ads),
      link: sanitizeProviderLink(value.link),
      rent: providerEntries(value.rent),
      stream: providerEntries(value.flatrate),
    };
    const offers = [region.buy, region.free, region.rent, region.stream];
    if (offers.some((entries) => entries.length > 0)) regions[code] = region;
  }
  return regions;
}

function watchProvidersAction(
  name: string,
  subject: "movie" | "series",
  load: (
    tmdbId: number,
  ) => Promise<
    | { success: true; data: { watchProviders: RegionalSource } }
    | { success: false }
  >,
) {
  return action(
    {
      fallback: "Couldn't load where to watch. Please try again",
      input: [TMDB_ID],
      name,
    },
    async ([tmdbId]): Promise<WatchProvidersResult> => {
      const result = await load(tmdbId);
      if (!result.success)
        return fail(`Couldn't load this ${subject}. Please try again`);
      return ok({ regions: toRegions(result.data.watchProviders) });
    },
  );
}

const getWatchProvidersAction = watchProvidersAction(
  "WatchProviders read",
  "movie",
  (tmdbId) => getMovieDetails(tmdbId),
);

const getSeriesWatchProvidersAction = watchProvidersAction(
  "SeriesWatchProviders read",
  "series",
  (tmdbId) => getSeriesDetails(tmdbId),
);

export const actions = {
  getWatchProvidersAction,
  getSeriesWatchProvidersAction,
};

export const reads = {
  getCollection,
  getFilmStats,
  async getMovieNeighbours(id: number) {
    const movie = await getMovieDetails(id);
    return movie.success ? getMovieNeighbours(movie.data) : NO_NEIGHBOURS;
  },
};
