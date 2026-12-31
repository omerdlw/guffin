import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import type { SeriesArtworkKey } from "@guffin/shared/features/series/model";
import { useBackdropPath } from "@/features/detail/artwork";
import { Backdrop } from "@/design/primitives/backdrop";

interface SeriesArtwork {
  id: number;
  backdropPath: string | null;
  title: string;
}

export function SeriesBackdropHero({
  artwork,
  focus,
  series,
  tall = true,
}: {
  artwork: SeriesArtworkKey;
  focus: number;
  series: SeriesArtwork;
  tall?: boolean;
}) {
  const path = useBackdropPath(artwork.kind, artwork.id, series.backdropPath);
  const src = tmdbImageUrl("backdrop", path, "original");
  if (!src) return null;
  return (
    <Backdrop
      focus={path === series.backdropPath ? focus : undefined}
      premiere
      size={tall ? "tall" : "short"}
      src={src}
    />
  );
}
