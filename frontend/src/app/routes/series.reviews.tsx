import type { JSX } from "react";
import { redirect } from "react-router";
import { isMovieReviewSort } from "@guffin/shared/features/reviews/model";
import { parseSeriesId } from "@guffin/shared/features/series/model";
import { readParam } from "@guffin/shared/lib/params";
import { reviewHref } from "@guffin/shared/lib/site";
import { Page, pageError } from "@/app/page";
import { ReviewsPageSkeleton } from "@/features/title/shared/reviews.skeleton";
import { loadSeriesReviews } from "@/features/title/series/load";
import { SeriesReviewsView } from "@/features/title/series/view";
import { orMissing, present } from "@/lib/errors";
import { queryOf } from "@/server/request";
import type { Route } from "./+types/series.reviews";

export function loader({ params, request }: Route.LoaderArgs) {
  const id = present(parseSeriesId(params.id));
  const query = queryOf(request);
  const reviewer = readParam(query, "user");
  if (reviewer) throw redirect(reviewHref("series", id, reviewer), 308);
  const sort = readParam(query, "sort");
  return {
    page: orMissing(
      loadSeriesReviews(id, isMovieReviewSort(sort) ? sort : "newest"),
    ),
  };
}

export const ErrorBoundary = pageError("Series");

export default function SeriesReviewsRoute({
  loaderData,
  params,
}: Route.ComponentProps): JSX.Element {
  return (
    <Page
      data={loaderData.page}
      key={params.id}
      loading={<ReviewsPageSkeleton />}
      view={SeriesReviewsView}
    />
  );
}
