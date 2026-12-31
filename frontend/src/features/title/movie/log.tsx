import { useTask } from "@/lib/feedback";
import { createContext, type JSX, type ReactNode, use, useState } from "react";
import { useDockActions } from "@omerdlw/core/dock";
import { MOVIE_HERO } from "@/design/tokens";
import { setMovieLibraryAction } from "@/features/log/movie/actions";
import { useLogPillRef, useMovieLogState } from "@/features/log/movie/state";
import {
  movieLogSurface,
  listPickerSurface,
} from "@/features/surfaces/handles";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { useOpenTitle } from "@/features/log/open-title";
import { DetailPart } from "@/features/detail/theme";
import { LogMarks } from "@/features/reviews/marks";
import { INK_STARS, RatingStars } from "@/features/reviews/rating";
import { isReleased, localDiaryDate, yearOf } from "@guffin/shared/lib/format";
import { ActionIcon, ActionLabel } from "@/design/dock/action";
import { Icon } from "@/design/primitives/icon";
import { useSurfacePreload } from "@omerdlw/core/dock";
import { Button, Menu } from "@omerdlw/ui-sdk";
import { COLLECTION_ICONS } from "@/features/detail/page.model";
import {
  applyMovieLibraryChange,
  EMPTY_MOVIE_LOG,
  type MovieLog,
  watchCount,
} from "@guffin/shared/features/log/movie/model";
import { tipProps } from "@/design/primitives/tip";

interface MovieLogApi {
  busy: boolean;
  isLoaded: boolean;
  log: MovieLog;
  movieId: number;
  openLog: () => void;
  posterPath: string | null;
  title: string;
  ready: boolean;
  released: boolean;
  setWatchlist: (active: boolean) => Promise<void>;
  signedIn: boolean;
}

const MovieLogContext = createContext<MovieLogApi>({
  busy: false,
  isLoaded: false,
  log: EMPTY_MOVIE_LOG,
  movieId: 0,
  openLog: () => {},
  posterPath: null,
  title: "",
  ready: false,
  released: true,
  setWatchlist: async () => {},
  signedIn: false,
});

const useMovieLog = () => use(MovieLogContext);

export function MovieLogProvider({
  children,
  movie,
}: {
  children: ReactNode;
  movie: {
    id: number;
    posterPath: string | null;
    releaseDate: string | null;
    title: string;
  };
}): JSX.Element {
  const auth = useAuth();
  const openSignIn = useOpenSignIn();
  const { openSurface } = useDockActions();
  useSurfacePreload(movieLogSurface);
  useOpenTitle({
    ...movie,
    kind: "movie",
    year: yearOf(movie.releaseDate),
  });
  const { isLoaded, key, log, setLog } = useMovieLogState(movie.id);
  const { pending: busy, run } = useTask({
    fallback: "Couldn't update your watchlist. Please try again",
    name: "MovieLog watchlist",
  });
  const [released] = useState(() =>
    isReleased(movie.releaseDate, localDiaryDate()),
  );

  const gate = () => {
    if (!auth.isReady) return false;
    if (!key) {
      openSignIn();
      return false;
    }
    return true;
  };

  const openLog = () => {
    if (!gate()) return;
    void movieLogSurface.open(openSurface, {
      data: {
        log: isLoaded ? log : null,
        movieId: movie.id,
        posterPath: movie.posterPath,
        releaseDate: movie.releaseDate,
        title: movie.title,
      },
    });
  };

  const setWatchlist = async (active: boolean) => {
    if (busy || !gate()) return;
    const before = log;
    setLog({
      ...before,
      library: applyMovieLibraryChange(before.library, "watchlist", active),
    });
    const result = await run(() =>
      setMovieLibraryAction(movie.id, "watchlist", active),
    );
    setLog(result ? { ...before, library: result.state } : before);
  };

  const value = {
    busy,
    isLoaded,
    log,
    movieId: movie.id,
    posterPath: movie.posterPath,
    title: movie.title,
    openLog,
    ready: auth.isReady,
    released,
    setWatchlist,
    signedIn: key !== null,
  };
  return <MovieLogContext value={value}>{children}</MovieLogContext>;
}

