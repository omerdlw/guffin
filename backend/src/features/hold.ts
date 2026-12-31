import { z } from "zod";
import { readSeriesLog, readLibraryState } from "#features/log";
import { readAction, TMDB_ID } from "#lib/action";
import type { Session } from "#lib/db";
import {
  getMovieDetails,
  getAnySeriesDetails,
  getAiredEpisodes,
} from "#lib/tmdb";
import { type ActionResult, fail, ok } from "@guffin/shared/lib/result";
import { isReleased } from "@guffin/shared/lib/format";
import type { HoldFacts } from "@guffin/shared/features/hold/model";
import { latestToday } from "@guffin/shared/features/log/model";

async function movieFacts(
  session: Session,
  userId: string,
  id: number,
): Promise<HoldFacts> {
  const [library, details] = await Promise.all([
    readLibraryState(session, userId, id),
    getMovieDetails(id),
  ]);
  const releaseDate = details.success ? details.data.releaseDate : null;
  return {
    done: library.watched,
    hasAired: isReleased(releaseDate, latestToday()),
    log: null,
    releaseDate,
    watchlist: library.watchlist,
  };
}

async function seriesFacts(
  session: Session,
  userId: string,
  id: number,
): Promise<HoldFacts> {
  const [aired, details] = await Promise.all([
    getAiredEpisodes(id),
    getAnySeriesDetails(id),
  ]);
  const log = await readSeriesLog(session, userId, id, aired);
  const releaseDate = details.success ? details.data.firstAirDate : null;
  return {
    done: log.cursor !== null,
    hasAired:
      !details.success ||
      (releaseDate !== null && Date.parse(releaseDate) <= Date.now()),
    log,
    releaseDate,
    watchlist: log.watchlist,
  };
}

const getHoldFactsAction = readAction(
  {
    fallback: "Couldn't load this title. Please try again",
    input: [z.enum(["movie", "series"]), TMDB_ID],
    name: "Hold facts read",
  },
  async (
    [kind, id],
    { session, userId },
  ): Promise<ActionResult<{ facts: HoldFacts }>> => {
    if (!userId) return fail("Sign in to log and list titles");
    const read = kind === "movie" ? movieFacts : seriesFacts;
    return ok({ facts: await read(session, userId, id) });
  },
);

export const actions = {
  getHoldFactsAction,
};
