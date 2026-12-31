import type { JSX } from "react";
import { redirect } from "react-router";
import { Page, PageLoading } from "@/app/page";
import { homeRedirect } from "@/features/feed/address";
import { loadFeed } from "@/features/feed/load";
import { FeedSkeleton } from "@/features/feed/skeleton";
import { FeedView } from "@/features/feed/view";
import { queryOf } from "@/server/request";
import type { Route } from "./+types/home";

export function loader({ request }: Route.LoaderArgs) {
  const elsewhere = homeRedirect(new URL(request.url));
  if (elsewhere) throw redirect(elsewhere);
  return { page: loadFeed(queryOf(request)) };
}

export default function HomeRoute({
  loaderData,
}: Route.ComponentProps): JSX.Element {
  return (
    <Page
      data={loaderData.page}
      loading={
        <PageLoading>
          <FeedSkeleton />
        </PageLoading>
      }
      view={FeedView}
    />
  );
}
