import { report, UserError } from "@omerdlw/core/utils";
import type {
  MovieImages,
  PersonDetails,
  SeriesDetails,
} from "@guffin/shared/lib/tmdb";
import {
  getSeasonCounts,
  getSeasonDetails,
  getSeriesImages,
  getSeriesDetails,
} from "#lib/tmdb";
import {
  getGalleryImages,
  getPosterImages,
  pathsOf,
} from "@guffin/shared/features/detail/model";
import { getPersonDetails } from "#features/person";
import { getSeriesTitleReviewStats } from "#features/reviews";
import { getViewerSession } from "#lib/auth";
import type { SeriesStats } from "@guffin/shared/features/series/model";
import {
  type CareerFilm,
  type CareerRow,
  claimCareerRow,
} from "#features/movie";

const NEIGHBOUR_CREATORS = 2;

const LEAD_MIN_EPISODES = 5;

interface SeriesRow extends CareerRow {
  seasons: Readonly<Record<number, number>>;
}

interface SeriesNeighbours {
  creator: SeriesRow | null;
  star: SeriesRow | null;
}

const NONE: SeriesNeighbours = { creator: null, star: null };

const careerOf = (credit: {
  firstAirYear: number | null;
  id: number;
  posterPath: string | null;
  title: string;
  voteAverage: number;
  voteCount: number;
}): CareerFilm => ({
  id: credit.id,
  posterPath: credit.posterPath,
  releaseYear: credit.firstAirYear,
  title: credit.title,
  voteAverage: credit.voteAverage,
  voteCount: credit.voteCount,
});

function createdBy(person: PersonDetails): CareerFilm[] {
  return person.seriesCredits.crew
    .filter((credit) => credit.job === "Creator")
    .map(careerOf);
}

function starredIn(person: PersonDetails): CareerFilm[] {
  return person.seriesCredits.cast
    .filter((credit) => credit.episodes >= LEAD_MIN_EPISODES)
    .map(careerOf);
}

async function seriesRow(
  row: CareerRow,
  shown: Set<number>,
): Promise<SeriesRow | null> {
  const claimed = claimCareerRow(row, shown);
  if (!claimed) return null;
  const ids = claimed.films.map((film) => film.id);
  return { ...claimed, seasons: await getSeasonCounts(ids) };
}

async function getSeriesNeighbours(
  series: SeriesDetails,
): Promise<SeriesNeighbours> {
  try {
    const creators = series.creators.slice(0, NEIGHBOUR_CREATORS);
    const lead = [...series.credits.cast].sort((a, b) => a.order - b.order)[0];
    const [creatorPeople, leadPerson] = await Promise.all([
      Promise.all(creators.map((creator) => getPersonDetails(creator.id))),
      lead ? getPersonDetails(lead.id) : null,
    ]);

    const shown = new Set([
      series.id,
      ...series.recommendations.map((entry) => entry.id),
    ]);
    const creator = await seriesRow(
      {
        names: creators.map((entry) => entry.name),
        films: creatorPeople.flatMap((result) =>
          result.success ? createdBy(result.data) : [],
        ),
      },
      shown,
    );
    const star =
      lead && leadPerson?.success
        ? await seriesRow(
            { names: [lead.name], films: starredIn(leadPerson.data) },
            shown,
          )
        : null;
    return { creator, star };
  } catch (error) {
    report("Series neighbours read", error);
    return NONE;
  }
}

const GALLERY_SEASON_LIMIT = 40;

const GALLERY_STILL_LIMIT = 600;

export interface SeriesGallery {
  backdrops: string[];
  posters: string[];
}

const merge = (...lists: readonly (readonly string[])[]): string[] => [
  ...new Set(lists.flat()),
];

async function getSeasons(series: SeriesDetails) {
  const results = await Promise.all(
    series.seasons
      .slice(0, GALLERY_SEASON_LIMIT)
      .map((season) =>
        getSeasonDetails(series.id, season.number).catch(() => null),
      ),
  );
  return results.flatMap((result) => (result?.success ? [result.data] : []));
}

async function getArtwork(series: SeriesDetails): Promise<MovieImages> {
  const images = await getSeriesImages(series.id).catch(() => null);
  return images?.success &&
    images.data.backdrops.length + images.data.posters.length
    ? images.data
    : series.images;
}

async function getSeriesGallery(series: SeriesDetails): Promise<SeriesGallery> {
  const [artwork, seasons] = await Promise.all([
    getArtwork(series),
    getSeasons(series),
  ]);
  const stills = seasons.flatMap((season) =>
    season.episodes.flatMap((episode) => episode.stillPath || []),
  );
  const seasonPosters = series.seasons.flatMap(
    (season) => season.posterPath || [],
  );

  return {
    backdrops: merge(pathsOf(getGalleryImages(artwork)), stills).slice(
      0,
      GALLERY_STILL_LIMIT,
    ),
    posters: merge(pathsOf(getPosterImages(artwork)), seasonPosters),
  };
}

async function getSeriesStats(tmdbId: number): Promise<SeriesStats | null> {
  try {
    const session = await getViewerSession();
    const [[row], { average, rated }] = await Promise.all([
      session.call("get_series_stats", { p_tmdb_id: tmdbId }),
      getSeriesTitleReviewStats({ session, tmdbId }),
    ]);
    return row
      ? {
          average,
          liked: Number(row.liked),
          listed: Number(row.listed),
          rated,
          watched: Number(row.watched),
        }
      : null;
  } catch (error) {
    report("Series stats read", error);
    return null;
  }
}

async function seriesOf(id: number) {
  const series = await getSeriesDetails(id);
  if (!series.success) throw new UserError("That series is unavailable", 502);
  return series.data;
}

export const reads = {
  getSeriesStats,
  async getSeriesNeighbours(id: number) {
    return getSeriesNeighbours(await seriesOf(id));
  },
  async getSeriesGallery(id: number) {
    return getSeriesGallery(await seriesOf(id));
  },
};
