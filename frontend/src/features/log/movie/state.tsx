import { createContext, type ReactNode, use, useEffect, useState } from "react";
import { useGlobalEvent, useStore } from "@omerdlw/core/hooks";
import { report } from "@omerdlw/core/utils";
import { useAuth } from "@/features/auth/provider";
import { REVIEW_EVENTS } from "@guffin/shared/features/reviews/model";
import { createStore } from "@omerdlw/core/utils";
import { createLogCache, useCachedLog, useLogKey } from "@/features/log/cache";
import { getLibraryMarksAction } from "./actions";

import { defineQuery, useQuery } from "@omerdlw/core/data";
import { Icon } from "@/design/primitives/icon";
import {
  EMPTY_MOVIE_LOG,
  type MovieLog,
} from "@guffin/shared/features/log/movie/model";

const cache = createLogCache<MovieLog>("/api/movie/log");

export const fetchMovieLog = cache.fetch;

interface LogChange {
  log?: MovieLog;
  reason?: string;
  tmdbId?: number | null;
}

interface MovieLogState {
  isLoaded: boolean;
  key: string | null;
  log: MovieLog;
  setLog: (log: MovieLog) => void;
}

export function useMovieLogState(movieId: number): MovieLogState {
  const key = useLogKey(movieId);
  const stored = useCachedLog(cache, key);
  const [version, setVersion] = useState(0);

  const setLog = (log: MovieLog) => {
    if (key) cache.keep(key, log);
  };

  useGlobalEvent<LogChange>(key ? REVIEW_EVENTS.CHANGE : null, (change) => {
    if (change?.reason === "like" || change?.reason === "reply") return;
    if (change?.log && change.tmdbId === movieId) setLog(change.log);
    else setVersion((current) => current + 1);
  });

  useEffect(() => {
    if (!key || (version === 0 && cache.isFresh(key))) return;
    let cancelled = false;
    fetchMovieLog(movieId)
      .then((log) => {
        if (!cancelled) cache.keep(key, log);
      })
      .catch((error) => report("MovieLog load", error));
    return () => {
      cancelled = true;
    };
  }, [key, movieId, version]);

  return {
    isLoaded: key === null || stored !== undefined,
    key,
    log: stored?.log ?? EMPTY_MOVIE_LOG,
    setLog,
  };
}

const pillGone = createStore<number | null>(null, { server: null });

export function useLogPillRef(movieId: number) {
  return (node: HTMLElement | null) => {
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) =>
      pillGone.publish(entry && !entry.isIntersecting ? movieId : null),
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (pillGone.getSnapshot() === movieId) pillGone.publish(null);
    };
  };
}

export function useLogPillSeen(movieId: number): boolean {
  return useStore(pillGone, (gone) => gone !== movieId);
}

const MARKS_BATCH = 100;

interface Seen {
  known: boolean;
  watched: ReadonlySet<number>;
}

const NOTHING: Seen = { known: false, watched: new Set() };

const SeenContext = createContext<Seen>(NOTHING);

export const useSeen = () => use(SeenContext);

function batches(ids: readonly number[]): number[][] {
  const out: number[][] = [];
  for (let at = 0; at < ids.length; at += MARKS_BATCH) {
    out.push(ids.slice(at, at + MARKS_BATCH));
  }
  return out;
}

const seenMarksQuery = defineQuery({
  name: "seen-marks",
  load: async ({ account, ids }: { account: string; ids: string }) => {
    const results = await Promise.all(
      batches(ids.split(",").map(Number)).map((batch) =>
        getLibraryMarksAction(batch),
      ),
    );
    const failure = results.find((result) => !result.success);
    if (failure) return failure;
    return {
      account,
      success: true as const,
      watched: new Set(
        results.flatMap((result) => (result.success ? result.watched : [])),
      ),
    };
  },
  staleMs: 0,
  invalidateOn: [REVIEW_EVENTS.CHANGE],
});

export function SeenProvider({
  children,
  ids,
}: {
  children: ReactNode;
  ids: readonly number[];
}) {
  const auth = useAuth();
  const account = auth.isAuthenticated ? (auth.user?.id ?? null) : null;
  const marks = useQuery(
    seenMarksQuery,
    account && ids.length > 0 ? { account, ids: ids.join(",") } : null,
    { keepPrevious: true },
  );
  const watched =
    marks.data?.success && marks.data.account === account
      ? marks.data.watched
      : null;

  const value: Seen = watched ? { known: true, watched } : NOTHING;

  return <SeenContext value={value}>{children}</SeenContext>;
}

export function SeenMark({ id }: { id: number }) {
  const { known, watched } = useSeen();
  if (!known || !watched.has(id)) return null;
  return (
    <span
      aria-label="Seen"
      className="center pointer-events-none absolute top-2 right-2 z-10 size-6 rounded-full bg-watched text-ui-primary-foreground"
      role="img"
    >
      <Icon icon="solar:eye-bold" size={14} />
    </span>
  );
}
