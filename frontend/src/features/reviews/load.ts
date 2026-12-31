import { readMedia } from "@guffin/shared/features/library/model";
import {
  readReviewKind,
  readReviewSort,
  REVIEWS_PAGE_SIZE,
} from "@guffin/shared/features/reviews/model";
import { readPageNumber, type SearchParams } from "@guffin/shared/lib/params";
import { loadAccountPage } from "@/features/account/queries";
import {
  getReviewsPage,
  getReviewSummary,
  getSeriesReviewsPage,
  getSeriesReviewSummary,
} from "./queries";

const SOURCES = {
  movie: { page: getReviewsPage, summary: getReviewSummary },
  series: { page: getSeriesReviewsPage, summary: getSeriesReviewSummary },
};

export async function loadReviews(username: string, query: SearchParams) {
  const { account, isOwner, viewerId, visible } =
    await loadAccountPage(username);
  if (!visible) return null;
  const media: "movie" | "series" =
    readMedia(query) === "series" ? "series" : "movie";
  const kind = readReviewKind(query);
  const sort = readReviewSort(query);
  const source = SOURCES[media];
  const [summary, page] = await Promise.all([
    source.summary({ accountId: account.id }),
    source.page({
      accountId: account.id,
      kind,
      offset: (readPageNumber(query) - 1) * REVIEWS_PAGE_SIZE,
      sort,
    }),
  ]);
  return {
    account,
    isOwner,
    kind,
    media,
    page,
    signedIn: viewerId !== null,
    sort,
    summary,
  };
}

export type ReviewsPage = NonNullable<Awaited<ReturnType<typeof loadReviews>>>;
