import { parseSeriesId } from "@guffin/shared/features/series/model";
import { pageError } from "@/app/page";
import { loadSeries } from "@/features/title/series/load";
import { SeriesSkeleton } from "@/features/title/series/skeleton";
import { SeriesView } from "@/features/title/series/view";
import { orMissing, present } from "@/lib/errors";
import { detailPage } from "@/app/detail-page";
import type { Route } from "./+types/series";

export function loader({ params }: Route.LoaderArgs) {
  return { page: orMissing(loadSeries(present(parseSeriesId(params.id)))) };
}

export const ErrorBoundary = pageError("Series");

export default detailPage(SeriesView, SeriesSkeleton);
