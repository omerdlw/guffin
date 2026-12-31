import { type JSX, use } from "react";
import { NEXT_MOST, type NextSet, WatchNext } from "@/features/detail/next";
import { compact } from "@guffin/shared/lib/array";
import { seriesHref } from "@guffin/shared/lib/site";
import { SeriesPosterLink } from "./poster";
import type { SeriesPage } from "./load";
import { PosterGrid, POSTER_GRID_SIZES } from "@/design/primitives/poster-grid";

interface RowSeries {
  firstAirYear?: number | null;
  id: number;
  posterPath: string | null;
  releaseYear?: number | null;
  title: string;
}

function SeriesPosters({
  entries,
  label,
  seasons,
}: {
  entries: readonly RowSeries[];
  label: string;
  seasons: Readonly<Record<number, number>>;
}): JSX.Element {
  return (
    <PosterGrid label={label}>
      {entries.slice(0, NEXT_MOST).map((entry) => (
        <SeriesPosterLink
          href={seriesHref(entry.id)}
          key={entry.id}
          seasons={seasons[entry.id] ?? null}
          series={{
            id: entry.id,
            posterPath: entry.posterPath,
            title: entry.title,
            year: entry.firstAirYear ?? entry.releaseYear ?? null,
          }}
          sizes={POSTER_GRID_SIZES}
        />
      ))}
    </PosterGrid>
  );
}

export function SeriesNext({
  neighbours,
}: {
  neighbours: SeriesPage["neighbours"];
}): JSX.Element {
  const { counts, creator, similar, star } = use(neighbours);
  const set = (
    key: string,
    label: string,
    entries: readonly RowSeries[],
    seasons: Readonly<Record<number, number>>,
  ): NextSet => ({
    key,
    label,
    posters: (
      <SeriesPosters entries={entries} label={label} seasons={seasons} />
    ),
  });

  return (
    <WatchNext
      sets={compact<NextSet>([
        creator &&
          set(
            "creator",
            `By ${creator.names.join(" & ")}`,
            creator.films,
            creator.seasons,
          ),
        star &&
          set(
            "star",
            `With ${star.names.join(" & ")}`,
            star.films,
            star.seasons,
          ),
        similar.length > 0 && set("similar", "Similar", similar, counts),
      ])}
    />
  );
}
