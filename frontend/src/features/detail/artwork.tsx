import { type ReactNode, useLayoutEffect, useState } from "react";
import { useDockSelector } from "@omerdlw/core/dock";
import { isImageIconSource } from "@omerdlw/core/utils";
import { ContextMenu } from "@omerdlw/ui-sdk";
import { useArrival, useNavigationPayload } from "@omerdlw/core/navigation";
import { isTmdbImagePath } from "@guffin/shared/lib/tmdb";
import { useStore } from "@omerdlw/core/hooks";
import {
  backdropEntries,
  backdropKey,
  type BackdropKind,
  carriedPicture,
  clearBackdrop,
  resolveBackdrop,
  setBackdrop,
} from "@/lib/backdrop-store";
import { Icon } from "@/design/primitives/icon";

interface BackdropMenuOptions {
  carried?: { id: number; kind: BackdropKind; path: string | null };
  fallback: string | null;
  id: number;
  kind: BackdropKind;
}

declare module "@omerdlw/core/navigation" {
  interface NavigationPayload {
    backdrop?: { key: string; path: string | null };
  }
}

const TARGET_SELECTOR = "[data-backdrop-path]";

let onPage: {
  fallback: string | null;
  id: number;
  kind: BackdropKind;
} | null = null;

export function usePinnedBackdrop(
  kind: BackdropKind,
  id: number,
  fallback: string | null,
): string | null {
  const key = backdropKey(kind, id);
  const carried = useArrival()?.payload.backdrop;
  const [pinned, setPinned] = useState(() => ({
    fallback:
      carried?.key === key
        ? carried.path
        : (carriedPicture(key)?.path ?? fallback),
    key,
  }));
  if (pinned.key !== key) {
    setPinned({ fallback, key });
    return fallback;
  }
  return pinned.fallback;
}

export function useBackdropPath(
  kind: BackdropKind,
  id: number,
  fallback: string | null,
): string | null {
  const initial = usePinnedBackdrop(kind, id, fallback);
  const chosen = useStore(
    backdropEntries,
    (entries) => entries[backdropKey(kind, id)]?.backdrop ?? null,
  );
  return chosen ?? initial;
}

export function useBackdropMenu({
  carried,
  fallback,
  id,
  kind,
}: BackdropMenuOptions): void {
  useLayoutEffect(() => {
    const mine = { fallback, id, kind };
    onPage = mine;
    return () => {
      if (onPage === mine) onPage = null;
    };
  }, [fallback, id, kind]);

  useNavigationPayload("backdrop", {
    key: carried
      ? backdropKey(carried.kind, carried.id)
      : backdropKey(kind, id),
    path: carried ? carried.path : fallback,
  });
}

function backdropItems(target: Element) {
  const path =
    target.closest<HTMLElement>(TARGET_SELECTOR)?.dataset.backdropPath;
  if (!onPage || !isTmdbImagePath(path)) return null;

  const { fallback, id, kind } = onPage;
  const entries = backdropEntries.getSnapshot();
  const items = [];
  if (path !== resolveBackdrop(entries, kind, id, fallback))
    items.push({
      icon: <Icon icon="solar:gallery-edit-bold" size={18} />,
      label: "Set as background",
      onSelect: () => setBackdrop(kind, id, path),
    });
  if (entries[backdropKey(kind, id)] !== undefined)
    items.push({
      icon: <Icon icon="solar:restart-bold" size={18} />,
      label: "Restore default background",
      onSelect: () => clearBackdrop(kind, id),
    });
  return items;
}

export function BackdropMenu({ children }: { children: ReactNode }) {
  const page = useDockSelector((state) =>
    state.activeItem && !state.activeItem.isSurface ? state.activeItem : null,
  );
  const icon = page?.icon;
  const picture =
    typeof icon === "string" && isImageIconSource(icon) ? icon : null;

  return (
    <ContextMenu
      aria-label="Background"
      header={
        page ? (
          <>
            <span
              className="center size-10 shrink-0 overflow-hidden rounded-ui-xs bg-ui-control bg-cover bg-center ring-1 ring-ui-border ring-inset"
              style={
                picture ? { backgroundImage: `url(${picture})` } : undefined
              }
            >
              {picture ? null : typeof icon === "string" ? (
                <Icon icon={icon} size={20} />
              ) : (
                icon
              )}
            </span>
            <span className="min-w-0 space-y-0.5">
              <span className="block truncate text-ui-md font-semibold text-ui-foreground">
                {page.title}
              </span>
              <span className="block">{page.description}</span>
            </span>
          </>
        ) : null
      }
      items={backdropItems}
    >
      <div className="contents">{children}</div>
    </ContextMenu>
  );
}
