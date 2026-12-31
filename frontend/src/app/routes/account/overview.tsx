import type { JSX } from "react";
import { readMedia } from "@guffin/shared/features/library/model";
import { Page } from "@/app/page";
import { loadOverview, loadSeriesOverview } from "@/features/account/load";
import { AccountOverviewView } from "@/features/account/overview/films";
import { SeriesOverviewView } from "@/features/account/overview/series";
import {
  FilmOverviewSkeleton,
  SeriesOverviewSkeleton,
} from "@/features/account/overview/skeleton";
import { AccountTitle } from "@/features/account/title";
import { orMissing } from "@/lib/errors";
import { queryOf } from "@/server/request";
import type { Route } from "./+types/overview";

export function loader({ params, request }: Route.LoaderArgs) {
  return readMedia(queryOf(request)) === "series"
    ? { films: null, series: orMissing(loadSeriesOverview(params.username)) }
    : { series: null, films: orMissing(loadOverview(params.username)) };
}

export default function OverviewRoute({
  loaderData,
}: Route.ComponentProps): JSX.Element {
  return loaderData.series ? (
    <Page
      data={loaderData.series}
      head={<AccountTitle />}
      loading={<SeriesOverviewSkeleton />}
      view={SeriesOverviewView}
    />
  ) : (
    <Page
      data={loaderData.films}
      head={<AccountTitle />}
      loading={<FilmOverviewSkeleton />}
      view={AccountOverviewView}
    />
  );
}
