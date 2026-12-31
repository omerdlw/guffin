import type { seriesActions as remote } from "@guffin/backend/features/log";
import { actions } from "@/lib/actions";

export const {
  getAiredSeasonsAction,
  removeSeriesLogAction,
  restartSeriesAction,
  saveSeriesLogAction,
  setSeriesLibraryAction,
  setSeriesMarkDayAction,
  setSeriesProgressAction,
  setSeriesRatingAction,
  undoSeriesProgressAction,
} = actions<typeof remote>("log/series");
