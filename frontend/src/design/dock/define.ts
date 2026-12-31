import {
  type BoundSurfaceFactory,
  defineSurface as defineDockSurface,
  preloadOnIntent,
  type SurfaceBuilderDefinition,
} from "@omerdlw/core/dock";
import { useEffect, useState } from "react";

export { landDeck } from "@/design/themes/dock.motion";

export function defineSurface<P extends object = Record<never, never>>(
  definition: SurfaceBuilderDefinition<P>,
): BoundSurfaceFactory<P> {
  return defineDockSurface<P>({
    ...definition,
    allowSwipeDismiss: false,
    autoFocus: false,
  });
}

function whenIdle(run: () => void): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(run, { timeout: 1000 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(run, 200);
  return () => clearTimeout(id);
}

export function useAheadOfOpen(): boolean {
  const [ahead, setAhead] = useState(false);
  useEffect(() => {
    if (ahead) return;
    let cancelIdle: (() => void) | null = null;
    const stop = preloadOnIntent(
      [
        {
          preload: async () => {
            cancelIdle = whenIdle(() => setAhead(true));
          },
        },
      ],
      window,
    );
    return () => {
      stop();
      cancelIdle?.();
    };
  }, [ahead]);
  return ahead;
}
