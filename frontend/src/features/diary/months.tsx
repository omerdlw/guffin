import { type JSX, useTransition } from "react";
import { useRouter } from "@/lib/router";
import { cn } from "@/design/tokens";
import { deleteDiaryEntryAction } from "@/features/log/movie/actions";
import { Star } from "@/features/reviews/rating";
import { isRated } from "@guffin/shared/features/reviews/model";
import { PosterMarks } from "@/features/reviews/marks";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { pluralize } from "@guffin/shared/lib/format";
import { movieHref, reviewHref } from "@guffin/shared/lib/site";
import {
  type DiaryEntry,
  isCounted,
  type SeriesJourney,
} from "@guffin/shared/features/diary/model";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";
import { tipProps } from "@/design/primitives/tip";
import { SeriesJourneys } from "./journey";
import {
  DRAWER_HOST,
  DrawerRemove,
  PosterDrawer,
} from "@/features/library/drawer";
import { EmptyLine } from "@/design/primitives/empty-line";
import { scrollPage } from "@/motion/core/scroll";

const MONTH_NAME = new Intl.DateTimeFormat("en-US", {
  month: "long",
  timeZone: "UTC",
});

const DAY = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
  weekday: "short",
});

const TILE_SIZES = "(min-width: 1024px) 180px, (min-width: 640px) 28vw, 46vw";

const WEEKDAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
});

const dayId = (date: string) => `diary-${date}`;

function poster(path: string | null, sizes: string) {
  return {
    sizes,
    src: tmdbImageUrl("poster", path, "w185"),
    srcSet: tmdbImageSrcSet("poster", path, ["w92", "w185"]) ?? undefined,
  };
}

type Media = "movie" | "series";

