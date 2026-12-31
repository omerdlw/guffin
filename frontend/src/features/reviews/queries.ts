import type { reads as remote } from "@guffin/backend/features/reviews";
import { reads } from "@/server/backend.server";

export const {
  getReviewsPage,
  getReviewSummary,
  getSeriesReviewsPage,
  getSeriesReviewSummary,
} = reads<typeof remote>("reviews");
