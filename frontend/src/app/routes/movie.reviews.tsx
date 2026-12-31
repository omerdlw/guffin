import type { JSX } from "react";
import { redirect } from "react-router";
import { parseMovieId } from "@guffin/shared/features/movie/model";
import { isMovieReviewSort } from "@guffin/shared/features/reviews/model";
import { readParam } from "@guffin/shared/lib/params";
import { reviewHref } from "@guffin/shared/lib/site";
import { Page, pageError } from "@/app/page";
import { loadMovieReviews } from "@/features/title/movie/load";
import { ReviewsPageSkeleton } from "@/features/title/shared/reviews.skeleton";
import { MovieReviewsView } from "@/features/title/movie/view";
import { orMissing, present } from "@/lib/errors";
import { queryOf } from "@/server/request";
import type { Route } from "./+types/movie.reviews";

export function loader({ params, request }: Route.LoaderArgs) {
  const id = present(parseMovieId(params.id));
  const query = queryOf(request);
  const reviewer = readParam(query, "user");
  if (reviewer) throw redirect(reviewHref("movie", id, reviewer), 308);
  const sort = readParam(query, "sort");
  return {
    page: orMissing(
      loadMovieReviews(id, isMovieReviewSort(sort) ? sort : "newest"),
    ),
  };
}

export const ErrorBoundary = pageError("Movie");

export default function MovieReviewsRoute({
  loaderData,
  params,
}: Route.ComponentProps): JSX.Element {
  return (
    <Page
      data={loaderData.page}
      key={params.id}
      loading={<ReviewsPageSkeleton />}
      view={MovieReviewsView}
    />
  );
}
