import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import { usePathname } from "@/lib/router";
import { useDockRegistration, useDockSelector } from "@omerdlw/core/dock";
import { useAction } from "@omerdlw/core/action";
import { REGISTRY_SOURCES, type RegistryLifecycle } from "@omerdlw/core/kernel";
import { report } from "@omerdlw/core/utils";
import { preloadOnIntent } from "@omerdlw/core/dock";
import { useAheadOfOpen } from "@/design/dock/define";

type SearchActionComponent = ComponentType<{
  onClose?: () => void;
}>;

interface SearchModule {
  SearchAction: SearchActionComponent;
  SearchStyle: ComponentType;
}

const SEARCH_ICON = "solar:magnifer-linear";

const SEARCH_CLOSE_ICON = "solar:close-bold";

const SEARCH_ACTION_KEY = "search.open";

const SEARCH_ACTION_ORDER = -20;

const SEARCH_REGISTRATION = {
  lifecycle: "immediate" satisfies RegistryLifecycle,
  priority: 1000,
  source: REGISTRY_SOURCES.DYNAMIC,
} as const;

let pending: Promise<SearchModule> | null = null;

function loadSearchAction() {
  pending ??= import("./panel").then(
    ({ SearchAction, SearchStyle }) => ({ SearchAction, SearchStyle }),
    (error: unknown) => {
      pending = null;
      throw error;
    },
  );
  return pending;
}

export function SearchDockCommand(): ReactNode {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<SearchModule | null>(null);
  const ahead = useAheadOfOpen();
  const SearchAction = loaded?.SearchAction ?? null;
  const open = openPath === pathname && SearchAction !== null;
  const frontPath = useDockSelector((state) => state.activeItem?.path ?? null);

  useEffect(
    () =>
      preloadOnIntent(
        [{ preload: () => loadSearchAction().then(setLoaded) }],
        window,
      ),
    [],
  );

  const toggle = () => {
    if (openPath === pathname) {
      setOpenPath(null);
      return;
    }
    loadSearchAction().then(
      (module) => {
        setLoaded(module);
        setOpenPath(pathname);
      },
      (error: unknown) => report("SearchDockCommand", error),
    );
  };

  const close = () => setOpenPath(null);

  const dock =
    open && SearchAction
      ? {
          action: <SearchAction onClose={close} />,
          isTransient: true,
          ...(frontPath ? { path: frontPath } : {}),
        }
      : null;
  useDockRegistration(dock, SEARCH_REGISTRATION);

  useAction({
    icon: open ? SEARCH_CLOSE_ICON : SEARCH_ICON,
    id: SEARCH_ACTION_KEY,
    in: ["dock", "spotlight"],
    keywords: ["films", "series", "people", "members"],
    label: open ? "Close search" : "Search",
    order: SEARCH_ACTION_ORDER,
    run: toggle,
  });
  const SearchStyle = ahead ? loaded?.SearchStyle : null;
  return SearchStyle ? <SearchStyle /> : null;
}
