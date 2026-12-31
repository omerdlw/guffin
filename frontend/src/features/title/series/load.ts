import { mainNetwork, mainStudio } from "@guffin/shared/features/detail/makers";
import {
  detailSwatch,
  FEATURED_PEOPLE,
  pickEntryBackdrop,
  tagsOf,
  toPersonEntries,
} from "@guffin/shared/features/detail/model";
import type { MovieReviewSort } from "@guffin/shared/features/reviews/model";
import {
  describeSeriesStats,
  seriesCertification,
  seriesDescription,
} from "@guffin/shared/features/series/model";
import { companyHref, networkHref, SITE } from "@guffin/shared/lib/site";
import {
  type SeasonDetails,
  type SeriesDetails,
  tmdbImageUrl,
} from "@guffin/shared/lib/tmdb";
import { getPopularLists } from "@/features/lists/queries";
import { getPeopleKnownFor } from "@/features/person/queries";
import { dataOf, dataOrNull } from "@/lib/errors";
import { shareHead } from "@/lib/head";
import {
  getAmbientPalette,
  getBackdropFocus,
  getLogoInk,
  getOutsideRatings,
  getSeasonCounts,
  getSeasonDetails,
  getSeriesAwards,
  getSeriesDetails,
  getTitleLogo,
} from "@/server/services";
import { RAIL_LIMIT, type SeasonFrames } from "./page.model";
import {
  getSeriesGallery,
  getSeriesNeighbours,
  getSeriesStats,
} from "./queries";

type Season = SeriesDetails["seasons"][number];

const today = () => new Date().toISOString().slice(0, 10);

const isAired = (episode: { airDate: string | null; number: number }) =>
  episode.number >= 1 && episode.airDate !== null && episode.airDate <= today();

function bestStill(season: SeasonDetails): string | null {
  const [best] = season.episodes
    .filter((episode) => episode.stillPath)
    .sort((a, b) => b.voteAverage - a.voteAverage || a.number - b.number);
  return best?.stillPath ?? null;
}

const lastAired = (season: SeasonDetails): number =>
  season.episodes
    .filter(isAired)
    .reduce((last, episode) => Math.max(last, episode.number), 0);

async function framesOf(
  seriesId: number,
  seasons: readonly Season[],
): Promise<SeasonFrames> {
  const found = await Promise.all(
    seasons.slice(0, RAIL_LIMIT).map(async ({ number }) => ({
      number,
      season: await getSeasonDetails(seriesId, number).then(
        dataOrNull,
        () => null,
      ),
    })),
  );
  return {
    aired: Object.fromEntries(
      found.map(({ number, season }) => [
        number,
        season ? lastAired(season) : 0,
      ]),
    ),
    stills: Object.fromEntries(
      found.map(({ number, season }) => [
        number,
        season ? bestStill(season) : null,
      ]),
    ),
  };
}

async function neighboursOf(series: SeriesDetails) {
  const similar = series.recommendations.filter((entry) => entry.posterPath);
  const [{ creator, star }, counts] = await Promise.all([
    getSeriesNeighbours(series.id),
    getSeasonCounts(similar.map((entry) => entry.id)),
  ]);
  return { counts, creator, similar, star };
}

const paletteOf = (series: SeriesDetails) =>
  getAmbientPalette(detailSwatch(series.backdropPath, series.posterPath));

const withBackdrop = (series: SeriesDetails): SeriesDetails => ({
  ...series,
  backdropPath: pickEntryBackdrop(series),
});

const hasAired = (series: SeriesDetails): boolean =>
  series.firstAirDate !== null && series.firstAirDate <= today();

const titleWithYear = ({ firstAirYear, title }: SeriesDetails): string =>
  firstAirYear ? `${title} (${firstAirYear})` : title;

function shownOf(series: SeriesDetails) {
  const {
    contentRatings: _contentRatings,
    credits: _credits,
    images: _images,
    keywords: _keywords,
    recommendations: _recommendations,
    watchProviders,
    ...shown
  } = series;
  return {
    hasAired: hasAired(series),
    hasProviders: Object.keys(watchProviders).length > 0,
    series: shown,
  };
}

