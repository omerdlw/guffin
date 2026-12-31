import { type JSX, useSyncExternalStore } from "react";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { useBackdropPath } from "@/features/detail/artwork";
import { formatCompact } from "@guffin/shared/lib/format";
import { accountHref, titleHref } from "@guffin/shared/lib/site";
import {
  type Library,
  type SeriesProgress,
} from "@guffin/shared/features/home/model";
import { WIDE_SIZES } from "./classes";
import { HomeCount, HomePart, HomeSection } from "./theme";
import { ChapterHead } from "./parts";
import { PosterScrim } from "@/design/primitives/poster-scrim";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";
import { Rail } from "@/design/primitives/rail";

const WIDE_FIT = 3;

const FIGURES = [
  { key: "films", one: "film", many: "films", path: "movies" },
  { key: "series", one: "series", many: "series", path: "series" },
  { key: "watchlist", one: "to watch", many: "to watch", path: "watchlist" },
  { key: "reviews", one: "review", many: "reviews", path: "reviews" },
] as const;

const dayPart = (hour: number) =>
  hour < 5
    ? "Good evening"
    : hour < 12
      ? "Good morning"
      : hour < 18
        ? "Good afternoon"
        : "Good evening";

const noop = () => () => {};

function useGreeting(): string | null {
  return useSyncExternalStore(
    noop,
    () => dayPart(new Date().getHours()),
    () => null,
  );
}

export function HomeGreeting({
  library,
  name,
  username,
}: {
  library: Library;
  name: string;
  username: string;
}): JSX.Element {
  const greeting = useGreeting();
  const first = name.trim().split(/\s+/)[0] ?? name;
  const empty = FIGURES.every((figure) => library[figure.key] === 0);

  return (
    <HomePart
      className="flex flex-wrap items-center gap-x-5 gap-y-1"
      name="greet"
    >
      <span
        className={`text-ui-lg font-semibold text-ui-foreground ${greeting ? "" : "opacity-0"}`}
      >
        {greeting ?? "Welcome back"}, {first}
      </span>
      {empty ? (
        <span className="flex flex-wrap items-center gap-x-3 text-ui-sm text-ui-foreground-muted">
          Your library is empty
        </span>
      ) : (
        <ul className="flex min-w-0 flex-wrap items-center gap-x-2 text-ui-sm text-ui-foreground-muted">
          {FIGURES.map((figure, index) => (
            <li className="flex items-center gap-2" key={figure.key}>
              {index > 0 ? <span aria-hidden="true">·</span> : null}
              <DockLink
                className="inline-flex min-h-11 items-baseline gap-1.5 py-3.5 hover:text-ui-foreground"
                href={`${accountHref(username)}/${figure.path}`}
              >
                <HomeCount
                  className="font-semibold text-ui-foreground tabular-nums"
                  format={formatCompact}
                  index={index}
                  part="figure"
                  value={library[figure.key]}
                />
                {library[figure.key] === 1 ? figure.one : figure.many}
              </DockLink>
            </li>
          ))}
          <li className="max-sm:hidden">
            <DockLink
              aria-label="Open your profile"
              className="inline-flex size-11 items-center justify-center text-ui-foreground-muted hover:text-ui-foreground"
              href={accountHref(username)}
            >
              <span className="inline-flex" data-arrow="">
                <Icon icon="solar:arrow-right-linear" size={14} />
              </span>
            </DockLink>
          </li>
        </ul>
      )}
    </HomePart>
  );
}

function KeepCard({ show }: { show: SeriesProgress }): JSX.Element {
  const path = useBackdropPath("series", show.id, show.backdropPath);
  const place =
    show.season !== null && show.episode !== null
      ? `S${show.season} · E${show.episode}`
      : "Pick up again";
  const share = show.aired > 0 ? Math.min(1, show.watched / show.aired) : 0;
  return (
    <MediaCard
      aspect="video"
      fallbackIcon="solar:clapperboard-play-bold"
      hold={{
        id: show.id,
        kind: show.media,
        posterPath: show.posterPath,
        title: show.title,
      }}
      href={titleHref(show.media, show.id)}
      image={{
        crossOrigin: "anonymous",
        sizes: WIDE_SIZES,
        src:
          tmdbImageUrl("backdrop", path, "w780") ??
          tmdbImageUrl("poster", show.posterPath, "w342"),
      }}
      label={`${show.title}, keep watching`}
      overlay={
        <>
          <PosterScrim className="flex flex-col gap-3 p-4 pt-24">
            <h3 className="truncate font-zuume text-figure uppercase text-(--scrim-ink)">
              {show.title}
            </h3>
            <div className="flex flex-col gap-2">
              <span className="flex min-w-0 items-center justify-between gap-3 text-ui-sm font-medium text-(--scrim-soft) tabular-nums">
                <span className="truncate">{place}</span>
                {show.aired > 0 ? (
                  <span className="shrink-0">
                    {show.watched}/{show.aired}
                  </span>
                ) : null}
              </span>
              {show.aired > 0 ? (
                <span
                  aria-hidden="true"
                  className="block h-1 overflow-hidden rounded-full bg-(--scrim-ink)/25"
                >
                  <span
                    className="block h-full rounded-full bg-(--scrim-ink)"
                    style={{ width: `${Math.round(share * 100)}%` }}
                  />
                </span>
              ) : null}
            </div>
          </PosterScrim>
        </>
      }
    />
  );
}

export function HomeContinue({
  shows,
}: {
  shows: SeriesProgress[];
}): JSX.Element | null {
  if (shows.length === 0) return null;
  return (
    <HomeSection className="flex w-full flex-col" cue="row">
      <ChapterHead title="Keep watching" />
      {shows.length <= WIDE_FIT ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {shows.map((show, index) => (
            <HomePart as="li" index={index} key={show.id} name="slide">
              <KeepCard show={show} />
            </HomePart>
          ))}
        </ul>
      ) : (
        <Rail item="wide" label="Keep watching" part="slide">
          {shows.map((show) => (
            <KeepCard key={show.id} show={show} />
          ))}
        </Rail>
      )}
    </HomeSection>
  );
}