export function MovieLogActions({
  children,
}: {
  children?: ReactNode;
}): JSX.Element {
  const {
    busy,
    isLoaded,
    log,
    movieId,
    openLog,
    posterPath,
    ready,
    released,
    setWatchlist,
    signedIn,
    title,
  } = useMovieLog();
  const { openSurface } = useDockActions();
  useSurfacePreload(listPickerSurface);
  const openSignIn = useOpenSignIn();
  const pill = useLogPillRef(movieId);
  const { watched, watchlist } = log.library;
  const disabled = !ready || !isLoaded || busy;

  const watchlistRows = [
    ...(released
      ? [
          {
            icon: <Icon icon={COLLECTION_ICONS.watched.on} size={18} />,
            label: "Move to Watched…",
            onSelect: openLog,
          },
        ]
      : []),
    {
      danger: true,
      icon: <Icon icon="solar:bookmark-minus-bold" size={18} />,
      label: "Remove from Watchlist",
      onSelect: () => void setWatchlist(false),
    },
  ];

  const openLists = () => {
    if (!ready) return;
    if (signedIn) {
      void listPickerSurface.open(openSurface, {
        data: {
          kind: "movie",
          held: { id: movieId, posterPath, title },
        },
      });
    } else openSignIn();
  };

  return (
    <DetailPart className={MOVIE_HERO.actions} name="action">
      <span className={MOVIE_HERO.actionGroup}>
        {children}
        <Button
          {...tipProps("Add to list", { kind: "control" })}
          aria-label="Add to list"
          disabled={!ready}
          icon
          onClick={openLists}
          size="lg"
        >
          <ActionIcon icon={COLLECTION_ICONS.list.off} />
        </Button>
      </span>
      <span className={MOVIE_HERO.actionGroup}>
        {watched ? null : (
          <Menu items={watchlist ? watchlistRows : []}>
            <Button
              disabled={disabled}
              intent={watchlist ? "primary" : "neutral"}
              onClick={watchlist ? undefined : () => void setWatchlist(true)}
              size="lg"
            >
              <ActionIcon
                icon={
                  watchlist
                    ? COLLECTION_ICONS.watchlist.on
                    : COLLECTION_ICONS.watchlist.off
                }
              />
              <ActionLabel>
                {watchlist ? "Watchlist…" : "Watchlist"}
              </ActionLabel>
            </Button>
          </Menu>
        )}
        {released || watched ? (
          <Button
            disabled={!ready || busy}
            intent={watched ? "primary" : "neutral"}
            onClick={openLog}
            ref={pill}
            size="lg"
          >
            <ActionIcon
              icon={
                watched
                  ? COLLECTION_ICONS.watched.on
                  : COLLECTION_ICONS.watched.off
              }
            />
            <WatchedLabel log={log} />
          </Button>
        ) : null}
      </span>
    </DetailPart>
  );
}

function WatchedLabel({ log }: { log: MovieLog }): JSX.Element {
  const rating = log.review?.rating ?? null;
  const reviewed = Boolean(log.review?.content.trim());
  const { liked } = log.library;
  const times = watchCount(log);
  const label = times > 1 ? `${times}x Watched` : "Watched";

  if (times === 0) return <ActionLabel>Watched…</ActionLabel>;
  if (rating === null && !reviewed && !liked)
    return <ActionLabel>{`${label}…`}</ActionLabel>;
  return (
    <span className="flex items-center gap-3">
      <ActionLabel>{label}</ActionLabel>
      {rating === null ? null : (
        <RatingStars {...INK_STARS} rating={rating} size={12} />
      )}
      {reviewed || liked ? (
        <span className="flex items-center gap-2">
          <LogMarks hasReview={reviewed} liked={liked} />
        </span>
      ) : null}
    </span>
  );
}
