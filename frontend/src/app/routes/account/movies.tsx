import { loadLibrary } from "@/features/library/load";
import { LibrarySkeleton } from "@/features/library/skeleton";
import { LibraryView } from "@/features/library/view";
import { orMissing } from "@/lib/errors";
import { queryOf } from "@/server/request";
import { accountPage } from "@/app/account-page";
import type { Route } from "./+types/movies";

export function loader({ params, request }: Route.LoaderArgs) {
  return {
    page: orMissing(loadLibrary("watched", params.username, queryOf(request))),
  };
}

export default accountPage("Movies", LibraryView, LibrarySkeleton);
