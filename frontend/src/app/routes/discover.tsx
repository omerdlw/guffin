import type { JSX } from "react";
import { Page, pageError, PageLoading } from "@/app/page";
import { loadDiscover } from "@/features/home/load";
import { HomeSkeleton } from "@/features/home/skeleton";
import { HomeView } from "@/features/home/view";
import { queryOf } from "@/server/request";
import type { Route } from "./+types/discover";

export function loader({ request }: Route.LoaderArgs) {
  return { page: loadDiscover(queryOf(request)) };
}

export const ErrorBoundary = pageError("Discover");

export default function DiscoverRoute({
  loaderData,
}: Route.ComponentProps): JSX.Element {
  return (
    <Page
      data={loaderData.page}
      loading={
        <PageLoading>
          <HomeSkeleton />
        </PageLoading>
      }
      view={HomeView}
    />
  );
}
