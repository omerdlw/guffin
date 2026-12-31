import { mainStudio } from "@guffin/shared/features/detail/makers";
import {
  detailSwatch,
  getGalleryImages,
  getPosterImages,
  pathsOf,
  pickEntryBackdrop,
  tagsOf,
  toPersonEntries,
} from "@guffin/shared/features/detail/model";
import {
  getDirectors,
  movieTitleWithYear,
} from "@guffin/shared/features/movie/model";
import type { MovieReviewSort } from "@guffin/shared/features/reviews/model";
import { compact, uniqueById } from "@guffin/shared/lib/array";
import { companyHref, SITE } from "@guffin/shared/lib/site";
import { type MovieDetails, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { getPopularLists } from "@/features/lists/queries";
import { getPeopleKnownFor } from "@/features/person/queries";
import { dataOf, dataOrNull } from "@/lib/errors";
import { shareHead } from "@/lib/head";
import {
  getAmbientPalette,
  getBackdropFocus,
  getFilmLogos,
  getLogoInk,
  getMovieAwards,
  getMovieDetails,
  getMovieImages,
  getOutsideRatings,
  getTitleLogo,
} from "@/server/services";
import { getCollection, getFilmStats, getMovieNeighbours } from "./queries";

const CERTIFICATION_REGION = "US";

const RELEASE_TYPE_PRIORITY = [3, 2, 4, 5, 6, 1];

const WRITER_LIMIT = 10;

const WRITING_JOBS: ReadonlySet<string> = new Set([
  "Screenplay",
  "Writer",
  "Story",
  "Novel",
  "Author",
]);

function getWriters(movie: MovieDetails) {
  return uniqueById(
    movie.credits.crew.filter(
      (c) => c.department === "Writing" && c.job && WRITING_JOBS.has(c.job),
    ),
  ).slice(0, WRITER_LIMIT);
}

function getCertification(movie: MovieDetails): string | null {
  const releases =
    movie.releaseDates.find((r) => r.region === CERTIFICATION_REGION)
      ?.releases ?? [];
  const rank = (type: number) => {
    const index = RELEASE_TYPE_PRIORITY.indexOf(type);
    return index === -1 ? RELEASE_TYPE_PRIORITY.length : index;
  };
  return (
    [...releases]
      .filter((r) => r.certification)
      .sort((a, b) => rank(a.type) - rank(b.type))[0]?.certification ?? null
  );
}

function isReleased(movie: MovieDetails, now = new Date()): boolean {
  if (movie.status !== "Released" && movie.status !== "Unknown") return false;
  if (!movie.releaseDate) return movie.status === "Released";
  return new Date(movie.releaseDate) <= now;
}

async function getOpening(id: number) {
  const details = dataOrNull(await getMovieDetails(id));
  const path = details && pickEntryBackdrop(details);
  if (!path) return null;
  const [focus, palette] = await Promise.all([
    getBackdropFocus(path),
    getAmbientPalette(detailSwatch(path, details.posterPath)),
  ]);
  return { focus, palette, path };
}

async function getCollectionSteps(collectionId: number, movieId: number) {
  const parts = dataOrNull(await getCollection(collectionId))?.parts ?? [];
  const at = parts.findIndex((part) => part.id === movieId);
  const beside = (step: number) => (at === -1 ? undefined : parts[at + step]);
  const previous = beside(-1);
  const next = beside(1);
  const logos = getFilmLogos(compact([previous?.id, next?.id]));
  const toStep = async (part: typeof previous) =>
    part
      ? {
          id: part.id,
          logo: (await logos)[part.id] ?? null,
          picture: await getOpening(part.id),
          title: part.title,
        }
      : null;
  const [before, after] = await Promise.all([toStep(previous), toStep(next)]);
  return { next: after, previous: before };
}

async function readMovie(id: number) {
  const details = getMovieDetails(id).then((outcome) => {
    const data = dataOf(outcome, `Movie ${id}`);
    return { ...data, backdropPath: pickEntryBackdrop(data) };
  });
  const [movie, palette, focus, logo, stats] = await Promise.all([
    details,
    details.then(({ backdropPath, posterPath }) =>
      getAmbientPalette(detailSwatch(backdropPath, posterPath)),
    ),
    details.then(({ backdropPath }) => getBackdropFocus(backdropPath)),
    details.then(({ images }) => getTitleLogo(images.logos)),
    getFilmStats(id),
  ]);
  const {
    credits: _credits,
    images: _images,
    keywords: _keywords,
    recommendations: _recommendations,
    releaseDates: _releaseDates,
    watchProviders,
    ...shown
  } = movie;
  return {
    details: movie,
    page: {
      focus,
      hasProviders: Object.keys(watchProviders).length > 0,
      logo,
      movie: shown,
      palette,
      stats,
    },
  };
}

export async function loadMovie(id: number) {
  const [{ details, page }, pictures] = await Promise.all([
    readMovie(id),
    getMovieImages(id),
  ]);
  const images = dataOrNull(pictures) ?? details.images;
  const { cast, crew } = toPersonEntries(details);
  const released = isReleased(details);
  const studio = mainStudio(details.productionCompanies);

  return {
    ...page,
    awards: getMovieAwards(id).then(dataOrNull),
    cast,
    certificate: getCertification(details),
    collection: details.collection
      ? getCollectionSteps(details.collection.id, id)
      : null,
    crew,
    directors: getDirectors(details),
    gallery: {
      backdrops: pathsOf(getGalleryImages(images)),
      posters: pathsOf(getPosterImages(images)),
    },
    head: shareHead({
      description: details.overview ?? `${details.title} on ${SITE.name}`,
      image: tmdbImageUrl("poster", details.posterPath, "w500"),
      title: movieTitleWithYear(details),
      type: "video.movie",
    }),
    ink: getLogoInk(studio?.logoPath ?? null),
    knownFor: getPeopleKnownFor({ cast, crew }, id),
    language:
      details.spokenLanguages.find((l) => l.code === details.originalLanguage)
        ?.englishName ?? details.originalLanguage,
    maker: studio && {
      href: companyHref(studio.id),
      label: "Studio" as const,
      logoPath: studio.logoPath,
      name: studio.name,
    },
    neighbours: getMovieNeighbours(id),
    outside: released
      ? getOutsideRatings(id, details.releaseDate, "movie")
      : null,
    popularLists: getPopularLists("movie", id),
    released,
    tags: tagsOf(details.keywords),
    writers: getWriters(details),
  };
}

export async function loadMovieReviews(id: number, sort: MovieReviewSort) {
  const { details, page } = await readMovie(id);
  return {
    ...page,
    head: shareHead({
      description: `What members of ${SITE.name} wrote about ${details.title}`,
      image: tmdbImageUrl("poster", details.posterPath, "w500"),
      title: `Reviews of ${movieTitleWithYear(details)}`,
      type: "video.movie",
    }),
    sort,
  };
}

export type MoviePage = Awaited<ReturnType<typeof loadMovie>>;

export type MovieReviewsPage = Awaited<ReturnType<typeof loadMovieReviews>>;
