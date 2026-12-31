import { useTask } from "@/lib/feedback";
import { useRef, useState } from "react";
import {
  type DockHoldAction,
  type DockHoldOutcome,
  type DockHoldThing,
  useDockActions,
  useDockHold,
  useDockHoldActions,
  useSurfacePreload,
} from "@omerdlw/core/dock";
import { globalEvents } from "@omerdlw/core/events";
import { report } from "@omerdlw/core/utils";
import {
  holdKey,
  type HoldTitle,
  readHoldTitle,
} from "@/design/primitives/hold";
import { setSeriesLibraryAction } from "@/features/log/series/actions";
import {
  SERIES_LOG_CHANGE,
  type SeriesLogChange,
} from "@/features/log/series/state";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { useAccount } from "@/features/account/provider";
import { setMovieLibraryAction } from "@/features/log/movie/actions";
import type { ListKind } from "@guffin/shared/features/lists/model";
import { REVIEW_EVENTS } from "@guffin/shared/features/reviews/model";
import {
  listFormSurface,
  listPickerSurface,
  movieLogSurface,
  seriesLogSurface,
} from "@/features/surfaces/handles";
import { getHoldFactsAction } from "./actions";
import {
  type HoldFacts,
  holdOwner,
  listLabel,
  watchlistChange,
  watchlistHint,
  watchlistRefusal,
} from "@guffin/shared/features/hold/model";

const HANDED: DockHoldOutcome = { status: "handed" };
const FAILED: DockHoldOutcome = { status: "failed" };
const BOTH: readonly ListKind[] = ["movie", "series"];

interface KnownFacts {
  facts: HoldFacts;
  key: string;
}

const titlesOf = (things: readonly DockHoldThing[]) =>
  things.map(readHoldTitle).filter((title): title is HoldTitle => !!title);

function useHoldFacts(userId: string | null) {
  const [known, setKnown] = useState<KnownFacts | null>(null);
  const asked = useRef<{
    key: string;
    request: Promise<HoldFacts | null>;
  } | null>(null);

  const keyOf = (thing: DockHoldThing) => `${userId}:${thing.key}`;

  const ask = (thing: DockHoldThing) => {
    const title = readHoldTitle(thing);
    if (!userId || !title) return;
    const key = keyOf(thing);
    const request = getHoldFactsAction(title.kind, title.id).then(
      (result) => {
        if (result.success) return result.facts;
        report("Hold facts", result.error);
        return null;
      },
      (error: unknown) => {
        report("Hold facts", error);
        return null;
      },
    );
    asked.current = { key, request };
    setKnown(null);
    void request.then((facts) => {
      if (facts && asked.current?.request === request) setKnown({ facts, key });
    });
  };

  return {
    ask,
    read: (thing: DockHoldThing | undefined) =>
      thing && known?.key === keyOf(thing) ? known.facts : null,
    wait: async (thing: DockHoldThing) =>
      asked.current?.key === keyOf(thing) ? asked.current.request : null,
  };
}

