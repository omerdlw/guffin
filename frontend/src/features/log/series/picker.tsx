import type { JSX } from "react";
import { Carousel } from "@omerdlw/ui-sdk";
import { cn } from "@/design/tokens";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import type {
  SeasonCard,
  SeriesLog,
} from "@guffin/shared/features/log/series/model";
import {
  type Cursor,
  isWatched,
} from "@guffin/shared/features/log/series/progress";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";
import { SURFACE_SCROLL, SurfacePart } from "@/design/dock/surface";

const GRID = "flex flex-wrap justify-center gap-2";
const CELL = "min-w-0 basis-[calc((100%-1rem)/3)]";
const STRIP = { slide: "w-40", track: "justify-center-safe" };

function Score({ value }: { value: number }): JSX.Element {
  const shown = value.toFixed(1);
  return (
    <span
      aria-label={`Rated ${shown} of 5`}
      className="pointer-events-none absolute top-1.5 inset-s-1.5 flex items-center gap-0.5 rounded-ui-xs bg-ui-background/75 py-0.5 ps-1 pe-1.5 text-ui-xs font-semibold text-ui-foreground tabular-nums"
      role="img"
    >
      <Icon
        className="shrink-0 text-ui-rating"
        icon="solar:star-bold"
        size={12}
      />
      {shown}
    </span>
  );
}

function Tile({
  as = "li",
  checked,
  className = CELL,
  index,
  label,
  onClick,
  rating,
  still,
  sub,
}: {
  as?: "div" | "li";
  checked: boolean;
  className?: string;
  index: number;
  label: string;
  onClick: () => void;
  rating?: number;
  still: string | null;
  sub?: string;
}): JSX.Element {
  return (
    <SurfacePart as={as} className={className} index={index} name="row">
      <MediaCard
        aspect="video"
        fallbackIcon="solar:tv-bold"
        image={{
          sizes: "180px",
          src: tmdbImageUrl("backdrop", still, "w300"),
        }}
        label={label}
        onClick={onClick}
        overlay={
          <>
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0",
                checked ? "bg-ui-background/55" : "bg-ui-background/20",
              )}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-t from-ui-background/85 to-transparent p-2 pt-6 text-left">
              <span className="truncate text-ui-sm font-semibold text-ui-foreground tabular-nums">
                {label}
              </span>
              {sub ? (
                <span className="truncate text-ui-xs text-ui-foreground/80 tabular-nums">
                  {sub}
                </span>
              ) : null}
            </div>
            {checked ? (
              <Icon
                aria-label="Watched"
                className="pointer-events-none absolute top-1.5 inset-e-1.5 text-ui-foreground"
                icon="solar:check-bold"
                size={18}
              />
            ) : null}
            {rating === undefined ? null : <Score value={rating} />}
          </>
        }
      />
    </SurfacePart>
  );
}

export function watchedIn(cursor: Cursor, card: SeasonCard): number {
  return card.episodes.filter((episode) =>
    isWatched(cursor, card.season, episode.number),
  ).length;
}

export function SeasonStrip({
  cursor,
  onOpen,
  ratings,
  seasons,
}: {
  cursor: Cursor;
  onOpen: (season: SeasonCard) => void;
  ratings: SeriesLog["seasonRatings"];
  seasons: readonly SeasonCard[];
}): JSX.Element {
  const current = seasons.findIndex(
    (season) => watchedIn(cursor, season) < season.episodes.length,
  );
  return (
    <Carousel
      align="center"
      aria-label="Seasons"
      arrows={false}
      data-dock-scroll="x"
      defaultIndex={Math.max(current, 0)}
      gap="sm"
      look={STRIP}
    >
      {seasons.map((season, index) => {
        const watched = watchedIn(cursor, season);
        return (
          <Tile
            as="div"
            checked={watched === season.episodes.length}
            className="w-full"
            index={index}
            key={season.season}
            label={season.name}
            onClick={() => onOpen(season)}
            rating={ratings[season.season]}
            still={season.still}
            sub={`${watched} of ${season.episodes.length} watched`}
          />
        );
      })}
    </Carousel>
  );
}

export function EpisodeGrid({
  card,
  cursor,
  onPick,
}: {
  card: SeasonCard;
  cursor: Cursor;
  onPick: (episode: number, watched: boolean) => void;
}): JSX.Element {
  return (
    <div className={cn(SURFACE_SCROLL, "max-h-scroll-lg")}>
      <ul className={GRID}>
        {card.episodes.map((episode, index) => {
          const watched = isWatched(cursor, card.season, episode.number);
          return (
            <Tile
              checked={watched}
              index={index}
              key={episode.number}
              label={`Episode ${episode.number}`}
              onClick={() => onPick(episode.number, watched)}
              still={episode.still}
              sub={episode.name}
            />
          );
        })}
      </ul>
    </div>
  );
}
