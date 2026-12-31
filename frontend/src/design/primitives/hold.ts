import type { DockHoldThing } from "@omerdlw/core/dock";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";

export interface HoldTitle {
  id: number;
  kind: "movie" | "series";
  posterPath: string | null;
  title: string;
}

const ICONS = {
  movie: "solar:clapperboard-play-bold",
  series: "solar:tv-bold",
} as const;

export const holdKey = (kind: HoldTitle["kind"], id: number) => `${kind}:${id}`;

export function toHoldThing({
  id,
  kind,
  posterPath,
  title,
}: HoldTitle): DockHoldThing {
  return {
    data: { id, posterPath },
    icon: ICONS[kind],
    key: holdKey(kind, id),
    kind,
    picture: tmdbImageUrl("poster", posterPath, "w342"),
    title,
  };
}

export function readHoldTitle({
  data,
  kind,
  title,
}: DockHoldThing): HoldTitle | null {
  if (kind !== "movie" && kind !== "series") return null;
  const id = data?.id;
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1) return null;
  const posterPath =
    typeof data?.posterPath === "string" ? data.posterPath : null;
  return { id, kind, posterPath, title };
}
