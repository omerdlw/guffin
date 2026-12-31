import {
  discoverMovies,
  discoverSeries,
  getSeasonCounts,
  getTmdbTransport,
  type SeriesDiscoverOptions,
  isTmdbId,
  tmdbErrors,
} from "#lib/tmdb";
import {
  COMPANY_DEFAULT_SORT,
  companyFilmOf,
  type CompanyPage,
  type CompanyScope,
  companySeriesOf,
  type CompanyShelf,
  type CompanyShelfKey,
  type CompanyShelves,
  type CompanySort,
  COMPANY_SCOPES,
  COMPANY_SORTS,
} from "@guffin/shared/features/company/model";
import { perRequest } from "#lib/request";
import { err } from "@omerdlw/core/result";
import {
  companyDetailsSchema,
  networkDetailsSchema,
} from "@guffin/shared/lib/tmdb.schemas";
import { TMDB_REVALIDATE } from "@guffin/shared/lib/tmdb";
import { DAY_MS } from "@guffin/shared/lib/format";
import { z } from "zod";
import { action, TMDB_ID } from "#lib/action";
import { type ActionResult, fail, ok } from "@guffin/shared/lib/result";

const COMPANY_MAX_PAGE = 500;

const SHELF_MIN_FILMS = 4;

const CLASSIC_AGE = 30;

const SERIES_SORT: Record<CompanySort, SeriesDiscoverOptions["sort"]> = {
  "popularity.desc": "popularity.desc",
  "primary_release_date.asc": "first_air_date.asc",
  "primary_release_date.desc": "first_air_date.desc",
};

const ownerFilter = (scope: CompanyScope, id: number) =>
  scope === "network" ? { network: id } : { company: id };

const toCompanyPage = (
  films: CompanyPage["films"],
  data: { page: number; totalPages: number; totalResults: number },
): CompanyPage => ({
  films,
  page: data.page,
  totalPages: Math.min(data.totalPages, COMPANY_MAX_PAGE),
  totalResults: data.totalResults,
});

async function findMovies(options: DiscoverOptions) {
  const result = await discoverMovies(options);
  if (!result.success) return null;
  return toCompanyPage(result.data.results.map(companyFilmOf), result.data);
}

async function findSeries(options: SeriesDiscoverOptions) {
  const result = await discoverSeries(options);
  if (!result.success) return null;
  const { results } = result.data;
  const seasons = await getSeasonCounts(results.map((show) => show.id));
  return toCompanyPage(
    results.map((show) => companySeriesOf(show, seasons[show.id] ?? null)),
    result.data,
  );
}

async function readCompanyFilms(
  company: number,
  page: number,
  sort: CompanySort,
  scope: CompanyScope = "films",
): Promise<CompanyPage | null> {
  if (scope === "films") return findMovies({ company, page, sort });
  return findSeries({
    ...ownerFilter(scope, company),
    page,
    sort: SERIES_SORT[sort],
  });
}

const EMPTY: CompanyPage = {
  films: [],
  page: 1,
  totalPages: 0,
  totalResults: 0,
};

type DiscoverOptions = NonNullable<Parameters<typeof discoverMovies>[0]>;

const day = (date: Date) => date.toISOString().slice(0, 10);

type FilmShelfKey = Exclude<CompanyShelfKey, "series">;

type ShelfOptions = Pick<DiscoverOptions, "from" | "minVotes" | "to"> & {
  sort: "popularity.desc" | "vote_average.desc" | "vote_count.desc";
};

function shelfQueries(
  popularVotes: number,
): Record<FilmShelfKey, { options: ShelfOptions; title: string }> {
  const today = new Date();
  const tomorrow = new Date(today.getTime() + DAY_MS);
  return {
    popular: {
      options: { minVotes: popularVotes, sort: "popularity.desc" },
      title: "Most popular",
    },
    rated: {
      options: { minVotes: 300, sort: "vote_average.desc" },
      title: "Highest rated",
    },
    upcoming: {
      options: { from: day(tomorrow), minVotes: 0, sort: "popularity.desc" },
      title: "Coming soon",
    },
    classics: {
      options: {
        minVotes: 50,
        sort: "vote_count.desc",
        to: `${today.getUTCFullYear() - CLASSIC_AGE}-12-31`,
      },
      title: "Classics",
    },
  };
}

const SHELF_ORDER: readonly FilmShelfKey[] = [
  "popular",
  "upcoming",
  "rated",
  "classics",
];

async function readShelves(
  popularVotes: number,
  find: (options: ShelfOptions) => Promise<CompanyPage | null>,
): Promise<CompanyShelf[]> {
  const queries = shelfQueries(popularVotes);
  const shelves = await Promise.all(
    SHELF_ORDER.map(async (key): Promise<CompanyShelf | null> => {
      const { options, title } = queries[key];
      const films = (await find(options))?.films ?? [];
      return films.length >= SHELF_MIN_FILMS ? { films, key, title } : null;
    }),
  );
  return shelves.filter((shelf): shelf is CompanyShelf => shelf !== null);
}

