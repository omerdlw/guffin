import type { ImageResponse } from "@vercel/og";
import { parseSeriesId } from "@guffin/shared/features/series/model";
import { getSeriesDetails } from "@/server/services";
import { type SeriesDetails, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { compact } from "@guffin/shared/lib/array";
import { pluralize } from "@guffin/shared/lib/format";
import {
  type ShareCard,
  clip,
  TAGLINE_LIMIT,
  TITLE_LIMIT,
  render,
  safely,
} from "@/features/title/shared/share-card";

function yearsOf({
  firstAirYear: first,
  inProduction,
  lastAirYear: last,
}: SeriesDetails): string | null {
  if (!first) return null;
  if (!last || inProduction) return `${first}–`;
  return first === last ? String(first) : `${first}–${last}`;
}

async function seriesCard(raw: string): Promise<ShareCard | null> {
  const id = parseSeriesId(raw);
  if (id === null) return null;
  const result = await getSeriesDetails(id);
  if (!result.success) return null;
  const series = result.data;
  const creators = series.creators.map((person) => person.name);
  return {
    backdrop: tmdbImageUrl("backdrop", series.backdropPath, "w1280"),
    facts: compact<string>([
      yearsOf(series),
      series.genres
        .slice(0, 2)
        .map((genre) => genre.name)
        .join(", ") || null,
      series.seasonCount ? pluralize(series.seasonCount, "season") : null,
    ]),
    kind: "Series",
    line: creators.length
      ? `Created by ${creators.slice(0, 2).join(" & ")}`
      : null,
    poster: tmdbImageUrl("poster", series.posterPath, "w500"),
    rating: null,
    tagline: clip(series.tagline, TAGLINE_LIMIT),
    title: clip(series.title, TITLE_LIMIT) ?? series.title,
  };
}

export async function seriesShareImage(id: string): Promise<ImageResponse> {
  return render(await safely(() => seriesCard(id)));
}
