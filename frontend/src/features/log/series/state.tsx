import { toast } from "@omerdlw/ui-sdk";
import { useTask } from "@/lib/feedback";
import {
  createContext,
  type JSX,
  type ReactNode,
  use,
  useEffect,
  useRef,
  useState,
} from "react";
import { useDockActions } from "@omerdlw/core/dock";
import { globalEvents } from "@omerdlw/core/events";
import { useGlobalEvent } from "@omerdlw/core/hooks";
import { report } from "@omerdlw/core/utils";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { createLogCache, useCachedLog, useLogKey } from "@/features/log/cache";
import { useConfirm } from "@/design/dock/confirm";
import { useOpenTitle } from "@/features/log/open-title";
import {
  setSeriesLibraryAction,
  setSeriesMarkDayAction,
  setSeriesProgressAction,
  setSeriesRatingAction,
  undoSeriesProgressAction,
} from "./actions";

import {
  EMPTY_SERIES_LOG,
  type ProgressRequest,
  type ProgressRestore,
  type RatingScope,
  type SeriesLog,
} from "@guffin/shared/features/log/series/model";
import { REVIEW_EVENTS } from "@guffin/shared/features/reviews/model";
import { localDiaryDate } from "@guffin/shared/lib/format";
import { useSurfacePreload } from "@omerdlw/core/dock";
import {
  seasonLogSurface,
  seriesLogSurface,
} from "@/features/surfaces/handles";

const cache = createLogCache<SeriesLog>("/api/series/log");

export const fetchSeriesLog = cache.fetch;

export const SERIES_LOG_CHANGE = "series-log:change";

export interface SeriesLogChange {
  log: SeriesLog;
  seriesId: number;
}

interface SeriesLogApi {
  busy: boolean;
  hasAired: boolean;
  isLoaded: boolean;
  log: SeriesLog;
  mark: (request: ProgressRequest) => Promise<void>;
  openLog: () => void;
  rate: (scope: RatingScope, rating: number | null) => Promise<void>;
  ready: boolean;
  posterPath: string | null;
  seriesId: number;
  setWatchlist: (active: boolean) => Promise<void>;
  title: string;
  signedIn: boolean;
}

const SeriesLogContext = createContext<SeriesLogApi>({
  busy: false,
  hasAired: false,
  isLoaded: false,
  log: EMPTY_SERIES_LOG,
  mark: async () => {},
  openLog: () => {},
  rate: async () => {},
  ready: false,
  posterPath: null,
  seriesId: 0,
  setWatchlist: async () => {},
  title: "",
  signedIn: false,
});

export function useKeepSeriesLog(seriesId: number) {
  const key = useLogKey(seriesId);
  return (log: SeriesLog, { saved = true }: { saved?: boolean } = {}) => {
    if (key) cache.keep(key, log);
    globalEvents.emit(SERIES_LOG_CHANGE, {
      log,
      seriesId,
    } satisfies SeriesLogChange);
    if (saved) globalEvents.emit(REVIEW_EVENTS.CHANGE, { reason: "save" });
  };
}

type RunTask = ReturnType<typeof useTask>["run"];

interface Move {
  diaryId: string | null;
  isForward: boolean;
  label: string;
  restore: ProgressRestore;
}

export function useSeriesMark({
  cursor,
  onLog,
  run,
  seriesId,
}: {
  cursor: SeriesLog["cursor"];
  onLog: (log: SeriesLog) => void;
  run: RunTask;
  seriesId: number;
}) {
  const confirm = useConfirm();
  const [last, setLast] = useState<Move | null>(null);
  const wanted = useRef<{ watchedOn: string | null } | null>(null);

  const agreed = (request: ProgressRequest) => {
    if (request.kind !== "unmark" || !cursor) return true;
    const { episode, season } = request;
    if (cursor.season === season && cursor.episode === episode) return true;
    return confirm({
      action: "Unwatch",
      description: `S${season}·E${episode} to S${cursor.season}·E${cursor.episode} go back to unwatched and leave your diary`,
      icon: "solar:undo-left-round-bold",
      title: "Unwatch everything from here on?",
    });
  };

  const move = async (
    request: ProgressRequest,
    watchedOn: string | null,
  ): Promise<Move | null> => {
    if (!(await agreed(request))) return null;
    const result = await run(
      () => setSeriesProgressAction(seriesId, request, watchedOn),
      { key: "mark" },
    );
    if (!result) return null;
    onLog(result.log);
    if (!result.restore) return null;
    const made = {
      diaryId: result.diaryId,
      isForward: result.marked !== null,
      label: result.marked ?? "Unmarked",
      restore: result.restore,
    };
    setLast(made);
    return made;
  };

  const redate = async (
    made: Move,
    watchedOn: string | null,
  ): Promise<boolean> => {
    const isSaving = wanted.current !== null;
    wanted.current = { watchedOn };
    if (isSaving) return true;
    let { diaryId } = made;
    let saved: string | null | undefined;
    while (wanted.current.watchedOn !== saved) {
      const next: string | null = wanted.current.watchedOn;
      const from = diaryId;
      const result = await run(
        () => setSeriesMarkDayAction(seriesId, from, next),
        { fallback: "Couldn't change the day. Please try again", key: "mark" },
      );
      if (!result) {
        wanted.current = null;
        return false;
      }
      diaryId = result.diaryId;
      saved = next;
      setLast({ ...made, diaryId });
      onLog(result.log);
    }
    wanted.current = null;
    return true;
  };

  const undo = async ({ diaryId, restore }: Move) => {
    const result = await run(
      () => undoSeriesProgressAction(seriesId, restore, diaryId),
      { key: "mark" },
    );
    if (!result) return false;
    setLast(null);
    onLog(result.log);
    return true;
  };

  return { last, move, redate, undo };
}

