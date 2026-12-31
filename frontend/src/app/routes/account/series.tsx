import { loadSeriesLibrary } from "@/features/library/load";
import { LibrarySkeleton } from "@/features/library/skeleton";
import { SeriesLibraryView } from "@/features/library/series";
import { orMissing } from "@/lib/errors";
import { queryOf } from "@/server/request";
import { accountPage } from "@/app/account-page";
import type { Route } from "./+types/series";

export function loader({ params, request }: Route.LoaderArgs) {
  return {
    page: orMissing(loadSeriesLibrary(params.username, queryOf(request))),
  };
}

export default accountPage("Series", SeriesLibraryView, LibrarySkeleton);
