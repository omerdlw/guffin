import { type JSX, type PointerEvent, use, useRef, useState } from "react";
import { Image } from "@omerdlw/ui-sdk";
import {
  countLabel,
  SERIES_FALLBACK_ICON,
} from "@guffin/shared/features/series/model";
import { formatReleaseDate } from "@guffin/shared/features/detail/model";
import { seasonHref } from "@guffin/shared/lib/site";
import {
  type SeriesDetails,
  tmdbImageSrcSet,
  tmdbImageUrl,
} from "@guffin/shared/lib/tmdb";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { Rail, RailSkeleton } from "@/design/primitives/rail";
import { cn } from "@/design/tokens";
import { backdropAttributes } from "@/lib/backdrop-store";
import { SeasonBadge } from "./marks";
import { RAIL_LIMIT, type SeasonFrames, shiftFor } from "./page.model";

type Season = SeriesDetails["seasons"][number];

const STILL_WIDTHS = ["w300", "w780", "w1280"] as const;
const STILL_SIZES = "(min-width: 640px) 560px, 75vw";

const OPEN = 8 / 3;

const REST = 120;

interface Opened {
  index: number;
  left: number;
  push: number;
  shift: number;
}

function SeasonStill({ path }: { path: string | null }): JSX.Element {
  if (!path)
    return (
      <span className="absolute inset-0 grid place-items-center text-ui-foreground-muted/60">
        <Icon icon={SERIES_FALLBACK_ICON} size={28} />
      </span>
    );
  return (
    <span className="season-still *:size-full">
      <Image
        alt=""
        draggable={false}
        look={{ picture: "object-cover" }}
        radius="none"
        sizes={STILL_SIZES}
        src={tmdbImageUrl("backdrop", path, "w780")}
        srcSet={tmdbImageSrcSet("backdrop", path, STILL_WIDTHS) ?? undefined}
      />
    </span>
  );
}

function SeasonCard({
  aired,
  at,
  onHover,
  onOpen,
  open,
  season,
  seriesId,
  still,
}: {
  aired: number;
  at: number;
  onHover: (seat: HTMLElement) => void;
  onOpen: (seat: HTMLElement) => void;
  open: boolean;
  season: Season;
  seriesId: number;
  still: string | null;
}): JSX.Element {
  const label = `Season ${season.number}`;
  const count =
    season.episodes > 0 ? countLabel(season.episodes, "episode") : null;
  const premiered = formatReleaseDate(season.airDate);

  const hover = (event: PointerEvent<HTMLElement>) => {
    if (open || event.pointerType === "touch" || event.buttons !== 0) return;
    onHover(event.currentTarget);
  };

  return (
    <div className="season-slot aspect-2/3 w-full">
      <div
        className="season-seat relative h-full overflow-hidden rounded-ui-md bg-ui-control"
        data-open={open ? "" : undefined}
        onFocus={({ currentTarget, target }) => {
          if (target.matches(":focus-visible")) onOpen(currentTarget);
        }}
        onPointerEnter={hover}
        onPointerMove={hover}
        style={{ translate: `${at}px` }}
      >
        <SeasonStill path={still} />
        <span
          aria-hidden="true"
          className="season-dim pointer-events-none absolute inset-0 bg-ui-background"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-ui-background/90 via-ui-background/50 to-transparent"
        />
        <SeasonFoot
          count={count}
          number={season.number}
          overview={season.overview}
          premiered={premiered}
        />
        <SeasonBadge last={aired} season={season.number} />
        <DockLink
          {...backdropAttributes(still)}
          aria-label={count ? `${label}, ${count}` : label}
          className="absolute inset-0 rounded-[inherit] ring-1 ring-ui-border ring-inset"
          draggable={false}
          href={seasonHref(seriesId, season.number)}
        />
      </div>
    </div>
  );
}

