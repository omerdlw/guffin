import type { JSX } from "react";
import {
  parseSeasonNumber,
  parseSeriesId,
} from "@guffin/shared/features/series/model";
import { Page, pageError } from "@/app/page";
import { loadSeason } from "@/features/title/series/load";
import { SeasonView } from "@/features/title/series/season.view";
import { SeasonSkeleton } from "@/features/title/series/skeleton";
import { orMissing, present } from "@/lib/errors";
import type { Route } from "./+types/series.season";

export function loader({ params }: Route.LoaderArgs) {
  return {
    page: orMissing(
      loadSeason(
        present(parseSeriesId(params.id)),
        present(parseSeasonNumber(params.number)),
      ),
    ),
  };
}

export const ErrorBoundary = pageError("Season");

export default function SeasonRoute({
  loaderData,
  params,
}: Route.ComponentProps): JSX.Element {
  return (
    <Page
      data={loaderData.page}
      key={params.id}
      loading={<SeasonSkeleton />}
      view={SeasonView}
    />
  );
}
