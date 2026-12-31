import type { ImageResponse } from "@vercel/og";
import { getFilmStats } from "./queries";
import {
  getDirectors,
  parseMovieId,
} from "@guffin/shared/features/movie/model";
import { getMovieDetails } from "@/server/services";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import {
  formatRuntime,
  formatWhole,
  pluralize,
} from "@guffin/shared/lib/format";
import { SITE } from "@guffin/shared/lib/site";
import {
  type ShareCard,
  clip,
  TAGLINE_LIMIT,
  TITLE_LIMIT,
  render,
  safely,
} from "@/features/title/shared/share-card";

const RATINGS_SHOWN_FROM = 3;

async function movieCard(raw: string): Promise<ShareCard | null> {
  const id = parseMovieId(raw);
  if (id === null) return null;
  const result = await getMovieDetails(id);
  if (!result.success) return null;
  const movie = result.data;
  const stats = await getFilmStats(id);
  const directors = getDirectors(movie).map((person) => person.name);
  const rated = stats?.rated ?? 0;
  return {
    backdrop: tmdbImageUrl("backdrop", movie.backdropPath, "w1280"),
    facts: [
      movie.releaseYear ? String(movie.releaseYear) : null,
      movie.genres
        .slice(0, 2)
        .map((genre) => genre.name)
        .join(", ") || null,
      movie.runtimeMinutes ? formatRuntime(movie.runtimeMinutes) : null,
    ].filter((fact): fact is string => Boolean(fact)),
    kind: "Film",
    line: directors.length
      ? `Directed by ${directors.slice(0, 2).join(" & ")}`
      : null,
    poster: tmdbImageUrl("poster", movie.posterPath, "w500"),
    rating:
      stats?.average != null && rated >= RATINGS_SHOWN_FROM
        ? `${stats.average.toFixed(1)} from ${pluralize(rated, "rating")}`
        : stats && stats.watched > 0
          ? `Watched by ${formatWhole(stats.watched)} on ${SITE.name}`
          : null,
    tagline: clip(movie.tagline, TAGLINE_LIMIT),
    title: clip(movie.title, TITLE_LIMIT) ?? movie.title,
  };
}

export async function movieShareImage(id: string): Promise<ImageResponse> {
  return render(await safely(() => movieCard(id)));
}
