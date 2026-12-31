import type { JSX, ReactNode } from "react";
import { useDockActions } from "@omerdlw/core/dock";
import { MOVIE_HERO } from "@/design/tokens";
import { DetailPart } from "@/features/detail/theme";
import { useOpenSignIn } from "@/features/auth/provider";
import { listPickerSurface } from "@/features/surfaces/handles";
import { heroLabel } from "@guffin/shared/features/log/series/model";
import { LogMarks } from "@/features/reviews/marks";
import { useSeriesLog } from "@/features/log/series/state";
import { ActionIcon, ActionLabel } from "@/design/dock/action";
import { useSurfacePreload } from "@omerdlw/core/dock";
import { Icon } from "@/design/primitives/icon";
import { Button, Menu, Progress } from "@omerdlw/ui-sdk";
import { COLLECTION_ICONS } from "@/features/detail/page.model";
import { tipProps } from "@/design/primitives/tip";

const RING = { fill: "stroke-current", track: "stroke-current/25" };

export function SeriesLogActions({
  children,
}: {
  children?: ReactNode;
}): JSX.Element {
  const {
    busy,
    hasAired,
    isLoaded,
    log,
    openLog,
    posterPath,
    ready,
    seriesId,
    setWatchlist,
    signedIn,
    title,
  } = useSeriesLog();
  const { openSurface } = useDockActions();
  const openSignIn = useOpenSignIn();
  useSurfacePreload(listPickerSurface);
  const started = log.watchedCount > 0 || log.rewatchCount > 0;
  const disabled = !ready || !isLoaded || busy;
  const label = heroLabel(log);

  const openLists = () => {
    if (!ready) return;
    if (signedIn) {
      void listPickerSurface.open(openSurface, {
        data: {
          kind: "series",
          held: { id: seriesId, posterPath, title },
        },
      });
    } else openSignIn();
  };

  return (
    <DetailPart className={MOVIE_HERO.actions} name="action">
      <span className={MOVIE_HERO.actionGroup}>
        {children}
        <Button
          {...tipProps("Add to list", { kind: "control" })}
          aria-label="Add to list"
          disabled={!ready}
          icon
          onClick={openLists}
          size="lg"
        >
          <ActionIcon icon={COLLECTION_ICONS.list.off} />
        </Button>
      </span>
      <span className={MOVIE_HERO.actionGroup}>
        {started ? null : (
          <Menu
            items={
              log.watchlist
                ? [
                    {
                      danger: true,
                      icon: <Icon icon="solar:bookmark-minus-bold" size={18} />,
                      label: "Remove from Watchlist",
                      onSelect: () => void setWatchlist(false),
                    },
                  ]
                : []
            }
          >
            <Button
              disabled={disabled}
              intent={log.watchlist ? "primary" : "neutral"}
              onClick={
                log.watchlist ? undefined : () => void setWatchlist(true)
              }
              size="lg"
            >
              <ActionIcon
                icon={
                  log.watchlist
                    ? COLLECTION_ICONS.watchlist.on
                    : COLLECTION_ICONS.watchlist.off
                }
              />
              <ActionLabel>
                {log.watchlist ? "Watchlist…" : "Watchlist"}
              </ActionLabel>
            </Button>
          </Menu>
        )}
        {hasAired ? (
          <Button
            disabled={!ready || busy}
            intent={started ? "primary" : "neutral"}
            onClick={openLog}
            size="lg"
          >
            {started ? (
              <Progress
                aria-hidden
                look={RING}
                shape="ring"
                size="xs"
                value={label.ring}
              />
            ) : (
              <ActionIcon icon={COLLECTION_ICONS.watched.off} />
            )}
            <span className="flex items-baseline gap-2">
              <ActionLabel>{label.title}</ActionLabel>
              {label.detail ? (
                <span className="text-ui-xs opacity-70 tabular-nums">
                  {label.detail}
                </span>
              ) : null}
            </span>
            {started ? <LogMarks liked={log.liked} /> : null}
          </Button>
        ) : null}
      </span>
    </DetailPart>
  );
}
