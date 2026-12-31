import type { JSX } from "react";
import { cn, RADIUS, UNDERLINE_HOVER } from "@/design/tokens";
import { pluralize } from "@guffin/shared/lib/format";
import { reviewHref, seriesHref } from "@guffin/shared/lib/site";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { isRated, REVIEW_ICON } from "@guffin/shared/features/reviews/model";
import { RatingStars } from "@/features/reviews/rating";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";
import {
  episodeRanges,
  isCounted,
  isFinished,
  type SeasonStretch,
  type SeriesJourney,
} from "@guffin/shared/features/diary/model";

const DAY = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const day = (date: string) => new Date(`${date}T00:00:00Z`);

const KEY = [
  { label: "This month", tone: "bg-ui-primary" },
  { label: "Earlier", tone: "bg-ui-primary/30" },
  { label: "Left", tone: "bg-ui-control" },
] as const;

const gapFor = (total: number): string =>
  total <= 30 ? "gap-0.5" : total <= 70 ? "gap-px" : "gap-0";

function Strip({ stretch }: { stretch: SeasonStretch }): JSX.Element {
  const { before, finishedOn, now, season, total } = stretch;
  const current = new Set(now);
  const earlier = new Set(before);
  const left = total - current.size - earlier.size;
  const finished = isFinished(stretch);
  const state = finished
    ? ["Finished", finishedOn && DAY.format(day(finishedOn))]
        .filter(Boolean)
        .join(" ")
    : `${left} left`;
  const label = `Season ${season}: ${episodeRanges(now)} this month, ${state.toLowerCase()}`;

  return (
    <div className="flex flex-col gap-1.5">
      <div
        aria-label={label}
        className={cn("flex h-3 overflow-hidden rounded-mark", gapFor(total))}
        role="img"
      >
        {Array.from({ length: total }, (_, at) => (
          <span
            className={cn(
              "min-w-0 flex-1",
              current.has(at + 1)
                ? "bg-ui-primary"
                : earlier.has(at + 1)
                  ? "bg-ui-primary/30"
                  : "bg-ui-control",
            )}
            key={at}
          />
        ))}
      </div>
      <p className="flex justify-between gap-3 text-ui-xs text-ui-foreground-muted tabular-nums">
        <span className="min-w-0 truncate">
          Season {season}
          {finished ? null : ` · ${episodeRanges(now)}`}
        </span>
        <span className="shrink-0">{state}</span>
      </p>
    </div>
  );
}

function Journey({
  journey,
  username,
}: {
  journey: SeriesJourney;
  username: string;
}): JSX.Element {
  const href = journey.hasReview
    ? reviewHref("series", journey.tmdbId, username)
    : seriesHref(journey.tmdbId);
  const days = DAY.formatRange(day(journey.firstDay), day(journey.lastDay));
  const when = isCounted(journey)
    ? `${pluralize(journey.watched, "episode")} · ${days}`
    : journey.seasons.every(({ finishedOn }) => finishedOn)
      ? null
      : days;

  return (
    <li className="flex min-w-0 gap-4" data-scene-part="entry">
      <div className="w-20 shrink-0 self-start">
        <MediaCard
          fallbackIcon="solar:tv-bold"
          hold={{
            id: journey.tmdbId,
            kind: "series",
            posterPath: journey.posterPath,
            title: journey.title,
          }}
          href={href}
          image={{
            sizes: "80px",
            src: tmdbImageUrl("poster", journey.posterPath, "w185"),
          }}
          label={journey.title}
          radius={RADIUS.sm}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <DockLink
            className={`truncate text-ui-md font-semibold text-ui-foreground ${UNDERLINE_HOVER}`}
            href={href}
          >
            {journey.title}
          </DockLink>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ui-xs text-ui-foreground-muted tabular-nums">
            {when ? <span>{when}</span> : null}
            {isRated(journey.rating) ? (
              <RatingStars rating={journey.rating} size={11} />
            ) : null}
            {journey.liked ? (
              <Icon
                aria-label="Liked"
                className="text-liked"
                icon="solar:heart-bold"
                size={13}
              />
            ) : null}
            {journey.hasReview ? (
              <Icon aria-label="Reviewed" icon={REVIEW_ICON} size={13} />
            ) : null}
            {journey.isRewatch ? (
              <Icon aria-label="Rewatch" icon="solar:restart-bold" size={13} />
            ) : null}
          </div>
        </div>
        {journey.seasons.map((stretch) => (
          <Strip key={stretch.season} stretch={stretch} />
        ))}
      </div>
    </li>
  );
}

export function SeriesJourneys({
  journeys,
  username,
}: {
  journeys: readonly SeriesJourney[];
  username: string;
}): JSX.Element {
  return (
    <div className="flex flex-col gap-6" data-scene-part="calendar">
      <ul
        aria-label="Strip colors"
        className="flex gap-4 text-ui-xs text-ui-foreground-muted"
      >
        {KEY.map(({ label, tone }) => (
          <li className="flex items-center gap-1.5" key={label}>
            <span
              aria-hidden="true"
              className={cn("size-2 rounded-mark", tone)}
            />
            {label}
          </li>
        ))}
      </ul>
      <ul className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        {journeys.map((journey) => (
          <Journey journey={journey} key={journey.tmdbId} username={username} />
        ))}
      </ul>
    </div>
  );
}
