import type { JSX, ReactNode } from "react";
import { Progress } from "@omerdlw/ui-sdk";
import { ACCOUNT_SHELF, ACCOUNT_SHELF_SIZES } from "@/design/tokens";
import { accountHref, seriesHref } from "@guffin/shared/lib/site";
import { tmdbPosterImage } from "@guffin/shared/lib/tmdb";
import {
  DRAWER_HOST,
  FavoriteMark,
  SeriesDrawer,
  type SeriesDrawerProps,
} from "./drawer";
import {
  emptyShelfMessage,
  LIBRARY_SORTS,
  type LibraryFilters,
  type LibrarySort,
  type SeriesShelfKind,
  type TitleFacets,
  titleFields,
  WATCHED_SORTS,
} from "@guffin/shared/features/library/model";
import { ListsToolbar } from "./toolbar";
import type { SeriesLibraryPage, SeriesShelfPage } from "./load";
import { MediaCard } from "@/design/primitives/media-card";
import { EmptyLine } from "@/design/primitives/empty-line";

interface SeriesTitle {
  posterPath: string | null;
  title: string;
  tmdbId: number;
}

export function ShelfCard({
  item,
  label = item.title,
  overlay,
  sizes = ACCOUNT_SHELF_SIZES,
}: {
  item: SeriesTitle;
  label?: string;
  overlay?: ReactNode;
  sizes?: string;
}): JSX.Element {
  return (
    <MediaCard
      fallbackIcon="solar:tv-bold"
      fallbackIconSize={20}
      hold={{
        id: item.tmdbId,
        kind: "series",
        posterPath: item.posterPath,
        title: item.title,
      }}
      href={seriesHref(item.tmdbId)}
      image={{
        sizes,
        ...tmdbPosterImage(item.posterPath),
      }}
      label={label}
      overlay={overlay}
      tooltip={label}
    />
  );
}

function ProgressCard({
  item,
}: {
  item: SeriesTitle & { airedTotal: number; watchedCount: number };
}): JSX.Element {
  const total = Math.max(item.airedTotal, 0);
  const watched = Math.min(item.watchedCount, total);
  const percent = total > 0 ? Math.floor((watched / total) * 100) : 0;

  return (
    <ShelfCard
      item={item}
      label={`${item.title} · ${percent}%`}
      overlay={
        <span
          aria-label={`${percent}% watched`}
          className="pointer-events-none absolute top-2 left-2 flex h-7 items-center gap-1.5 rounded-ui-sm bg-ui-background/70 pr-2.5 pl-1.5 text-ui-foreground"
          role="img"
        >
          <Progress aria-hidden shape="ring" size="xs" value={percent} />
          <span className="text-ui-sm tabular-nums">{percent}%</span>
        </span>
      }
    />
  );
}

function owned(card: ReactNode, props: SeriesDrawerProps): JSX.Element {
  return (
    <div className={DRAWER_HOST}>
      {card}
      <SeriesDrawer {...props} />
    </div>
  );
}

function SeriesShelf<T extends SeriesTitle>({
  card = (item) => <ShelfCard item={item} />,
  empty,
  items,
  kind,
  toolbar,
}: {
  card?: (item: T) => ReactNode;
  empty: string;
  items: T[];
  kind: string;
  toolbar?: ReactNode;
}): JSX.Element {
  return (
    <section className="flex flex-col gap-8" data-section={kind}>
      {toolbar}
      {items.length === 0 ? (
        <EmptyLine>{empty}</EmptyLine>
      ) : (
        <ul className={ACCOUNT_SHELF}>
          {items.map((item) => (
            <li className="min-w-0" key={item.tmdbId}>
              {card(item)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SeriesLibraryView({
  account,
  facets,
  filters,
  isOwner,
  items,
  segment,
}: SeriesLibraryPage): JSX.Element {
  const idle =
    segment === "completed"
      ? isOwner
        ? "Series you finish show up here"
        : "No completed series yet"
      : isOwner
        ? "Series you start show up here. Mark an episode as watched."
        : "No series in progress";

  return (
    <SeriesShelf
      card={(item) => {
        const card =
          segment === "watching" ? (
            <ProgressCard item={item} />
          ) : (
            <ShelfCard item={item} />
          );
        return isOwner
          ? owned(card, {
              kind: "watched",
              title: item.title,
              tmdbId: item.tmdbId,
            })
          : card;
      }}
      empty={emptyShelfMessage(filters, "series", idle)}
      items={items}
      kind="series"
      toolbar={
        facets ? (
          <SeriesToolbar
            base={`${accountHref(account.username)}/series`}
            facets={facets}
            filters={filters}
            keep={segment === "completed" ? { show: "completed" } : undefined}
            sorts={WATCHED_SORTS}
          />
        ) : null
      }
    />
  );
}

function SeriesToolbar({
  base,
  facets,
  filters,
  keep,
  sorts,
}: {
  base: string;
  facets: TitleFacets;
  filters: LibraryFilters;
  keep?: Record<string, string>;
  sorts: Record<LibrarySort, string>;
}): JSX.Element {
  return (
    <ListsToolbar
      base={base}
      fields={titleFields({
        facets,
        fallback: "added_desc",
        filters,
        sort: filters.sort,
        sorts,
      })}
      keep={keep}
      label="Search series"
      placeholder="Search series"
      query={filters.query}
    />
  );
}

const SHELF_COPY: Record<SeriesShelfKind, { empty: string; own: string }> = {
  likes: {
    empty: "No liked series yet",
    own: "Like a series from its page and it lands here",
  },
  watchlist: {
    empty: "No series on the watchlist",
    own: "Add a series from its page to plan what to watch",
  },
};

export function SeriesShelfView({
  account,
  facets,
  favorites,
  filters,
  isOwner,
  items,
  kind,
}: SeriesShelfPage): JSX.Element {
  const { empty, own } = SHELF_COPY[kind];
  return (
    <SeriesShelf
      card={(item) => {
        const favorite = favorites.includes(item.tmdbId);
        const card = (
          <ShelfCard
            item={item}
            label={favorite ? `${item.title} · Favorite` : item.title}
          />
        );
        if (isOwner)
          return owned(card, {
            kind,
            pinned: favorite,
            title: item.title,
            tmdbId: item.tmdbId,
          });
        return (
          <div className="relative">
            {card}
            {favorite ? <FavoriteMark /> : null}
          </div>
        );
      }}
      empty={emptyShelfMessage(filters, "series", isOwner ? own : empty)}
      items={items}
      kind={kind}
      toolbar={
        facets ? (
          <SeriesToolbar
            base={`${accountHref(account.username)}/${kind}`}
            facets={facets}
            filters={filters}
            keep={{ media: "series" }}
            sorts={LIBRARY_SORTS}
          />
        ) : null
      }
    />
  );
}
