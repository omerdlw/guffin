import { useCardDeparture } from "@/features/account/ahead";
import { type ComponentProps, type JSX, useState } from "react";
import type { AmbientPalette } from "@omerdlw/core/ambient";
import { useDockActions, useDockTheme } from "@omerdlw/core/dock";
import { usePage } from "@omerdlw/core/kernel";

import {
  describeReviewStats,
  useReviewsPager,
  useReviewsSwitch,
  type ReviewsPager,
} from "@/features/reviews/controls";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { type MovieArtwork } from "@guffin/shared/features/movie/model";
import { detailSwatch } from "@guffin/shared/features/detail/model";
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
import { backdropKey, carriedPicture } from "@/lib/backdrop-store";
import { useSurfacePreload } from "@omerdlw/core/dock";
import { standsBeside } from "@/motion/choreography/hand-off";
import { useAuth } from "@/features/auth/provider";
import { REVIEW_ICON } from "@guffin/shared/features/reviews/model";
import { isReleased, localDiaryDate } from "@guffin/shared/lib/format";
import { useLogPillSeen, useMovieLogState } from "@/features/log/movie/state";
import {
  movieLogSurface,
  watchProvidersSurface,
} from "@/features/surfaces/handles";
import { DockAction } from "@/design/dock/surface";

function MovieAction({
  extra = null,
  hasProviders,
  pager = null,
  releaseDate = null,
  reviews = false,
  movieId,
  onOpenProviders,
  posterPath = null,
  title,
}: {
  extra?: JSX.Element | null;
  hasProviders: boolean;
  movieId: number;
  onOpenProviders: () => void;
  pager?: ReviewsPager | null;
  posterPath?: string | null;
  releaseDate?: string | null;
  reviews?: boolean;
  title: string;
}): JSX.Element | null {
  const auth = useAuth();
  const { slots } = useDockTheme();
  const { openSurface } = useDockActions();
  useSurfacePreload(movieLogSurface);
  const { isLoaded, key, log } = useMovieLogState(movieId);
  const pillSeen = useLogPillSeen(movieId);
  const userId = key ? (auth.user?.id ?? null) : null;
  const [released] = useState(() =>
    isReleased(releaseDate ?? null, localDiaryDate()),
  );

  const openEditor = () => {
    void movieLogSurface.open(openSurface, {
      data: { log, movieId, posterPath, releaseDate, title },
    });
  };

  if (!auth.isReady) return null;

  const button = (
    props: Omit<ComponentProps<typeof TitleDockButton>, "className">,
    wide = false,
  ) => (
    <TitleDockButton
      className={wide ? "w-full" : slots.actionFill}
      {...props}
    />
  );

  const more =
    reviews && pager && pager.left > 0
      ? button(moreReviews(pager), !userId)
      : null;

  const providers = reviews
    ? more
    : hasProviders
      ? button(
          {
            icon: "solar:tv-bold",
            label: "Where to watch?",
            onClick: onOpenProviders,
          },
          !userId,
        )
      : null;

  const wrap = (content: JSX.Element | null) =>
    content || extra ? (
      <DockAction>
        {extra}
        {content}
      </DockAction>
    ) : null;

  if (!userId || (pillSeen && !reviews)) return wrap(providers);

  const write = button(
    {
      disabled: !isLoaded || (!released && !log.library.watched),
      icon: REVIEW_ICON,
      label: log.review
        ? "Edit Review"
        : log.library.watched
          ? "Review"
          : "Log",
      onClick: openEditor,
    },
    !providers,
  );

  if (!providers) return wrap(write);
  return wrap(
    <div className={slots.actionRow}>
      {write}
      {providers}
    </div>,
  );
}

const MOVIE_FALLBACK_ICON = "solar:clapperboard-play-bold";

export function MoviePageChrome({
  description,
  hasProviders,
  movie,
  palette = null,
  releaseDate = null,
  reviews = false,
}: {
  description: string;
  hasProviders: boolean;
  movie: MovieArtwork;
  palette?: AmbientPalette | null;
  releaseDate?: string | null;
  reviews?: boolean;
}): null {
  const posterPath = movie.posterPath;
  const backdropPath = useBackdropPath("movie", movie.id, movie.backdropPath);
  const poster = tmdbImageUrl("poster", posterPath, "w500");
  const swatch = detailSwatch(backdropPath, posterPath);

  const defaultBackdrop = usePinnedBackdrop(
    "movie",
    movie.id,
    movie.backdropPath,
  );

  useBackdropMenu({
    fallback: defaultBackdrop,
    id: movie.id,
    kind: "movie",
  });

  const { openSurface } = useDockActions();
  useSurfacePreload(watchProvidersSurface);
  const pager = useReviewsPager();
  const board = reviews ? pager : null;
  const choice = useReviewsSwitch();
  const action = choice ? (
    <DockAction>{choice}</DockAction>
  ) : (
    <MovieAction
      hasProviders={hasProviders}
      reviews={reviews}
      pager={board}
      posterPath={posterPath}
      movieId={movie.id}
      releaseDate={releaseDate}
      onOpenProviders={() =>
        void watchProvidersSurface.open(openSurface, {
          data: {
            movieId: movie.id,
            title: movie.title,
          },
        })
      }
      title={movie.title}
    />
  );

  const departure = useCardDeparture();

  usePage({
    title: movie.title,
    dock: {
      action,
      description:
        (board ? describeReviewStats(board.stats) : description) || undefined,
      icon: poster ?? MOVIE_FALLBACK_ICON,
      name: `movie-${movie.id}`,
      targetPath: departure && standsBeside(departure) ? undefined : departure,
    },
  });
  useTitleLight(
    swatch,
    palette,
    carriedPicture(backdropKey("movie", movie.id))?.palette,
  );

  return null;
}
