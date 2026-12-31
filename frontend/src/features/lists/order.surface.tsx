import { useTask } from "@/lib/feedback";
import { type JSX, type KeyboardEvent, memo, useEffect, useState } from "react";
import { useRouter } from "@/lib/router";
import { useDockActions } from "@omerdlw/core/dock";
import { report } from "@omerdlw/core/utils";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { m } from "@/motion";
import { useReorderRow } from "@/motion/reorder/use-reorder-row";
import { Button, Image, toast } from "@omerdlw/ui-sdk";
import { getListOrderAction, reorderListAction } from "./actions";
import type {
  ListKind,
  ListOrderItem,
} from "@guffin/shared/features/lists/model";
import { defineSurface } from "@/design/dock/define";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import { Icon } from "@/design/primitives/icon";
import {
  GROUP_HIGHLIGHT,
  groupRowVariants,
  SURFACE_META,
  SURFACE_POSTER,
  SURFACE_SCROLL,
  SURFACE_STACK,
  SURFACE_TEXT,
  SURFACE_TILE_INNER,
  SURFACE_TITLE,
  SurfaceActions,
  SurfaceLoading,
  SurfacePart,
  SurfaceStage,
  SurfaceMessage,
} from "@/design/dock/surface";
import { cn } from "@/design/tokens";

interface ListOrderState {
  order: ListOrderItem[];
  saved: ListOrderItem[] | null;
  status: "failed" | "loading" | "ready";
}

interface ListOrderData {
  kind?: ListKind;
  listId: string;
  title: string;
}

function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function orderKeyTarget(
  key: string,
  index: number,
  total: number,
): number | null {
  switch (key) {
    case "ArrowUp":
      return index - 1;
    case "ArrowDown":
      return index + 1;
    case "Home":
      return 0;
    case "End":
      return total - 1;
    default:
      return null;
  }
}

export const listOrderSurface = defineSurface<{ data: ListOrderData }>({
  component: ListOrderSurface,
  description: ({ data }) => data.title,
  icon: "solar:sort-vertical-bold",
  title: ({ data }) => (data.kind === "series" ? "Series Order" : "Film Order"),
});

const OrderRow = memo(function OrderRow({
  index,
  item,
  onMove,
  total,
}: {
  index: number;
  item: ListOrderItem;
  onMove: (from: number, to: number) => void;
  total: number;
}): JSX.Element {
  const { dragging, setNode, start, y } = useReorderRow(index, onMove);
  const highlight = useHighlight(String(item.tmdbId), GROUP_HIGHLIGHT);
  const poster = item.posterPath
    ? tmdbImageUrl("poster", item.posterPath, "w92")
    : null;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const to = orderKeyTarget(event.key, index, total);
    if (to === null) return;
    event.preventDefault();
    if (to >= 0 && to < total && to !== index) onMove(index, to);
  }

  return (
    <m.li
      className={cn(
        groupRowVariants({ className: "gap-2" }),
        dragging && "z-10 bg-ui-control-active",
      )}
      layout={!dragging}
      ref={setNode}
      style={{ y }}
      {...highlight.props}
    >
      {dragging ? null : highlight.node}
      <span
        className={cn(
          "w-7 shrink-0 text-center text-ui-sm font-medium text-ui-foreground-muted tabular-nums",
          dragging && "text-ui-foreground-muted",
        )}
      >
        {index + 1}
      </span>
      <div
        className={cn(
          SURFACE_POSTER,
          "bg-ui-control ring-1 ring-ui-border ring-inset",
          SURFACE_TILE_INNER,
        )}
      >
        {poster ? (
          <Image
            alt=""
            src={poster}
            className="size-full"
            look={{
              picture: "pointer-events-none size-full object-cover select-none",
            }}
            radius="none"
          />
        ) : (
          <div className="center size-full text-ui-foreground-muted">
            <Icon icon="solar:clapperboard-play-bold" size={14} />
          </div>
        )}
      </div>
      <div className={cn(SURFACE_TEXT, "select-none")}>
        <span className={SURFACE_TITLE}>{item.title}</span>
        {item.year ? (
          <span
            className={cn(
              SURFACE_META,
              "tabular-nums",
              dragging && "text-ui-foreground-muted",
            )}
          >
            {item.year}
          </span>
        ) : null}
      </div>
      <button
        aria-label={`Move ${item.title}, place ${index + 1} of ${total}`}
        className={cn(
          "center size-ui-md shrink-0 cursor-grab touch-none text-ui-foreground-muted outline-none hover:bg-ui-control-hover hover:text-ui-foreground active:cursor-grabbing",
          SURFACE_TILE_INNER,
        )}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.preventDefault();
          start(event);
        }}
        type="button"
      >
        <Icon icon="solar:hamburger-menu-linear" size={18} />
      </button>
    </m.li>
  );
});

function ListOrderSurface({ data }: { data: ListOrderData }): JSX.Element {
  const router = useRouter();
  const { closeAllSurfaces } = useDockActions();
  const [arrangement, setArrangement] = useState<ListOrderState>({
    order: [],
    saved: null,
    status: "loading",
  });
  const task = useTask({
    fallback: "Couldn't save the new order. Please try again",
    name: "ListOrderSurface save",
  });
  const saving = task.pending;
  const { order, saved, status } = arrangement;

  const setOrder = (next: ListOrderItem[]) =>
    setArrangement((current) => ({ ...current, order: next }));

  useEffect(() => {
    let live = true;
    const fail = () =>
      setArrangement((current) => ({ ...current, status: "failed" }));
    getListOrderAction(data.listId)
      .then((result) => {
        if (!live) return;
        if (!result.success) {
          fail();
          toast(result.error);
          return;
        }
        setArrangement({
          order: result.items,
          saved: result.items,
          status: "ready",
        });
      })
      .catch((error) => {
        report("ListOrderSurface read", error);
        if (live) fail();
      });
    return () => {
      live = false;
    };
  }, [data.listId]);

  const changed =
    saved !== null &&
    order.some((item, index) => item.tmdbId !== saved[index]?.tmdbId);

  async function save() {
    if (!changed) return;
    const result = await task.run(() =>
      reorderListAction(
        data.listId,
        order.map((item) => item.tmdbId),
      ),
    );
    if (!result) return;
    closeAllSurfaces?.();
    router.refresh();
  }

  if (status !== "ready" || saved === null) {
    return (
      <SurfaceStage>
        {status === "failed" ? (
          <SurfaceMessage
            description="Please try again in a moment"
            icon="solar:danger-bold"
            title="Couldn't load this list"
          />
        ) : (
          <SurfaceLoading />
        )}
      </SurfaceStage>
    );
  }

  return (
    <SurfaceStage>
      <div className={SURFACE_STACK}>
        <SurfacePart name="item">
          <HighlightGroup>
            <ul
              className={cn(
                SURFACE_SCROLL,
                "relative flex max-h-scroll-lg flex-col",
              )}
            >
              {order.map((item, index) => (
                <OrderRow
                  index={index}
                  item={item}
                  key={item.tmdbId}
                  onMove={(from, to) => setOrder(moveItem(order, from, to))}
                  total={order.length}
                />
              ))}
            </ul>
          </HighlightGroup>
        </SurfacePart>
        <SurfaceActions>
          <Button disabled={!changed || saving} onClick={() => setOrder(saved)}>
            <Icon icon="solar:restart-bold" size={16} />
            Undo changes
          </Button>
          <Button
            intent="primary"
            disabled={!changed || saving}
            loading={saving}
            onClick={() => void save()}
          >
            Save order
          </Button>
        </SurfaceActions>
      </div>
    </SurfaceStage>
  );
}
