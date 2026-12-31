import type { DockHoldThing } from "@omerdlw/core/dock";
import type { SeriesLog } from "../log/series/model";
import { countTitles, type ListKind, readListKind } from "../lists/model";

export interface HoldFacts {
  done: boolean;
  hasAired: boolean;
  log: SeriesLog | null;
  releaseDate: string | null;
  watchlist: boolean;
}

export function watchlistRefusal(
  kind: ListKind,
  facts: HoldFacts | null,
): string | null {
  if (!facts?.done) return null;
  return kind === "series"
    ? "You've already started this"
    : "You've already watched this";
}

export function watchlistHint(facts: HoldFacts | null): string {
  return facts?.watchlist
    ? "Let go to take it off"
    : "Let go to add it to your watchlist";
}

export function watchlistChange(facts: HoldFacts | null) {
  return { canUndo: facts !== null, isListed: !facts?.watchlist };
}

export function holdOwner({
  error,
  isReady,
  user,
}: {
  error: unknown;
  isReady: boolean;
  user: { id: string } | null;
}): string | null | undefined {
  if (user) return user.id;
  return isReady && !error ? null : undefined;
}

export function listLabel(
  things: readonly DockHoldThing[],
  isMixed: boolean,
): string {
  return isMixed
    ? countTitles(things.length, readListKind(things[0]?.kind))
    : `List of ${things.length}`;
}
