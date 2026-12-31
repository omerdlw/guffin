import { readMedia } from "@guffin/shared/features/library/model";
import { loadLibrary, loadSeriesShelf } from "@/features/library/load";
import { orMissing } from "@/lib/errors";
import { queryOf } from "@/server/request";
import { shelfPage } from "@/app/shelf-page";
import type { Route } from "./+types/watchlist";

export function loader({ params, request }: Route.LoaderArgs) {
  const query = queryOf(request);
  return readMedia(query) === "series"
    ? {
        films: null,
        series: orMissing(loadSeriesShelf("watchlist", params.username, query)),
      }
    : {
        series: null,
        films: orMissing(loadLibrary("watchlist", params.username, query)),
      };
}

export default shelfPage("Watchlist");
