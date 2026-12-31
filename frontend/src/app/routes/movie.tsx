import { parseMovieId } from "@guffin/shared/features/movie/model";
import { pageError } from "@/app/page";
import { loadMovie } from "@/features/title/movie/load";
import { MovieSkeleton } from "@/features/title/movie/skeleton";
import { MovieView } from "@/features/title/movie/view";
import { orMissing, present } from "@/lib/errors";
import { detailPage } from "@/app/detail-page";
import type { Route } from "./+types/movie";

export function loader({ params }: Route.LoaderArgs) {
  return { page: orMissing(loadMovie(present(parseMovieId(params.id)))) };
}

export const ErrorBoundary = pageError("Movie");

export default detailPage(MovieView, MovieSkeleton);
