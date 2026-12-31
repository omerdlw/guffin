import type { JSX } from "react";
import type {
  ReviewActionsProps,
  ReviewBoard,
} from "@/features/title/shared/reviews";
import { useSeriesLog } from "@/features/log/series/state";
import {
  getSeriesTitleReviewsAction,
  getViewerSeriesReviewAction,
} from "@/features/reviews/actions";
import { ReviewActions } from "@/features/reviews/controls";
import { useRepliesControl } from "@/features/reviews/replies/panel";
import { seriesReviewsHref } from "@guffin/shared/lib/site";

function SeriesReviewActions({
  id,
  review,
  viewerId,
}: ReviewActionsProps): JSX.Element {
  const { openLog } = useSeriesLog();
  const replies = useRepliesControl({ id, media: "series" }, review);

  return (
    <ReviewActions
      id={review.id}
      isOwner={review.author.id === viewerId}
      liked={review.liked}
      likesCount={review.likesCount}
      onEdit={openLog}
      quietZero
      replies={replies}
      signedIn={viewerId !== null}
    />
  );
}

export const SERIES_REVIEWS: ReviewBoard = {
  Actions: SeriesReviewActions,
  href: seriesReviewsHref,
  noun: "series",
  read: getSeriesTitleReviewsAction,
  readOwn: getViewerSeriesReviewAction,
};
