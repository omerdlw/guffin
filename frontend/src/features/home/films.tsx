import { type JSX, type ReactNode, useState } from "react";
import { Segmented } from "@omerdlw/ui-sdk";
import { RADIUS, UNDERLINE_HOVER, LABEL } from "@/design/tokens";
import { HOME } from "./classes";
import { AvatarStack } from "@/features/follows/social-proof";
import { formatCompact, formatReleaseDay } from "@guffin/shared/lib/format";
import { titleHref } from "@guffin/shared/lib/site";
import {
  CANON_LIMIT,
  EXTRA_MIN,
  type HomeTitle,
  type PopularTitle,
  type RatedTitle,
  type RisingTitle,
  type ShowingFilm,
  WATCH_LIMIT,
} from "@guffin/shared/features/home/model";
import { CAPTION_CLASS } from "./classes";
import { HomeCount, HomePart, HomeSection, HomeSwap } from "./theme";
import {
  Chapter,
  TitleName,
  TitlePoster,
  titleKey,
  toAvatarPeople,
  useSlideCue,
} from "./parts";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { segment } from "@/design/primitives/segment";

type WatchShelf =
  "popular" | "rising" | "theatres" | "soon" | "trending" | "top";

const WATCH_GRID = "grid grid-cols-3 gap-3 sm:gap-4 lg:grid-cols-6";
const WATCH_SIZES = "(min-width: 1024px) 15vw, 30vw";

function PopularCaption({ film }: { film: PopularTitle }): JSX.Element {
  return (
    <span className={CAPTION_CLASS}>
      {film.faces.length > 0 ? (
        <span className="max-sm:hidden">
          <AvatarStack people={toAvatarPeople(film.faces)} size={16} />
        </span>
      ) : (
        <Icon icon="solar:eye-bold" size={12} />
      )}
      <span className="shrink-0">{formatCompact(film.members)}</span>
      {film.rating ? (
        <span className="ml-auto inline-flex shrink-0 items-center gap-0.5">
          <Icon className="text-ui-rating" icon="solar:star-bold" size={11} />
          {film.rating.toFixed(1)}
        </span>
      ) : null}
    </span>
  );
}

function RisingCaption({ film }: { film: RisingTitle }): JSX.Element {
  return (
    <span className={CAPTION_CLASS}>
      <Icon icon="solar:eye-bold" size={12} />
      <span className="truncate">
        {formatCompact(film.week)} watching this week
      </span>
    </span>
  );
}

function Ticket({
  film,
  shelf,
}: {
  film: ShowingFilm;
  shelf: WatchShelf;
}): JSX.Element {
  const date = film.releaseDate ? formatReleaseDay(film.releaseDate) : null;
  const waiting = film.waiting > 0 ? formatCompact(film.waiting) : null;
  const big = date ?? waiting ?? "Now";
  const small =
    shelf === "theatres"
      ? "In theatres"
      : waiting
        ? `${waiting} want to see`
        : "Release day";

  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="truncate font-zuume text-figure uppercase text-ui-foreground tabular-nums">
        {big}
      </span>
      <span className="truncate text-ui-sm font-medium text-ui-foreground-muted">
        {small}
      </span>
    </span>
  );
}

const watchCards = <T extends HomeTitle>(
  films: T[],
  caption?: (film: T) => ReactNode,
) =>
  films
    .slice(0, WATCH_LIMIT)
    .map((film) => ({ caption: caption?.(film), film }));

