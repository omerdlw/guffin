import type { reads as remote } from "@guffin/backend/features/series";
import { reads } from "@/server/backend.server";

export type { SeriesGallery } from "@guffin/backend/features/series";

export const { getSeriesGallery, getSeriesNeighbours, getSeriesStats } =
  reads<typeof remote>("series");