function SeasonFoot({
  count,
  number,
  overview,
  premiered,
}: {
  count: string | null;
  number: number;
  overview: string | null;
  premiered: string | null;
}): JSX.Element {
  const facts = [count, premiered].filter(Boolean).join(" · ");
  return (
    <div
      aria-hidden="true"
      className="season-foot pointer-events-none absolute bottom-0 left-0 flex items-end gap-6 p-3 text-left sm:p-4"
    >
      <span
        className={cn(
          "font-zuume text-display-sm leading-crop text-ui-foreground tabular-nums",
          count && "season-number",
        )}
      >
        {number}
      </span>
      {count ? (
        <span className="season-count absolute bottom-3 left-3 text-ui-sm font-medium whitespace-nowrap text-ui-foreground/80 tabular-nums sm:bottom-4 sm:left-4">
          {count}
        </span>
      ) : null}
      <div className="season-lines flex min-w-0 flex-1 flex-col gap-1.5">
        {facts ? (
          <span className="truncate text-ui-sm font-medium text-ui-foreground tabular-nums">
            {facts}
          </span>
        ) : null}
        {overview ? (
          <span className="line-clamp-2 text-ui-sm text-pretty text-ui-foreground/75">
            {overview}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function SeasonRail({
  frames,
  part = "still",
  seasons,
  series,
}: {
  frames: Promise<SeasonFrames>;
  part?: string;
  seasons: readonly Season[];
  series: Pick<SeriesDetails, "backdropPath" | "id">;
}): JSX.Element | null {
  const row = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLElement>(null);
  const moving = useRef<number>(undefined);
  const [opened, setOpened] = useState<Opened | null>(null);
  if (seasons.length === 0) return null;
  const { aired, stills } = use(frames);

  const open = (index: number, seat: HTMLElement) => {
    const place = seat.parentElement?.getBoundingClientRect();
    const view = row.current?.getBoundingClientRect();
    if (!place || !view) return;
    setOpened((last) => ({
      index,
      left: track.current?.scrollLeft ?? 0,
      push: place.width * (OPEN - 1),
      shift: shiftFor({
        last: last?.shift ?? 0,
        start: place.left - view.left,
        view: view.width,
        width: place.width * OPEN,
      }),
    }));
  };

  const rest = () => {
    moving.current = undefined;
    if (!row.current || !matchMedia("(hover: hover)").matches) return;
    if (row.current.querySelector(":active, [data-open]")) return;
    const seats = [
      ...row.current.querySelectorAll<HTMLElement>(".season-seat"),
    ];
    const index = seats.findIndex((seat) => seat.matches(":hover"));
    const seat = seats[index];
    if (seat) open(index, seat);
  };

  return (
    <div
      className="w-full"
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) setOpened(null);
      }}
      onPointerLeave={() => setOpened(null)}
      onScrollCapture={({ target }) => {
        window.clearTimeout(moving.current);
        moving.current = window.setTimeout(rest, REST);
        track.current = target as HTMLElement;
        if (!opened) return;
        if (Math.abs(track.current.scrollLeft - opened.left) < 2) return;
        const seat = row.current
          ?.querySelector(":focus-visible")
          ?.closest<HTMLElement>(".season-seat[data-open]");
        if (seat) open(opened.index, seat);
        else setOpened(null);
      }}
      ref={row}
    >
      <Rail item="shelf" label="Seasons" part={part}>
        {seasons.slice(0, RAIL_LIMIT).map((season, index) => (
          <SeasonCard
            aired={aired[season.number] ?? 0}
            at={
              opened
                ? (index > opened.index ? opened.push : 0) - opened.shift
                : 0
            }
            key={season.id}
            onHover={(seat) => {
              if (moving.current === undefined) open(index, seat);
            }}
            onOpen={(seat) => open(index, seat)}
            open={index === opened?.index}
            season={season}
            seriesId={series.id}
            still={stills[season.number] ?? series.backdropPath}
          />
        ))}
      </Rail>
    </div>
  );
}

export function SeasonRailSkeleton({ count }: { count: number }): JSX.Element {
  return <RailSkeleton count={Math.min(count, RAIL_LIMIT)} item="shelf" />;
}