const readSeriesShelves = (scope: CompanyScope, id: number) =>
  readShelves(100, (options) =>
    findSeries({ ...options, ...ownerFilter(scope, id) }),
  );

const popularShelf = (shelves: CompanyShelf[]) =>
  shelves.find((shelf) => shelf.key === "popular");

const backdropOf = (shelf: CompanyShelf | undefined) =>
  shelf?.films.find((film) => film.backdropPath)?.backdropPath;

function firstYear<T>(
  result: { success: true; data: { results: T[] } } | { success: false },
  yearOf: (title: T) => number | null,
): number | null {
  if (!result.success) return null;
  for (const title of result.data.results) {
    const year = yearOf(title);
    if (year !== null) return year;
  }
  return null;
}

async function readNetworkShelves(network: number): Promise<CompanyShelves> {
  const [shelves, catalogue, oldest] = await Promise.all([
    readSeriesShelves("network", network),
    findSeries({ network, sort: SERIES_SORT[COMPANY_DEFAULT_SORT] }),
    discoverSeries({ network, sort: "first_air_date.asc" }),
  ]);

  return {
    backdrop: backdropOf(popularShelf(shelves)) ?? null,
    catalogue: catalogue ?? EMPTY,
    scopes: ["network"],
    seriesTotal: catalogue?.totalResults ?? 0,
    shelves,
    since: firstYear(oldest, (show) => show.firstAirYear),
  };
}

async function readStudioShelves(company: number): Promise<CompanyShelves> {
  const [shelves, films, oldestFilm, seriesShelves, series, oldestSeries] =
    await Promise.all([
      readShelves(300, (options) => findMovies({ ...options, company })),
      readCompanyFilms(company, 1, COMPANY_DEFAULT_SORT),
      discoverMovies({ company, sort: "primary_release_date.asc" }),
      readSeriesShelves("series", company),
      findSeries({ company, sort: SERIES_SORT[COMPANY_DEFAULT_SORT] }),
      discoverSeries({ company, sort: "first_air_date.asc" }),
    ]);

  const seriesTotal = series?.totalResults ?? 0;
  const scopes: CompanyScope[] = [];
  if ((films?.totalResults ?? 0) > 0 || seriesTotal === 0) scopes.push("films");
  if (seriesTotal > 0) scopes.push("series");

  const popularSeries = popularShelf(seriesShelves);
  const years = [
    firstYear(oldestFilm, (film) => film.releaseYear),
    firstYear(oldestSeries, (show) => show.firstAirYear),
  ].filter((year) => year !== null);

  return {
    backdrop:
      backdropOf(popularShelf(shelves)) ?? backdropOf(popularSeries) ?? null,
    catalogue: (scopes[0] === "series" ? series : films) ?? EMPTY,
    scopes,
    seriesTotal,
    shelves: popularSeries
      ? [...shelves, { ...popularSeries, key: "series", title: "Series" }]
      : shelves,
    since: years.length > 0 ? Math.min(...years) : null,
  };
}

const readCompanyShelves = (
  company: number,
  owner: "company" | "network" = "company",
): Promise<CompanyShelves> =>
  owner === "network"
    ? readNetworkShelves(company)
    : readStudioShelves(company);

const detailsReader = <T>(
  label: "Company" | "Network",
  schema: z.ZodType<T, unknown>,
) =>
  perRequest(async (id: number) => {
    if (!isTmdbId(id)) {
      return err(
        tmdbErrors.invalidRequest(`${label} id must be a positive integer`),
      );
    }
    return getTmdbTransport().request({
      path: `/${label.toLowerCase()}/${id}`,
      schema,
      revalidate: TMDB_REVALIDATE.company,
    });
  });

const getCompany = detailsReader("Company", companyDetailsSchema);

const getNetwork = detailsReader("Network", networkDetailsSchema);

const FILMS_FAILED = "Couldn't load these movies. Please try again";

const getCompanyFilmsAction = action(
  {
    fallback: FILMS_FAILED,
    input: [
      TMDB_ID,
      z.int().min(1).max(COMPANY_MAX_PAGE),
      z.enum(COMPANY_SORTS.map((sort) => sort.key)),
      z.enum(COMPANY_SCOPES),
    ],
    name: "Company films read",
  },
  async ([company, page, sort, scope]): Promise<
    ActionResult<{ films: CompanyPage }>
  > => {
    const films = await readCompanyFilms(company, page, sort, scope);
    return films ? ok({ films }) : fail(FILMS_FAILED);
  },
);

export const actions = {
  getCompanyFilmsAction,
};

export const reads = {
  getCompany,
  getNetwork,
  readCompanyShelves,
};
