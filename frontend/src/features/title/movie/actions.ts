import type { actions as remote } from "@guffin/backend/features/movie";
import { actions } from "@/lib/actions";

export const { getSeriesWatchProvidersAction, getWatchProvidersAction } =
  actions<typeof remote>("movie");