export const useSeriesLog = () => use(SeriesLogContext);

export function useStoredSeriesLog(seriesId: number): SeriesLog | null {
  return useCachedLog(cache, useLogKey(seriesId))?.log ?? null;
}

export function SeriesLogProvider({
  children,
  series,
}: {
  children: ReactNode;
  series: {
    hasAired: boolean;
    id: number;
    posterPath: string | null;
    season?: number;
    title: string;
    year: number | null;
  };
}): JSX.Element {
  const auth = useAuth();
  const openSignIn = useOpenSignIn();
  const { openSurface } = useDockActions();
  useSurfacePreload(series.season ? seasonLogSurface : seriesLogSurface);
  useOpenTitle({ ...series, kind: "series" });
  const key = useLogKey(series.id);
  const stored = useCachedLog(cache, key);
  const { pending: busy, run } = useTask({
    fallback: "Couldn't update your log. Please try again",
    name: "SeriesLog update",
  });

  const setLog = (log: SeriesLog) => {
    if (key) cache.keep(key, log);
  };

  useGlobalEvent<SeriesLogChange>(key ? SERIES_LOG_CHANGE : null, (change) => {
    if (change?.seriesId === series.id) setLog(change.log);
  });

  const [version, setVersion] = useState(0);
  useGlobalEvent<{ reason?: string }>(
    key ? REVIEW_EVENTS.CHANGE : null,
    (change) => {
      if (change?.reason === "delete") setVersion((current) => current + 1);
    },
  );

  useEffect(() => {
    if (!key || (version === 0 && cache.isFresh(key))) return;
    let cancelled = false;
    fetchSeriesLog(series.id)
      .then((log) => {
        if (!cancelled) cache.keep(key, log);
      })
      .catch((error) => report("SeriesLog load", error));
    return () => {
      cancelled = true;
    };
  }, [key, series.id, version]);

  const log = stored?.log ?? EMPTY_SERIES_LOG;
  const isLoaded = key === null || stored !== undefined;

  const gate = () => {
    if (!auth.isReady) return false;
    if (!key) {
      openSignIn();
      return false;
    }
    return true;
  };

  const { move, undo } = useSeriesMark({
    cursor: log.cursor,
    onLog: setLog,
    run,
    seriesId: series.id,
  });

  const mark = async (request: ProgressRequest) => {
    if (!gate()) return;
    const made = await move(
      request,
      request.kind === "episode" ? localDiaryDate() : null,
    );
    if (!made) return;
    toast(
      <span className="flex items-center gap-3">
        {made.label}
        <button
          className="font-semibold underline underline-offset-2"
          onClick={() => void undo(made)}
          type="button"
        >
          Undo
        </button>
      </span>,
      { duration: 6000 },
    );
  };

  const rate = async (scope: RatingScope, rating: number | null) => {
    if (!gate()) return;
    const result = await run(
      () => setSeriesRatingAction(series.id, scope, rating),
      { key: "rate" },
    );
    if (result) setLog(result.log);
  };

  const setWatchlist = async (active: boolean) => {
    if (!gate() || busy) return;
    const before = log;
    setLog({ ...before, watchlist: active });
    const result = await run(
      () => setSeriesLibraryAction(series.id, "watchlist", active),
      { key: "watchlist" },
    );
    setLog(result ? result.log : before);
  };

  const openLog = () => {
    if (!gate()) return;
    const data = {
      hasAired: series.hasAired,
      log: isLoaded ? log : null,
      posterPath: series.posterPath,
      seriesId: series.id,
      title: series.title,
    };
    if (series.season) {
      void seasonLogSurface.open(openSurface, {
        data: { ...data, season: series.season },
      });
    } else void seriesLogSurface.open(openSurface, { data });
  };

  const value: SeriesLogApi = {
    busy,
    hasAired: series.hasAired,
    isLoaded,
    log,
    mark,
    openLog,
    rate,
    ready: auth.isReady,
    posterPath: series.posterPath,
    seriesId: series.id,
    title: series.title,
    setWatchlist,
    signedIn: key !== null,
  };
  return <SeriesLogContext value={value}>{children}</SeriesLogContext>;
}
