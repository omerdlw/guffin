import type { JSX } from "react";
import { Page } from "@/app/page";
import { AccountTitle } from "@/features/account/title";
import { loadList } from "@/features/lists/load";
import { ListDetailSkeleton } from "@/features/lists/skeleton";
import { ListView } from "@/features/lists/view";
import { orMissing } from "@/lib/errors";
import { queryOf } from "@/server/request";
import type { Route } from "./+types/list";

export function loader({ params, request }: Route.LoaderArgs) {
  return {
    page: orMissing(loadList(params.username, params.slug, queryOf(request))),
  };
}

export default function ListRoute({
  loaderData,
}: Route.ComponentProps): JSX.Element {
  return (
    <Page
      data={loaderData.page}
      head={<AccountTitle section="Lists" />}
      loading={<ListDetailSkeleton />}
      view={ListView}
    />
  );
}