function entryMeta({ tags, watchedWith }: DiaryEntry): string {
  return [
    tags.map((tag) => `#${tag}`).join(" "),
    watchedWith.length ? `with ${watchedWith.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function groupByDate(
  entries: readonly DiaryEntry[],
): Map<string, DiaryEntry[]> {
  const days = new Map<string, DiaryEntry[]>();
  for (const entry of entries) {
    const day = days.get(entry.watchedOn);
    if (day) day.push(entry);
    else days.set(entry.watchedOn, [entry]);
  }
  return days;
}

function Summary({
  days,
  entries,
  journeys,
  media,
}: {
  days: number;
  entries: readonly DiaryEntry[];
  journeys: readonly SeriesJourney[];
  media: Media;
}): JSX.Element {
  const rated = entries.flatMap((entry) =>
    isRated(entry.rating) ? [entry.rating] : [],
  );
  const average = rated.length
    ? rated.reduce((sum, value) => sum + value, 0) / rated.length
    : null;
  const watched = entries.flatMap<{ isRewatch: boolean }>(
    (entry) => entry.episodes ?? [entry],
  );
  const counted = journeys.every(isCounted);
  const rewatches = (counted ? watched : journeys).filter(
    (item) => item.isRewatch,
  ).length;
  const parts = [
    media === "movie"
      ? pluralize(watched.length, "film")
      : counted
        ? pluralize(watched.length, "episode")
        : pluralize(journeys.length, "series", "series"),
    pluralize(days, "day"),
    rewatches ? pluralize(rewatches, "rewatch", "rewatches") : null,
  ].filter(Boolean);

  return (
    <p className="flex flex-wrap items-center gap-x-2 text-ui-sm text-ui-foreground-muted tabular-nums">
      {parts.map((part, index) => (
        <span key={part}>
          {index > 0 ? (
            <span
              aria-hidden="true"
              className="mr-2 text-ui-foreground-muted/60"
            >
              ·
            </span>
          ) : null}
          {part}
        </span>
      ))}
      {average !== null ? (
        <span className="inline-flex items-center gap-1">
          <span aria-hidden="true" className="mr-1 text-ui-foreground-muted/60">
            ·
          </span>
          <Star fill={1} size={11} />
          {average.toFixed(1)} average
        </span>
      ) : null}
    </p>
  );
}

function Step({
  direction,
  href,
}: {
  direction: "next" | "previous";
  href: string | null;
}): JSX.Element {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const next = direction === "next";

  return (
    <button
      aria-busy={pending || undefined}
      aria-label={
        next ? "Next month in the diary" : "Previous month in the diary"
      }
      className={cn(
        "center size-ui-sm rounded-ui-sm",
        href
          ? "text-ui-foreground-muted hover:bg-ui-control hover:text-ui-foreground"
          : "text-ui-foreground-muted/60 disabled:opacity-40",
      )}
      disabled={!href}
      onClick={() => href && startTransition(() => router.replace(href))}
      type="button"
    >
      <Icon
        icon={
          next ? "solar:alt-arrow-right-linear" : "solar:alt-arrow-left-linear"
        }
        size={16}
      />
    </button>
  );
}

function Header({
  days,
  entries,
  journeys,
  media,
  month,
  next,
  previous,
}: {
  days: number;
  entries: readonly DiaryEntry[];
  journeys: readonly SeriesJourney[];
  media: Media;
  month: string;
  next: string | null;
  previous: string | null;
}): JSX.Element {
  return (
    <header className="flex flex-col gap-2" data-scene-part="header">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-baseline gap-2 font-zuume text-figure uppercase">
          <span className="text-ui-foreground">
            {MONTH_NAME.format(new Date(`${month}-01T00:00:00Z`))}
          </span>
          <span className="text-ui-foreground-muted/60 tabular-nums">
            {month.slice(0, 4)}
          </span>
        </h2>
        <div className="flex gap-1">
          <Step direction="previous" href={previous} />
          <Step direction="next" href={next} />
        </div>
      </div>
      {entries.length > 0 ? (
        <Summary
          days={days}
          entries={entries}
          journeys={journeys}
          media={media}
        />
      ) : null}
    </header>
  );
}

function DayBars({
  byDate,
  month,
  onPick,
}: {
  byDate: ReadonlyMap<string, DiaryEntry[]>;
  month: string;
  onPick: (date: string) => void;
}): JSX.Element {
  const [year, index] = month.split("-").map(Number) as [number, number];
  const length = new Date(Date.UTC(year, index, 0)).getUTCDate();
  const peak = Math.max(1, ...[...byDate.values()].map((day) => day.length));

  return (
    <nav aria-label="Days of the month" data-scene-part="calendar">
      <ol className="flex h-12 items-end gap-0.5">
        {Array.from({ length }, (_, at) => {
          const date = `${month}-${String(at + 1).padStart(2, "0")}`;
          const count = byDate.get(date)?.length ?? 0;
          const label = `${DAY.format(new Date(`${date}T00:00:00Z`))}: ${
            count ? pluralize(count, "film") : "nothing"
          }`;

          return (
            <li className="flex h-full min-w-0 flex-1" key={date}>
              <button
                aria-label={label}
                className="group/bar flex h-full w-full items-end"
                disabled={!count}
                onClick={() => onPick(date)}
                {...tipProps(label)}
                type="button"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "w-full rounded-mark",
                    count
                      ? "bg-ui-primary/40 group-hover/bar:bg-ui-primary"
                      : "bg-ui-control",
                  )}
                  style={{
                    height: count ? `${25 + (count / peak) * 75}%` : "8%",
                  }}
                />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Tile({
  entry,
  isOwner,
  username,
}: {
  entry: DiaryEntry;
  isOwner: boolean;
  username: string;
}): JSX.Element {
  const href = entry.hasReview
    ? reviewHref("movie", entry.tmdbId, username)
    : movieHref(entry.tmdbId);
  const label = entry.year ? `${entry.title} (${entry.year})` : entry.title;
  const meta = entryMeta(entry);

  return (
    <li className={DRAWER_HOST} data-scene-part="entry">
      <MediaCard
        fallbackIcon="solar:clapperboard-play-bold"
        fallbackIconSize={20}
        hold={{
          id: entry.tmdbId,
          kind: "movie",
          posterPath: entry.posterPath,
          title: entry.title,
        }}
        href={href}
        image={poster(entry.posterPath, TILE_SIZES)}
        label={label}
        overlay={
          <PosterMarks
            hasReview={entry.hasReview}
            isRewatch={entry.isRewatch}
            liked={entry.liked}
            rating={entry.rating}
            tint={entry.tint}
          />
        }
        tooltip={meta ? `${label} · ${meta}` : label}
      />
      {isOwner ? (
        <PosterDrawer marked>
          <DrawerRemove
            label={`Remove ${entry.title} from the diary`}
            question={{
              action: "Remove",
              description: "This diary entry is removed for good",
              title: `Remove ${entry.title}?`,
            }}
            remove={() => deleteDiaryEntryAction(entry.id)}
            tip="Remove from diary"
          />
        </PosterDrawer>
      ) : null}
    </li>
  );
}

function Journal({
  byDate,
  isOwner,
  month,
  username,
}: {
  byDate: ReadonlyMap<string, DiaryEntry[]>;
  isOwner: boolean;
  month: string;
  username: string;
}): JSX.Element {
  const pick = (date: string) => {
    const target = document.getElementById(dayId(date));
    if (!target) return;
    const top =
      target.getBoundingClientRect().top +
      window.scrollY -
      parseFloat(getComputedStyle(target).scrollMarginTop);
    scrollPage(top);
  };

  return (
    <div className="flex flex-col gap-10">
      <DayBars byDate={byDate} month={month} onPick={pick} />
      <ol className="flex flex-col gap-10">
        {[...byDate].map(([day, entries]) => {
          const date = new Date(`${day}T00:00:00Z`);
          return (
            <li
              className="grid scroll-mt-22 grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:gap-6"
              id={dayId(day)}
              key={day}
            >
              <time
                className="flex items-baseline gap-2 self-start sm:sticky sm:top-22 sm:flex-col sm:items-start sm:gap-1"
                dateTime={day}
              >
                <span className="font-zuume text-figure text-ui-foreground tabular-nums">
                  {date.getUTCDate()}
                </span>
                <span className="text-ui-xs tracking-label uppercase text-ui-foreground-muted">
                  {WEEKDAY.format(date)}
                </span>
              </time>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {entries.map((entry) => (
                  <Tile
                    entry={entry}
                    isOwner={isOwner}
                    key={entry.id}
                    username={username}
                  />
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function DiaryMonthView({
  empty,
  entries,
  isOwner,
  journeys = [],
  media = "movie",
  month,
  next,
  previous,
  username,
}: {
  empty: string;
  entries: readonly DiaryEntry[];
  isOwner: boolean;
  journeys?: SeriesJourney[];
  media?: Media;
  month: string;
  next: string | null;
  previous: string | null;
  username: string;
}): JSX.Element {
  const byDate = groupByDate(entries);

  return (
    <section className="flex flex-col gap-8" data-section="diary">
      <Header
        days={byDate.size}
        entries={entries}
        journeys={journeys}
        media={media}
        month={month}
        next={next}
        previous={previous}
      />
      {entries.length === 0 ? (
        <EmptyLine>{empty}</EmptyLine>
      ) : media === "series" ? (
        <SeriesJourneys journeys={journeys} username={username} />
      ) : (
        <Journal
          byDate={byDate}
          isOwner={isOwner}
          month={month}
          username={username}
        />
      )}
    </section>
  );
}
