import type { JSX } from "react";
import { useDockActions, useSurfacePreload } from "@omerdlw/core/dock";
import type {
  ReviewActionsProps,
  ReviewBoard,
} from "@/features/title/shared/reviews";
import {
  getMovieReviewsPageAction,
  getViewerMovieReviewAction,
} from "@/features/reviews/actions";
import { ReviewActions } from "@/features/reviews/controls";
import { useRepliesControl } from "@/features/reviews/replies/panel";
import { movieLogSurface } from "@/features/surfaces/handles";
import { movieReviewsHref } from "@guffin/shared/lib/site";

function MovieReviewActions({
  id: movieId,
  review,
  title,
  viewerId,
}: ReviewActionsProps): JSX.Element {
  const { openSurface } = useDockActions();
  const replies = useRepliesControl({ id: movieId, media: "movie" }, review);
  useSurfacePreload(movieLogSurface);

  return (
    <ReviewActions
      id={review.id}
      isOwner={review.author.id === viewerId}
      liked={review.liked}
      likesCount={review.likesCount}
      onEdit={() =>
        void movieLogSurface.open(openSurface, { data: { movieId, title } })
      }
      quietZero
      replies={replies}
      signedIn={viewerId !== null}
    />
  );
}

export const MOVIE_REVIEWS: ReviewBoard = {
  Actions: MovieReviewActions,
  href: movieReviewsHref,
  noun: "film",
  read: (movieId, options) =>
    getMovieReviewsPageAction(movieId, { ...options, username: null }),
  readOwn: getViewerMovieReviewAction,
};
