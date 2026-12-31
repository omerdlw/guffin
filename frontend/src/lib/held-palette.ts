import { useState } from "react";
import type { AmbientPalette } from "@omerdlw/core/ambient";

type Offered = AmbientPalette | null | undefined;

export const keepPick = (
  held: Offered,
  source: string | null | undefined,
  offered: Offered[],
): AmbientPalette | null =>
  [held, ...offered].find((palette) => source && palette?.source === source) ??
  null;

export function useHeldPalette(
  source: string | null | undefined,
  ...offered: Offered[]
): AmbientPalette | undefined {
  const [held, setHeld] = useState<AmbientPalette | null>(null);
  const pick = keepPick(held, source, offered);
  if (pick && pick !== held) setHeld(pick);
  return pick ?? undefined;
}
