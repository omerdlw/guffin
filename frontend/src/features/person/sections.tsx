import { type JSX, use, useState } from "react";
import { Backdrop } from "@/design/primitives/backdrop";
import { Chapter } from "@/design/primitives/chapter";
import { MediaCard, MoviePosterLink } from "@/design/primitives/media-card";
import { PosterGrid, POSTER_GRID_SIZES } from "@/design/primitives/poster-grid";
import { Rail } from "@/design/primitives/rail";
import { useBackdropPath } from "@/features/detail/artwork";
import { hasAwards } from "@/features/detail/awards/model";
import { AwardsPanelHost } from "@/features/detail/awards/panel";
import {
  ImageDialog,
  type ImageDialogData,
} from "@/features/detail/image.dialog";
import { NEXT_MOST, type NextSet, WatchNext } from "@/features/detail/next";
import { useSeen } from "@/features/log/movie/state";
import { SeriesPosterLink } from "@/features/title/series/poster";
import { rankFilms } from "@guffin/shared/features/person/credits";
import type {
  PersonFilm,
  PersonSeries,
} from "@guffin/shared/features/person/model";
import { compact } from "@guffin/shared/lib/array";
import { formatDay } from "@guffin/shared/lib/format";
import {
  type Awards,
  type PersonDetails,
  type PersonImage,
  tmdbImageUrl,
} from "@guffin/shared/lib/tmdb";
import { PersonSection } from "./theme";

const POSTER_SIZES = "(min-width: 768px) 22vw, 30vw";

export function PersonBackdrop({
  fallback,
  person,
}: {
  fallback: string | null;
  person: Pick<PersonDetails, "id">;
}): JSX.Element | null {
  const path = useBackdropPath("person", person.id, fallback);
  const image = tmdbImageUrl("backdrop", path, "original");
  if (!image) return null;

  return <Backdrop premiere size="tall" src={image} />;
}

export function PersonSeriesGrid({
  seasons = {},
  series,
}: {
  seasons?: Readonly<Record<number, number>>;
  series: readonly PersonSeries[];
}): JSX.Element {
  return (
    <PersonSection className="flex w-full flex-col" cue="series">
      <Chapter note={series.length} title="Series" />
      <PosterGrid label="Series">
        {series.map((show) => (
          <SeriesPosterLink
            detail={show.detail}
            key={show.id}
            seasons={seasons[show.id] ?? null}
            series={show}
            sizes={POSTER_GRID_SIZES}
          />
        ))}
      </PosterGrid>
    </PersonSection>
  );
}

export function PersonSheet({
  name,
  portraits,
}: {
  name: string;
  portraits: readonly PersonImage[];
}): JSX.Element {
  const [image, setImage] = useState<ImageDialogData | null>(null);

  return (
    <PersonSection className="flex w-full flex-col" cue="sheet">
      <Chapter note={portraits.length} title="Portraits" />
      <Rail label={`Portraits of ${name}`} part="print">
        {portraits.map(({ filePath }, index) => {
          const full = tmdbImageUrl("profile", filePath, "original");
          return (
            <MediaCard
              key={filePath}
              aspect="poster"
              image={{
                sizes: POSTER_SIZES,
                src: tmdbImageUrl("profile", filePath, "h632"),
              }}
              label={`View portrait ${index + 1} of ${name}`}
              onClick={() => {
                if (!full) return;
                setImage({
                  alt: `Portrait ${index + 1} of ${name}`,
                  src: full,
                });
              }}
            />
          );
        })}
      </Rail>
      <ImageDialog image={image} onClose={() => setImage(null)} />
    </PersonSection>
  );
}

export function PersonAwards({
  awards,
  personId,
}: {
  awards: Promise<Awards | null>;
  personId: number;
}): JSX.Element | null {
  const resolved = use(awards);
  if (!hasAwards(resolved)) return null;
  return <AwardsPanelHost awards={resolved} pageKey={`person:${personId}`} />;
}

function FilmGrid({
  dated = false,
  films,
  label,
}: {
  dated?: boolean;
  films: readonly PersonFilm[];
  label: string;
}): JSX.Element {
  return (
    <PosterGrid label={label}>
      {films.map((film) => (
        <MoviePosterLink
          caption={
            dated ? (
              <span className="px-1 text-ui-sm font-medium text-ui-foreground tabular-nums">
                {formatDay(film.date) ?? "No date yet"}
              </span>
            ) : undefined
          }
          detail={film.detail}
          key={film.key}
          movie={film}
          sizes={POSTER_GRID_SIZES}
        />
      ))}
    </PosterGrid>
  );
}

export function PersonNext({
  released,
  upcoming,
}: {
  released: readonly PersonFilm[];
  upcoming: readonly PersonFilm[];
}): JSX.Element | null {
  const { known, watched } = useSeen();
  const unseen = known
    ? rankFilms(released.filter((film) => !watched.has(film.id))).slice(
        0,
        NEXT_MOST,
      )
    : [];
  const sets = compact<NextSet>([
    unseen.length > 0 && {
      key: "unseen",
      label: "Not seen yet",
      posters: <FilmGrid films={unseen} label="Not seen yet" />,
    },
    upcoming.length > 0 && {
      key: "upcoming",
      label: "Still to come",
      posters: (
        <FilmGrid
          dated
          films={upcoming.slice(0, NEXT_MOST)}
          label="Still to come"
        />
      ),
    },
  ]);

  return (
    <WatchNext
      field
      sets={sets}
      title={sets.length === 1 ? sets[0]!.label : undefined}
    />
  );
}
