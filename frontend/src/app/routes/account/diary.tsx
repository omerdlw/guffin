import type { JSX } from "react";
import { Page } from "@/app/page";
import { AccountTitle } from "@/features/account/title";
import { loadDiary } from "@/features/diary/load";
import { DiarySkeleton, SeriesDiarySkeleton } from "@/features/diary/skeleton";
import { DiaryView } from "@/features/diary/view";
import { useSearchParams } from "@/lib/router";
import { orMissing } from "@/lib/errors";
import { queryOf } from "@/server/request";
import type { Route } from "./+types/diary";

export function loader({ params, request }: Route.LoaderArgs) {
  return { page: orMissing(loadDiary(params.username, queryOf(request))) };
}

export default function DiaryRoute({
  loaderData,
}: Route.ComponentProps): JSX.Element {
  const series = useSearchParams().get("media") === "series";
  return (
    <Page
      data={loaderData.page}
      head={<AccountTitle section="Diary" />}
      loading={series ? <SeriesDiarySkeleton /> : <DiarySkeleton />}
      view={DiaryView}
    />
  );
}
