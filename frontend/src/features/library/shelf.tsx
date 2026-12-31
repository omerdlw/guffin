import { type JSX, useState } from "react";
import { ACCOUNT_SHELF, ACCOUNT_SHELF_SIZES } from "@/design/tokens";
import { setFavoriteAction } from "@/features/account/actions";
import { setMovieLibraryAction } from "@/features/log/movie/actions";
import {
  DRAWER_HOST,
  DrawerPin,
  DrawerRemove,
  FavoriteMark,
  PosterDrawer,
} from "./drawer";
import { tmdbPosterImage } from "@guffin/shared/lib/tmdb";
import { movieHref } from "@guffin/shared/lib/site";
import {
  LIBRARY_PAGE_SIZE,
  type LibraryItem,
  type LibraryKind,
  type LibraryPage,
} from "@guffin/shared/features/library/model";
import { Pager } from "@/design/primitives/pager";
import { useRouter } from "@/lib/router";
import { MediaCard } from "@/design/primitives/media-card";
import type { MovieLibraryKind } from "@guffin/shared/features/log/movie/model";
import { EmptyLine } from "@/design/primitives/empty-line";

const REMOVE: Record<
  LibraryKind,
  { action: string; description: string; kind: MovieLibraryKind; tip: string }
> = {
  likes: {
    action: "Unlike",
    description: "It leaves your likes, and your favorites if pinned",
    kind: "liked",
    tip: "Unlike",
  },
  watched: {
    action: "Remove",
    description: "It is no longer marked as watched",
    kind: "watched",
    tip: "Remove from watched",
  },
  watchlist: {
    action: "Remove",
    description: "It leaves your watchlist",
    kind: "watchlist",
    tip: "Remove from watchlist",
  },
};

function Tile({
  item,
  kind,
  onPinned,
  onRemoved,
  owner,
}: {
  item: LibraryItem;
  kind: LibraryKind;
  onPinned: (pinned: boolean) => void;
  onRemoved: () => void;
  owner: boolean;
}): JSX.Element {
  const label = item.year ? `${item.title} (${item.year})` : item.title;
  return (
    <li className={DRAWER_HOST} data-scene-part="tile">
      <MediaCard
        fallbackIcon="solar:clapperboard-play-bold"
        fallbackIconSize={20}
        hold={{
          id: item.tmdbId,
          kind: "movie",
          posterPath: item.posterPath,
          title: item.title,
        }}
        href={movieHref(item.tmdbId)}
        image={{
          sizes: ACCOUNT_SHELF_SIZES,
          ...tmdbPosterImage(item.posterPath),
        }}
        label={label}
        tooltip={item.pinned ? `${label} · Favorite` : label}
      />
      {owner ? (
        <PosterDrawer>
          {kind === "likes" ? (
            <DrawerPin
              onPinned={onPinned}
              pinned={item.pinned}
              save={(next) => () => setFavoriteAction(item.tmdbId, next)}
              title={item.title}
            />
          ) : null}
          <DrawerRemove
            label={`${REMOVE[kind].tip}: ${item.title}`}
            onRemoved={onRemoved}
            question={{
              action: REMOVE[kind].action,
              description: REMOVE[kind].description,
              title: `${REMOVE[kind].action} ${item.title}?`,
            }}
            remove={() =>
              setMovieLibraryAction(item.tmdbId, REMOVE[kind].kind, false)
            }
            tip={REMOVE[kind].tip}
          />
        </PosterDrawer>
      ) : null}
      {!owner && kind === "likes" && item.pinned ? <FavoriteMark /> : null}
    </li>
  );
}

export function LibraryShelf({
  empty,
  isOwner,
  kind,
  page,
}: {
  empty: string;
  isOwner: boolean;
  kind: LibraryKind;
  page: LibraryPage;
}): JSX.Element {
  const router = useRouter();
  const [items, setItems] = useState(page.items);
  const [served, setServed] = useState(page);
  if (served !== page) {
    setServed(page);
    setItems(page.items);
  }

  if (items.length === 0) {
    return (
      <div>
        <EmptyLine>{empty}</EmptyLine>
        <Pager size={LIBRARY_PAGE_SIZE} total={page.total} />
      </div>
    );
  }

  const pin = (tmdbId: number) => (pinned: boolean) =>
    setItems((current) =>
      current.map((item) =>
        item.tmdbId === tmdbId ? { ...item, pinned } : item,
      ),
    );
  const remove = (tmdbId: number) => () => {
    setItems((current) => current.filter((item) => item.tmdbId !== tmdbId));
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-8">
      <ul className={ACCOUNT_SHELF}>
        {items.map((item) => (
          <Tile
            item={item}
            key={item.tmdbId}
            kind={kind}
            onPinned={pin(item.tmdbId)}
            onRemoved={remove(item.tmdbId)}
            owner={isOwner}
          />
        ))}
      </ul>
      <Pager size={LIBRARY_PAGE_SIZE} total={page.total} />
    </div>
  );
}
