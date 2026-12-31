import type { reads as remote } from "@guffin/backend/features/overview";
import { reads } from "@/server/backend.server";

export type {
  AccountNumbers,
  AccountOverview,
  OverviewTitle,
  RecentTitle,
  SeriesContinuing,
  SeriesOverview,
} from "@guffin/backend/features/overview";

export const {
  activityDays,
  getAccountNumbers,
  getAccountOverview,
  getSeriesOverview,
} = reads<typeof remote>("account/overview");
