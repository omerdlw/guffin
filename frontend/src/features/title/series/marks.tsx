import type { JSX } from "react";
import { Button } from "@omerdlw/ui-sdk";
import { RatingStars } from "@/features/reviews/rating";
import { useSeriesLog } from "@/features/log/series/state";
import { isWatched } from "@guffin/shared/features/log/series/progress";
import { Icon } from "@/design/primitives/icon";
import { ActionIcon } from "@/design/dock/action";
import { COLLECTION_ICONS } from "@/features/detail/page.model";
import { tipProps } from "@/design/primitives/tip";

export function SeasonBadge({
  last,
  season,
}: {
  last: number;
  season: number;
}): JSX.Element | null {
  const { log } = useSeriesLog();
  const watched = last > 0 && isWatched(log.cursor, season, last);
  const rating = log.seasonRatings[season] ?? null;
  if (!watched && rating === null) return null;
  return (
    <span className="pointer-events-none absolute top-2 right-2 flex items-center gap-1.5 rounded-ui-xs bg-ui-background/70 px-2 py-1 text-ui-foreground">
      {rating === null ? null : <RatingStars rating={rating} size={11} />}
      {watched ? (
        <Icon
          aria-label="Watched"
          icon={COLLECTION_ICONS.watched.on}
          size={14}
        />
      ) : null}
    </span>
  );
}

export function EpisodeMark({
  episode,
  name,
  season,
}: {
  episode: number;
  name: string;
  season: number;
}): JSX.Element {
  const { busy, isLoaded, log, mark, ready } = useSeriesLog();
  const watched = isWatched(log.cursor, season, episode);
  const label = watched
    ? `Unmark ${name} as watched`
    : `Mark ${name} as watched`;

  return (
    <span className="pointer-events-none absolute top-2 right-2 z-10">
      <Button
        {...tipProps(watched ? "Unmark" : "Mark as watched", {
          kind: "control",
        })}
        aria-label={label}
        aria-pressed={watched}
        className="pointer-events-auto bg-ui-background/70"
        disabled={!ready || !isLoaded || busy}
        icon
        onClick={() =>
          void mark(
            watched
              ? { episode, kind: "unmark", season }
              : { episode, kind: "episode", season },
          )
        }
        size="sm"
      >
        <ActionIcon
          className={watched ? "text-ui-primary" : undefined}
          icon={
            watched ? COLLECTION_ICONS.watched.on : COLLECTION_ICONS.watched.off
          }
          size={16}
        />
      </Button>
    </span>
  );
}
