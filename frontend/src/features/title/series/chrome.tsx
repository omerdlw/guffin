import { useCardDeparture } from "@/features/account/ahead";
import { type JSX } from "react";
import type { AmbientPalette } from "@omerdlw/core/ambient";
import { useDockActions, useDockTheme } from "@omerdlw/core/dock";
import { usePage } from "@omerdlw/core/kernel";
import { detailSwatch } from "@guffin/shared/features/detail/model";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";

import {
  type Aired,
  isWatched,
  ringState,
} from "@guffin/shared/features/log/series/progress";
import {
  SERIES_FALLBACK_ICON,
  type SeriesArtworkKey,
  seriesArtworkKey,
} from "@guffin/shared/features/series/model";
import {
  useBackdropMenu,
  useBackdropPath,
  usePinnedBackdrop,
} from "@/features/detail/artwork";
import {
  moreReviews,
  TitleDockButton,
  useTitleLight,
} from "@/features/title/shared/dock";
import { COLLECTION_ICONS } from "@/features/detail/page.model";
import { DockAction } from "@/design/dock/surface";
import { useSurfacePreload } from "@omerdlw/core/dock";
import { useSeriesLog, useStoredSeriesLog } from "@/features/log/series/state";
import { ProgressIcon } from "@/design/dock/progress-icon";
import {
  describeReviewStats,
  type ReviewsPager,
  useReviewsPager,
  useReviewsSwitch,
} from "@/features/reviews/controls";
import { REVIEW_ICON } from "@guffin/shared/features/reviews/model";
import { watchProvidersSurface } from "@/features/surfaces/handles";

type StoredLog = NonNullable<ReturnType<typeof useStoredSeriesLog>>;

function progressOf(log: StoredLog, aired: readonly Aired[] | undefined) {
  if (aired) return ringState(aired, log.cursor);
  if (log.airedTotal <= 0 || log.watchedCount <= 0) return null;
  return {
    done: log.completed,
    percent: Math.floor((log.watchedCount / log.airedTotal) * 100),
  };
}

function SeriesDockIcon({
  aired,
  poster,
  seriesId,
}: {
  aired?: readonly Aired[];
  poster: string;
  seriesId: number;
}): JSX.Element {
  const log = useStoredSeriesLog(seriesId);
  const ring = log && progressOf(log, aired);
  if (!ring)
    return (
      <div
        className="size-12 shrink-0 rounded-ui-sm bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url("${poster}")` }}
      />
    );
  return <ProgressIcon done={ring.done} percent={ring.percent} src={poster} />;
}

function useReviewsAction(pager: ReviewsPager | null): JSX.Element | undefined {
  const { busy, hasAired, isLoaded, log, openLog, ready, signedIn } =
    useSeriesLog();
  const { slots } = useDockTheme();
  if (!ready) return undefined;

  const more = pager !== null && pager.left > 0;
  if (!signedIn && !more) return undefined;
  const wide = !signedIn || !more;
  const width = wide ? "w-full" : slots.actionFill;

  const write = signedIn ? (
    <TitleDockButton
      className={width}
      disabled={!isLoaded || !hasAired || busy}
      icon={REVIEW_ICON}
      label={log.review?.content.trim() ? "Edit Review" : "Review"}
      onClick={openLog}
    />
  ) : null;
  const rest = more ? (
    <TitleDockButton className={width} {...moreReviews(pager)} />
  ) : null;

  return (
    <DockAction>
      {wide ? (
        (write ?? rest)
      ) : (
        <div className={slots.actionRow}>
          {write}
          {rest}
        </div>
      )}
    </DockAction>
  );
}

interface Season {
  episodes: readonly number[];
  number: number;
}

function useSeasonAction(season: Season | undefined): JSX.Element | undefined {
  const { busy, isLoaded, log, openLog, ready } = useSeriesLog();
  if (!season || season.number < 1 || season.episodes.length === 0)
    return undefined;

  const { episodes, number } = season;
  const watched = episodes.filter((episode) =>
    isWatched(log.cursor, number, episode),
  ).length;
  const label =
    watched === 0
      ? "Watched…"
      : watched === episodes.length
        ? "100% Watched"
        : `${Math.floor((watched / episodes.length) * 100)}% Watched`;

  return (
    <DockAction>
      <TitleDockButton
        className="w-full"
        disabled={!ready || !isLoaded || busy}
        icon={
          watched > 0
            ? COLLECTION_ICONS.watched.on
            : COLLECTION_ICONS.watched.off
        }
        label={label}
        onClick={openLog}
      />
    </DockAction>
  );
}

export function SeriesPageChrome({
  aired,
  artwork,
  description,
  hasProviders = false,
  name,
  palette = null,
  poster,
  reviews = false,
  season,
  series,
  title,
}: {
  aired?: readonly Aired[];
  artwork: SeriesArtworkKey;
  description: string;
  hasProviders?: boolean;
  name?: string;
  palette?: AmbientPalette | null;
  poster?: string | null;
  reviews?: boolean;
  season?: Season;
  title?: string;
  series: {
    backdropPath: string | null;
    id: number;
    posterPath: string | null;
    title: string;
  };
}): null {
  const backdropPath = useBackdropPath(
    artwork.kind,
    artwork.id,
    series.backdropPath,
  );
  const posterPath = series.posterPath;
  const defaultBackdrop = usePinnedBackdrop(
    artwork.kind,
    artwork.id,
    series.backdropPath,
  );
  useBackdropMenu({
    carried:
      artwork.kind === "series"
        ? undefined
        : { ...seriesArtworkKey(series.id), path: series.backdropPath },
    fallback: defaultBackdrop,
    id: artwork.id,
    kind: artwork.kind,
  });
  const swatch = detailSwatch(backdropPath, posterPath);
  const { openSurface } = useDockActions();
  useSurfacePreload(watchProvidersSurface);
  const pager = useReviewsPager();
  const board = reviews ? pager : null;
  const reviewsAction = useReviewsAction(board);
  const seasonAction = useSeasonAction(season);
  const choice = useReviewsSwitch();
  const watch = choice ? (
    <DockAction>{choice}</DockAction>
  ) : hasProviders ? (
    <DockAction>
      <TitleDockButton
        className="w-full"
        icon="solar:tv-bold"
        label="Where to watch?"
        onClick={() =>
          void watchProvidersSurface.open(openSurface, {
            data: {
              kind: "series",
              movieId: series.id,
              title: series.title,
            },
          })
        }
      />
    </DockAction>
  ) : undefined;
  const departure = useCardDeparture();

  const posterUrl = tmdbImageUrl("poster", poster ?? series.posterPath, "w500");
  const icon = posterUrl ? (
    <SeriesDockIcon aired={aired} poster={posterUrl} seriesId={series.id} />
  ) : (
    SERIES_FALLBACK_ICON
  );

  usePage({
    title: title ?? series.title,
    dock: {
      action: reviews ? reviewsAction : season ? seasonAction : watch,
      description:
        (board ? describeReviewStats(board.stats) : description) || undefined,
      icon,
      name: name ?? `series-${series.id}`,
      targetPath: departure,
    },
  });
  useTitleLight(swatch, palette);

  return null;
}
