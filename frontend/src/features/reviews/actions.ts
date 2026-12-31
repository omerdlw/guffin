import type { actions as remote } from "@guffin/backend/features/reviews";
import { actions } from "@/lib/actions";

export const {
  deleteReplyAction,
  deleteReviewAction,
  editReplyAction,
  getMemberReviewAction,
  getMovieReviewsPageAction,
  getReplyThreadAction,
  getReviewRepliesAction,
  getSeriesTitleReviewsAction,
  getViewerMovieReviewAction,
  getViewerSeriesReviewAction,
  postReplyAction,
  saveListCommentAction,
  searchMentionsAction,
  setReviewLikeAction,
} = actions<typeof remote>("reviews");