function makerOf(series: SeriesDetails) {
  const network = mainNetwork(series.networks);
  const known = network ?? mainStudio(series.productionCompanies);
  return (
    known && {
      href: (network ? networkHref : companyHref)(known.id),
      label: network ? ("Network" as const) : ("Studio" as const),
      logoPath: known.logoPath,
      name: known.name,
    }
  );
}

export async function loadSeries(id: number) {
  const series = withBackdrop(
    dataOf(await getSeriesDetails(id), `Series ${id}`),
  );
  const [palette, focus, gallery, logo, stats] = await Promise.all([
    paletteOf(series),
    getBackdropFocus(series.backdropPath),
    getSeriesGallery(id),
    getTitleLogo(series.images.logos),
    getSeriesStats(id),
  ]);
  const { cast, crew } = toPersonEntries(series);
  const maker = makerOf(series);

  return {
    ...shownOf(series),
    awards: getSeriesAwards(id).then(dataOrNull),
    cast,
    certificate: seriesCertification(series),
    crew,
    description: describeSeriesStats(stats, seriesDescription(series)),
    focus,
    frames: framesOf(id, series.seasons),
    gallery,
    head: shareHead({
      description: series.overview ?? `${series.title} on ${SITE.name}`,
      image: tmdbImageUrl("poster", series.posterPath, "w500"),
      title: titleWithYear(series),
      type: "video.tv_show",
    }),
    ink: getLogoInk(maker?.logoPath ?? null),
    knownFor: getPeopleKnownFor(
      {
        cast: cast.slice(0, FEATURED_PEOPLE),
        crew: crew.slice(0, FEATURED_PEOPLE),
      },
      id,
      "series",
    ),
    logo,
    maker,
    neighbours: neighboursOf(series),
    outside: hasAired(series)
      ? getOutsideRatings(
          id,
          series.lastAirDate ?? series.firstAirDate,
          "series",
        )
      : null,
    palette,
    popularLists: getPopularLists("series", id),
    stats,
    tags: tagsOf(series.keywords),
  };
}

export async function loadSeriesReviews(id: number, sort: MovieReviewSort) {
  const series = withBackdrop(
    dataOf(await getSeriesDetails(id), `Series ${id}`),
  );
  const [palette, focus, logo, stats] = await Promise.all([
    paletteOf(series),
    getBackdropFocus(series.backdropPath),
    getTitleLogo(series.images.logos),
    getSeriesStats(id),
  ]);

  return {
    ...shownOf(series),
    description: describeSeriesStats(stats, seriesDescription(series)),
    focus,
    head: shareHead({
      description: `What members of ${SITE.name} wrote about ${series.title}`,
      image: tmdbImageUrl("poster", series.posterPath, "w500"),
      title: `Reviews of ${titleWithYear(series)}`,
      type: "video.tv_show",
    }),
    logo,
    palette,
    sort,
  };
}

export async function loadSeason(id: number, number: number) {
  const name = `Season ${number} of series ${id}`;
  const [found, foundSeason] = await Promise.all([
    getSeriesDetails(id),
    getSeasonDetails(id, number),
  ]);
  const series = withBackdrop(dataOf(found, name));
  const season = dataOf(foundSeason, name);
  const [palette, focus, logo] = await Promise.all([
    paletteOf(series),
    getBackdropFocus(series.backdropPath),
    getTitleLogo(series.images.logos),
  ]);

  return {
    ...shownOf(series),
    aired: season.episodes
      .filter(isAired)
      .map((episode) => episode.number)
      .sort((a, b) => a - b),
    focus,
    head: shareHead({
      description:
        season.overview ?? series.overview ?? `${series.title} on ${SITE.name}`,
      image: tmdbImageUrl(
        "poster",
        season.posterPath ?? series.posterPath,
        "w500",
      ),
      title: `${series.title} · ${season.name}`,
      type: "video.tv_show",
    }),
    logo,
    palette,
    season,
  };
}

export type SeriesPage = Awaited<ReturnType<typeof loadSeries>>;

export type SeriesReviewsPage = Awaited<ReturnType<typeof loadSeriesReviews>>;

export type SeasonPage = Awaited<ReturnType<typeof loadSeason>>;
