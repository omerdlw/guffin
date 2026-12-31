import type { ReactNode } from "react";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { seriesHref } from "@guffin/shared/lib/site";
import {
  countLabel,
  SERIES_FALLBACK_ICON,
} from "@guffin/shared/features/series/model";
import type { HoldTitle } from "@/design/primitives/hold";
import { MediaCard } from "@/design/primitives/media-card";

const POSTER_WIDTHS = ["w185", "w342", "w500", "w780"] as const;

export function SeriesPosterLink({
  caption,
  detail = null,
  hold,
  href,
  onNavigated,
  overlay,
  radius,
  seasons = null,
  series,
  sizes = "110px",
}: {
  caption?: ReactNode;
  detail?: string | null;
  hold?: HoldTitle | null;
  href?: string;
  onNavigated?: () => void;
  overlay?: ReactNode;
  radius?: number;
  seasons?: number | null;
  series: {
    id: number;
    posterPath: string | null;
    title: string;
    year: number | null;
  };
  sizes?: string;
}) {
  const title = series.year ? `${series.title} (${series.year})` : series.title;
  const note = [detail, seasons ? countLabel(seasons, "season") : null]
    .filter(Boolean)
    .join(" · ");
  const label = note ? `${title}, ${note}` : title;

  return (
    <MediaCard
      caption={caption}
      fallbackIcon={SERIES_FALLBACK_ICON}
      hold={
        hold === undefined
          ? {
              id: series.id,
              kind: "series",
              posterPath: series.posterPath,
              title: series.title,
            }
          : hold
      }
      href={href ?? seriesHref(series.id)}
      image={{
        sizes,
        src: tmdbImageUrl("poster", series.posterPath, "w500"),
        srcSet:
          tmdbImageSrcSet("poster", series.posterPath, POSTER_WIDTHS) ??
          undefined,
      }}
      label={label}
      onNavigated={onNavigated}
      overlay={overlay}
      radius={radius}
      tooltip={label}
    />
  );
}
