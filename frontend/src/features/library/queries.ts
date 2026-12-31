import type { reads as remote } from "@guffin/backend/features/library";
import { reads } from "@/server/backend.server";

export const {
  getLibraryFacets,
  getLibraryPage,
  getSeriesFavoriteIds,
  getSeriesProgress,
  getSeriesProgressFacets,
  getSeriesShelf,
  getSeriesShelfFacets,
} = reads<typeof remote>("library");
