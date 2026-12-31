import type { JSX, ReactNode } from "react";
import { Button } from "@omerdlw/ui-sdk";
import { useRouter } from "@/lib/router";
import { cn } from "@/design/tokens";
import { useConfirmedAction } from "@/design/dock/confirm";
import { Icon } from "@/design/primitives/icon";
import { setSeriesFavoriteAction } from "@/features/account/actions";
import {
  removeSeriesLogAction,
  setSeriesLibraryAction,
} from "@/features/log/series/actions";
import { tipProps } from "@/design/primitives/tip";

export const DRAWER_HOST = "group/tile relative min-w-0 hover:z-10";

type Confirm = ReturnType<typeof useConfirmedAction>;
type Action = Parameters<Confirm["run"]>[0];
type Question = Parameters<Confirm["confirmThen"]>[0];

export function FavoriteMark(): JSX.Element {
  return (
    <span
      aria-label="Favorite"
      className="pointer-events-none absolute top-2 right-2 text-ui-rating"
      role="img"
    >
      <Icon icon="solar:star-bold" size={15} />
    </span>
  );
}

export function PosterDrawer({
  children,
  marked = false,
}: {
  children: ReactNode;
  marked?: boolean;
}): JSX.Element {
  return (
    <div
      className={cn(
        "absolute inset-x-1.5 bottom-1.5 z-10 flex gap-1 rounded-ui-md bg-ui-background/80 p-0.5",
        "media-drawer pointer-events-none translate-y-1 opacity-0 motion-reduce:translate-y-0",
        "group-hover/tile:pointer-events-auto group-hover/tile:translate-y-0 group-hover/tile:opacity-100",
        "group-has-focus-visible/tile:pointer-events-auto group-has-focus-visible/tile:translate-y-0 group-has-focus-visible/tile:opacity-100",
        "[@media(hover:none)]:pointer-events-auto [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100",
        marked &&
          "bg-ui-background [@media(hover:none)]:top-1.5 [@media(hover:none)]:bottom-auto",
      )}
      data-slot="actions"
    >
      {children}
    </div>
  );
}

export function DrawerPin({
  onPinned,
  pinned,
  save,
  title,
}: {
  onPinned?: (pinned: boolean) => void;
  pinned: boolean;
  save: (pinned: boolean) => Action;
  title: string;
}): JSX.Element {
  const { busy, run } = useConfirmedAction({
    fallback: "Couldn't update your favorites. Please try again",
    name: "Library pin",
  });
  const next = !pinned;
  return (
    <Button
      {...tipProps(pinned ? "Unpin favorite" : "Pin to favorites", {
        kind: "control",
      })}
      aria-busy={busy || undefined}
      aria-label={pinned ? `Unpin ${title}` : `Pin ${title} to favorites`}
      className={cn(pinned && "text-ui-rating")}
      disabled={busy}
      onClick={() =>
        run(async () => {
          const result = await save(next)();
          if (result.success) onPinned?.(next);
          return result;
        })
      }
      aria-pressed={pinned}
      intent="ghost"
      size="sm"
      width="full"
    >
      <Icon icon={pinned ? "solar:star-bold" : "solar:star-linear"} size={15} />
    </Button>
  );
}

export function DrawerRemove({
  label,
  onRemoved,
  question,
  remove,
  tip,
}: {
  label: string;
  onRemoved?: () => void;
  question: Question;
  remove: Action;
  tip: string;
}): JSX.Element {
  const router = useRouter();
  const { busy, confirmThen } = useConfirmedAction({
    fallback: "Couldn't update your library. Please try again",
    name: "Library remove",
    onSuccess: onRemoved ?? (() => router.refresh()),
  });
  return (
    <Button
      {...tipProps(tip, { kind: "control" })}
      aria-busy={busy || undefined}
      aria-label={label}
      disabled={busy}
      intent="ghost"
      onClick={() => void confirmThen(question, remove)}
      size="sm"
      width="full"
    >
      <Icon icon="solar:trash-bin-trash-bold" size={15} />
    </Button>
  );
}

export interface SeriesDrawerProps {
  kind: "likes" | "watched" | "watchlist";
  pinned?: boolean;
  title: string;
  tmdbId: number;
}

export function SeriesDrawer({
  kind,
  pinned = false,
  title,
  tmdbId,
}: SeriesDrawerProps): JSX.Element {
  const router = useRouter();
  const words = {
    likes: {
      action: "Unlike",
      description: "It leaves your likes, and your favorites if pinned",
      tip: "Unlike",
    },
    watched: {
      action: "Remove",
      description:
        "Its watched episodes, rating, review and like are removed for good",
      tip: "Remove series",
    },
    watchlist: {
      action: "Remove",
      description: "It leaves your watchlist",
      tip: "Remove from watchlist",
    },
  }[kind];

  const remove = async () => {
    if (kind === "watched") return removeSeriesLogAction(tmdbId);
    const result = await setSeriesLibraryAction(
      tmdbId,
      kind === "likes" ? "liked" : "watchlist",
      false,
    );
    if (result.success && kind === "likes" && pinned)
      return setSeriesFavoriteAction(tmdbId, false);
    return result;
  };

  return (
    <PosterDrawer>
      {kind === "likes" ? (
        <DrawerPin
          onPinned={() => router.refresh()}
          pinned={pinned}
          save={(next) => () => setSeriesFavoriteAction(tmdbId, next)}
          title={title}
        />
      ) : null}
      <DrawerRemove
        label={`${words.tip}: ${title}`}
        question={{
          action: words.action,
          description: words.description,
          title: `${words.action} ${title}?`,
        }}
        remove={remove}
        tip={words.tip}
      />
    </PosterDrawer>
  );
}