export function HoldActions(): null {
  const auth = useAuth();
  const { account } = useAccount();
  const { openSurface } = useDockActions();
  const openSignIn = useOpenSignIn();
  const { things } = useDockHold();
  const task = useTask({
    fallback: "Couldn't update your watchlist. Please try again",
    name: "Hold watchlist",
  });
  useSurfacePreload(movieLogSurface);
  useSurfacePreload(seriesLogSurface);
  useSurfacePreload(listPickerSurface);
  useSurfacePreload(listFormSurface);

  const userId = auth.user?.id ?? null;
  const owner = holdOwner(auth);
  const username = account?.username ?? userId ?? "";
  const facts = useHoldFacts(userId);
  const isMixed = BOTH.every((kind) =>
    things.some((thing) => thing.kind === kind),
  );

  const signedIn = (
    run: (
      titles: HoldTitle[],
      things: readonly DockHoldThing[],
    ) => DockHoldOutcome | Promise<DockHoldOutcome>,
  ): DockHoldAction["run"] => {
    return (held) => {
      if (owner === null) {
        openSignIn();
        return HANDED;
      }
      const titles = titlesOf(held);
      return titles.length > 0 ? run(titles, held) : FAILED;
    };
  };

  const setWatchlist = async (
    { id, kind }: HoldTitle,
    isListed: boolean,
  ): Promise<boolean> => {
    const options = { key: holdKey(kind, id) };
    if (kind === "movie") {
      const result = await task.run(
        () => setMovieLibraryAction(id, "watchlist", isListed),
        options,
      );
      if (result)
        globalEvents.emit(REVIEW_EVENTS.CHANGE, {
          reason: "library",
          tmdbId: id,
        });
      return result !== null;
    }
    const result = await task.run(
      () => setSeriesLibraryAction(id, "watchlist", isListed),
      options,
    );
    if (result)
      globalEvents.emit(SERIES_LOG_CHANGE, {
        log: result.log,
        seriesId: id,
      } satisfies SeriesLogChange);
    return result !== null;
  };

  const openLog = (
    { id, kind, posterPath, title }: HoldTitle,
    found: HoldFacts | null,
  ) => {
    if (kind === "movie")
      void movieLogSurface.open(openSurface, {
        data: {
          movieId: id,
          posterPath,
          releaseDate: found?.releaseDate ?? null,
          title,
        },
      });
    else
      void seriesLogSurface.open(openSurface, {
        data: {
          hasAired: found?.hasAired ?? true,
          log: found?.log ?? null,
          posterPath,
          seriesId: id,
          title,
        },
      });
  };

  const actions: DockHoldAction[] = [
    {
      hint: () => "Let go to log it",
      icon: "solar:clapperboard-play-bold",
      id: "log",
      kinds: BOTH,
      label: "Log",
      run: signedIn(async ([title], [thing]) => {
        if (!title || !thing) return FAILED;
        openLog(title, await facts.wait(thing));
        return HANDED;
      }),
      takes: "one",
    },
    {
      doneIcon: "solar:check-bold",
      hint: ([thing]) => watchlistHint(facts.read(thing)),
      icon: "solar:bookmark-bold",
      id: "watchlist",
      kinds: BOTH,
      label: "Watchlist",
      refuse: ([thing]) =>
        thing
          ? watchlistRefusal(
              thing.kind === "series" ? "series" : "movie",
              facts.read(thing),
            )
          : null,
      run: signedIn(async ([title], [thing]) => {
        if (!title) return FAILED;
        const { canUndo, isListed } = watchlistChange(facts.read(thing));
        if (!(await setWatchlist(title, isListed))) return FAILED;
        return {
          message: isListed
            ? "Added to your watchlist"
            : "Taken off your watchlist",
          status: "done",
          undo: canUndo
            ? async () => void (await setWatchlist(title, !isListed))
            : undefined,
        };
      }),
      takes: "one",
    },
    {
      hint: () => "Let go to choose its lists",
      icon: "solar:list-plus-bold",
      id: "list",
      kinds: BOTH,
      label: "Add to list",
      run: signedIn(([title]) => {
        if (!title) return FAILED;
        void listPickerSurface.open(openSurface, {
          data: {
            kind: title.kind,
            held: {
              id: title.id,
              posterPath: title.posterPath,
              title: title.title,
            },
          },
        });
        return HANDED;
      }),
      takes: "one",
    },
    ...BOTH.map((kind): DockHoldAction => ({
      hint: () => "Make a list of these",
      icon: "solar:list-plus-bold",
      id: `new-list-${kind}`,
      kinds: [kind],
      label: (held) => listLabel(held, isMixed),
      run: signedIn((titles) => {
        void listFormSurface.open(openSurface, {
          data: { kind, titles, username },
        });
        return HANDED;
      }),
      takes: "many",
    })),
  ];

  useDockHoldActions({
    actions,
    onLift: facts.ask,
    owner,
  });

  return null;
}
