import {
  type MovieDetails,
  type MovieImage,
  type MovieImages,
  tmdbImageUrl,
} from "../../lib/tmdb";
import { uniqueById } from "../../lib/array";
import { formatRuntime } from "../../lib/format";

export { formatLongDate as formatReleaseDate } from "../../lib/format";

export interface PersonEntry {
  id: number;
  name: string;
  profilePath: string | null;
  subtitle: string;
}

export type PeopleModalData = {
  cast: PersonEntry[];
  crew: PersonEntry[];
  initialTab: "cast" | "crew";
};

export type VideoModalData = {
  key: string;
  name: string;
};

export type PeopleTab = "cast" | "crew";

export type KnownForMap = Record<
  PeopleTab,
  Record<number, readonly KnownTitle[]>
>;

export const FEATURED_PEOPLE = 5;

export function getGalleryImages(images: MovieImages) {
  const clean = images.backdrops.filter((image) => !image.language);
  const lettered = images.backdrops.filter((image) => image.language);
  return [...clean.sort(byVotes), ...lettered.sort(byVotes)];
}

export function pickEntryBackdrop(
  movie: Pick<MovieDetails, "backdropPath" | "images">,
): string | null {
  const pool = movie.images.backdrops.filter((image) => !image.language);
  if (pool.length === 0) return movie.backdropPath;
  return pool[Math.floor(Math.random() * pool.length)]!.filePath;
}

export function getPosterImages(images: MovieImages) {
  return [...images.posters].sort(byVotes);
}

const TAG_LIMIT = 16;

export const tagsOf = (keywords: readonly { name: string }[]): string[] =>
  keywords.slice(0, TAG_LIMIT).map(({ name }) => name);

export const pathsOf = (images: readonly MovieImage[]) =>
  images.map((image) => image.filePath);

export function detailSwatch(
  backdropPath: string | null,
  posterPath: string | null,
): string | null {
  return (
    tmdbImageUrl("backdrop", backdropPath, "w300") ??
    tmdbImageUrl("poster", posterPath, "w185")
  );
}

export function peopleTabs(
  cast: readonly PersonEntry[],
  crew: readonly PersonEntry[],
): { key: PeopleTab; label: string }[] {
  return [
    ...(cast.length ? [{ key: "cast" as const, label: "Cast" }] : []),
    ...(crew.length ? [{ key: "crew" as const, label: "Crew" }] : []),
  ];
}

export function toPersonEntries(movie: Pick<MovieDetails, "credits">): {
  cast: PersonEntry[];
  crew: PersonEntry[];
} {
  return {
    cast: getCast(movie).map((member) => ({
      id: member.id,
      name: member.name,
      profilePath: member.profilePath,
      subtitle: member.character ?? "Cast",
    })),
    crew: getCrew(movie),
  };
}

export function runtimeLabel(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  return minutes < 60 ? `${minutes}m` : formatRuntime(minutes);
}

const byVotes = (a: MovieImage, b: MovieImage) =>
  b.voteAverage - a.voteAverage || b.voteCount - a.voteCount;

function getCast(movie: Pick<MovieDetails, "credits">) {
  return uniqueById([...movie.credits.cast].sort((a, b) => a.order - b.order));
}

function getCrew(movie: Pick<MovieDetails, "credits">): PersonEntry[] {
  const people = new Map<number, PersonEntry & { rank: number }>();
  const rankOf = (job: string | null) => {
    const index = job ? CREW_JOB_PRIORITY.indexOf(job) : -1;
    return index === -1 ? CREW_JOB_PRIORITY.length : index;
  };

  for (const member of movie.credits.crew) {
    if (!member.job) continue;
    const existing = people.get(member.id);
    if (!existing) {
      people.set(member.id, {
        id: member.id,
        name: member.name,
        profilePath: member.profilePath,
        rank: rankOf(member.job),
        subtitle: member.job,
      });
    } else {
      if (!existing.subtitle.split(" / ").includes(member.job)) {
        existing.subtitle = `${existing.subtitle} / ${member.job}`;
      }
      existing.rank = Math.min(existing.rank, rankOf(member.job));
    }
  }

  return [...people.values()]
    .sort((a, b) => a.rank - b.rank)
    .map(({ rank: _rank, ...entry }) => entry);
}

const CREW_JOB_PRIORITY = [
  "Director",
  "Screenplay",
  "Writer",
  "Story",
  "Producer",
  "Executive Producer",
  "Director of Photography",
  "Original Music Composer",
  "Editor",
  "Production Design",
  "Costume Design",
];

export interface KnownTitle {
  id: number;
  kind?: "movie" | "series";
  posterPath: string;
  title: string;
}
