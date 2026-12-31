import { useMemo, useState } from "react";
import {
  useLocation,
  useNavigate,
  useNavigation,
  useSearchParams as useSearch,
} from "react-router";
import { createStore } from "@omerdlw/core/utils";
import { refreshPages } from "./stale";

const PREFETCHES_KEPT = 8;

export const prefetches = createStore<readonly string[]>([]);

function prefetch(href: string): void {
  prefetches.publish((current) =>
    current.includes(href)
      ? current
      : [...current, href].slice(-PREFETCHES_KEPT),
  );
}

export const usePathname = (): string => useLocation().pathname;

export const useSearchParams = (): URLSearchParams => useSearch()[0];

export function useRouter() {
  const navigate = useNavigate();
  return useMemo(
    () => ({
      back: () => navigate(-1),
      prefetch,
      push: (href: string) => navigate(href, { preventScrollReset: true }),
      refresh: refreshPages,
      replace: (href: string) =>
        navigate(href, { preventScrollReset: true, replace: true }),
    }),
    [navigate],
  );
}

export function useAhead<T>(value: T): [T, (next: T) => void] {
  const busy = useNavigation().state !== "idle";
  const [ahead, setAhead] = useState<{ to: T } | null>(null);
  const [seen, setSeen] = useState({ busy, value });
  if (seen.busy !== busy || seen.value !== value) {
    setSeen({ busy, value });
    if (seen.value !== value || !busy) setAhead(null);
  }
  return [ahead ? ahead.to : value, (to) => setAhead({ to })];
}

export const useEntryKey = (): string => useLocation().key;
