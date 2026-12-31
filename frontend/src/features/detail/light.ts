import { useState, useSyncExternalStore } from "react";
import {
  type AmbientPalette,
  pickAmbientPalette,
  useAmbientColor,
} from "@omerdlw/core/ambient";
import { useHeldPalette } from "@/lib/held-palette";

const subscribe = () => () => {};

export function useDetailLight(
  swatch: string | null,
  ...offered: (AmbientPalette | null | undefined)[]
): { image: string | null; initialPalette: AmbientPalette | undefined } {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [picked, setPicked] = useState<AmbientPalette | null>(null);
  const chosen = useHeldPalette(swatch, ...offered, picked);
  const { palette: read } = useAmbientColor(
    hydrated && !chosen ? swatch : null,
  );
  if (!chosen && read && read.source === swatch) {
    setPicked(pickAmbientPalette(read));
  }
  return {
    image: hydrated && chosen ? swatch : null,
    initialPalette: chosen,
  };
}