export function HomeWatch({
  popular,
  rising,
  soon,
  theatres,
  top = [],
  trending = [],
}: {
  popular: PopularTitle[];
  rising: RisingTitle[];
  soon: ShowingFilm[];
  theatres: ShowingFilm[];
  top?: HomeTitle[];
  trending?: HomeTitle[];
}): JSX.Element | null {
  const tickets = (films: ShowingFilm[], shelf: WatchShelf) =>
    watchCards(films, (film) => <Ticket film={film} shelf={shelf} />);
  const extra = (films: HomeTitle[]) =>
    films.length >= EXTRA_MIN ? watchCards(films) : [];

  const shelves = (
    [
      {
        cards: watchCards(popular, (film) => <PopularCaption film={film} />),
        key: "popular",
        label: "Popular",
      },
      {
        cards: watchCards(rising, (film) => <RisingCaption film={film} />),
        key: "rising",
        label: "Rising",
      },
      {
        cards: tickets(theatres, "theatres"),
        key: "theatres",
        label: "In theatres",
      },
      { cards: tickets(soon, "soon"), key: "soon", label: "Coming soon" },
      { cards: extra(trending), key: "trending", label: "Trending" },
      { cards: extra(top), key: "top", label: "Worth the binge" },
    ] satisfies { cards: unknown[]; key: WatchShelf; label: string }[]
  ).filter((entry) => entry.cards.length > 0);
  const [shelf, setShelf] = useState<WatchShelf>(shelves[0]?.key ?? "popular");
  const current = shelves.find((entry) => entry.key === shelf) ?? shelves[0];
  const cue = useSlideCue(current ? shelves.indexOf(current) : 0);
  if (!current) return null;

  return (
    <HomeSection className="flex w-full flex-col" cue="watch">
      <Chapter
        actions={
          shelves.length > 1 ? (
            <Segmented
              aria-label="Titles to watch"
              items={shelves
                .map(({ key, label }) => ({ key, label }))
                .map(segment)}
              onChange={setShelf}
              value={current.key}
            />
          ) : null
        }
        chapter="watch"
      />
      <HomeSwap cue={cue} id={current.key}>
        <ul className={WATCH_GRID}>
          {current.cards.map(({ caption, film }, index) => (
            <HomePart as="li" index={index} key={titleKey(film)} name="card">
              <TitlePoster caption={caption} sizes={WATCH_SIZES} title={film} />
            </HomePart>
          ))}
        </ul>
      </HomeSwap>
    </HomeSection>
  );
}

function Score({
  className,
  film,
}: {
  className: string;
  film: RatedTitle;
}): JSX.Element {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <HomeCount
        className={`font-zuume text-ui-foreground tabular-nums ${className}`}
        format={(value) => value.toFixed(2)}
        part="figure"
        value={film.rating}
      />
      <Icon className="text-ui-rating" icon="solar:star-bold" size={14} />
    </span>
  );
}

function Crown({ film }: { film: RatedTitle }): JSX.Element {
  return (
    <HomePart className="flex min-w-0 items-end gap-6 sm:gap-8" name="crown">
      <div className="w-36 shrink-0 sm:w-56 lg:w-[18.625rem]">
        <TitlePoster sizes="(min-width: 1024px) 298px, 224px" title={film} />
      </div>
      <div className="flex min-w-0 flex-col items-start gap-3">
        <span className={`${LABEL} text-ui-primary`}>No. 1 with members</span>
        <DockLink
          className={`line-clamp-4 text-heading text-balance text-ui-foreground ${UNDERLINE_HOVER}`}
          href={titleHref(film.media, film.id)}
        >
          {film.title}
        </DockLink>
        <span className="text-ui-sm text-ui-foreground-muted tabular-nums">
          {[film.year, `${formatCompact(film.ratings)} ratings`]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="mt-3">
          <Score className="text-display-md" film={film} />
        </span>
      </div>
    </HomePart>
  );
}

function Rank({
  film,
  index,
}: {
  film: RatedTitle;
  index: number;
}): JSX.Element {
  return (
    <HomePart
      as="li"
      className={`grid ${HOME.rankRow} items-center gap-x-4 py-3.5`}
      index={index}
      name="rank"
    >
      <span className="text-right font-zuume text-figure text-ui-foreground-muted/60 tabular-nums">
        {index + 1}
      </span>
      <TitlePoster radius={RADIUS.xs} sizes="48px" title={film} />
      <div className="flex min-w-0 flex-col gap-1">
        <TitleName className="text-ui-lg" title={film} />
        <span className="text-ui-sm text-ui-foreground-muted tabular-nums">
          {formatCompact(film.ratings)} ratings
        </span>
      </div>
      <Score className="text-figure" film={film} />
    </HomePart>
  );
}

export function HomeCanon({
  films,
}: {
  films: RatedTitle[];
}): JSX.Element | null {
  if (films.length === 0) return null;
  const [crown, ...rest] = films.slice(0, CANON_LIMIT);

  return (
    <HomeSection className="flex w-full flex-col" cue="canon">
      <Chapter chapter="rate" />
      <div
        className={`grid grid-cols-1 items-stretch gap-x-12 gap-y-10 ${HOME.canonGrid}`}
      >
        <Crown film={crown!} />
        <ol className="grid auto-rows-fr divide-y divide-ui-border border-y border-ui-border">
          {rest.map((film, index) => (
            <Rank film={film} index={index + 1} key={titleKey(film)} />
          ))}
        </ol>
      </div>
    </HomeSection>
  );
}
