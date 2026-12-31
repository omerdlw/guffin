import { parseId } from "../../lib/params";
import type { MovieDetails } from "../../lib/tmdb";
import { uniqueById } from "../../lib/array";

export interface FilmStats {
  average: number | null;
  liked: number;
  listed: number;
  rated: number;
  ratings: number[];
  reviews: number;
  watched: number;
  watchlist: number;
}

export interface ProviderEntry {
  id: number;
  logoPath: string | null;
  name: string;
}

export interface RegionProviders {
  buy: ProviderEntry[];
  free: ProviderEntry[];
  link: string | null;
  rent: ProviderEntry[];
  stream: ProviderEntry[];
}

export type MovieArtwork = Pick<
  MovieDetails,
  "backdropPath" | "id" | "posterPath" | "title"
>;

export const artworkOf = ({
  backdropPath,
  id,
  posterPath,
  title,
}: MovieArtwork): MovieArtwork => ({ backdropPath, id, posterPath, title });

const MOVIE_MONEY_FORMAT = new Intl.NumberFormat("en-US", {
  currency: "USD",
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
  notation: "compact",
  style: "currency",
});

export const movieTitleWithYear = (movie: {
  releaseYear: number | null;
  title: string;
}): string =>
  movie.releaseYear ? `${movie.title} (${movie.releaseYear})` : movie.title;

export const parseMovieId = parseId;

const MIN_REPORTED_MONEY = 10_000;

export function isReportedMoney(amount: number | null): amount is number {
  return amount !== null && amount >= MIN_REPORTED_MONEY;
}

export function formatMoney(amount: number | null): string | null {
  return amount ? MOVIE_MONEY_FORMAT.format(amount) : null;
}

export function getDirectors(movie: MovieDetails) {
  return uniqueById(movie.credits.crew.filter((c) => c.job === "Director"));
}

export function hasFilmStats(stats: FilmStats | null): stats is FilmStats {
  return stats !== null && stats.watched + stats.listed + stats.liked > 0;
}
