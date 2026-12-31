import { useEffect } from "react";
import { createStore } from "@omerdlw/core/utils";
import type { HoldTitle } from "@/design/primitives/hold";

interface OpenTitle extends HoldTitle {
  year: number | null;
}

export const openTitle = createStore<OpenTitle | null>(null, { server: null });

export function useOpenTitle({
  id,
  kind,
  posterPath,
  title,
  year,
}: OpenTitle): void {
  useEffect(() => {
    const shown = { id, kind, posterPath, title, year };
    openTitle.publish(shown);
    return () => {
      if (openTitle.getSnapshot() === shown) openTitle.publish(null);
    };
  }, [id, kind, posterPath, title, year]);
}
