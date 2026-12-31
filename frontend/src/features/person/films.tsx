import { type JSX, useState } from "react";
import { Segmented } from "@omerdlw/ui-sdk";
import { cn, DETAIL, LABEL } from "@/design/tokens";
import { Chapter } from "@/design/primitives/chapter";
import { MediaCard, MoviePosterLink } from "@/design/primitives/media-card";
import {
  POSTER_GRID,
  POSTER_GRID_SIZES,
} from "@/design/primitives/poster-grid";
import { PosterScrim } from "@/design/primitives/poster-scrim";
import { segment } from "@/design/primitives/segment";
import { SeenMark, useSeen } from "@/features/log/movie/state";
import { movieHref } from "@guffin/shared/lib/site";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { getDecades, rankFilms } from "@guffin/shared/features/person/credits";
import type { PersonFilm } from "@guffin/shared/features/person/model";
import { PersonPart, PersonSection, PersonSwap } from "./theme";
import "@/motion/effects/edge.css";

const FIRST = 18;

type FilmLogos = Readonly<
  Record<number, { aspect: number; mono: boolean; path: string }>
>;

function FilmPoster({ film }: { film: PersonFilm }): JSX.Element {
  return (
    <MoviePosterLink
      detail={film.detail}
      movie={film}
      overlay={<SeenMark id={film.id} />}
      sizes={POSTER_GRID_SIZES}
    />
  );
}

function FilmFrame({
  film,
  logo,
}: {
  film: PersonFilm;
  logo: FilmLogos[number] | undefined;
}): JSX.Element {
  const still = film.backdropPath ?? null;
  const label = film.year ? `${film.title} (${film.year})` : film.title;
  const mark = logo ? tmdbImageUrl("logo", logo.path, "w300") : null;

  return (
    <MediaCard
      aspect="video"
      fallbackIcon="solar:clapperboard-play-bold"
      href={movieHref(film.id)}
      image={{
        crossOrigin: "anonymous",
        sizes: "(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw",
        src: still
          ? tmdbImageUrl("backdrop", still, "w780")
          : tmdbImageUrl("poster", film.posterPath, "w342"),
      }}
      label={label}
      overlay={
        <>
          <SeenMark id={film.id} />
          <PosterScrim className="flex min-w-0 items-end justify-between gap-4 p-4 pt-24">
            {mark && logo ? (
              <img
                alt=""
                className={cn(
                  "h-auto max-h-11 w-auto min-w-0 object-contain object-bottom-left",
                  logo.mono && DETAIL.logoLit,
                )}
                height={Math.round(300 / logo.aspect)}
                src={mark}
                width={300}
              />
            ) : (
              <span className="min-w-0 truncate font-zuume text-figure uppercase text-(--scrim-ink)">
                {film.title}
              </span>
            )}
            {film.year ? (
              <span className="shrink-0 text-ui-sm font-medium text-(--scrim-soft) tabular-nums">
                {film.year}
              </span>
            ) : null}
          </PosterScrim>
        </>
      }
      tooltip={label}
    />
  );
}

function SeenLine({
  films,
}: {
  films: readonly PersonFilm[];
}): JSX.Element | null {
  const { known, watched } = useSeen();
  const seen = known ? films.filter((film) => watched.has(film.id)).length : 0;
  if (seen === 0) return null;
  return (
    <p className={cn(LABEL, "mb-4 text-watched tabular-nums")}>
      {seen} of {films.length} seen
    </p>
  );
}

export function PersonFilms({
  films,
  logos = {},
  wide,
}: {
  films: readonly PersonFilm[];
  logos?: FilmLogos;
  wide: boolean;
}): JSX.Element {
  const decades = getDecades(films);
  const shelves = [
    {
      films: rankFilms(films).slice(0, FIRST),
      key: "first",
      label: films.length > FIRST ? "Best known" : "All",
    },
    ...decades,
  ];
  const [chosen, setChosen] = useState("first");
  const shelf = shelves.find(({ key }) => key === chosen) ?? shelves[0]!;

  return (
    <PersonSection className="flex w-full flex-col" cue="films">
      <Chapter
        actions={
          decades.length > 1 ? (
            <Segmented
              aria-label="Choose a decade"
              className="edge-fade max-w-full min-w-0"
              items={shelves.map(({ key, label }) => segment({ key, label }))}
              onChange={setChosen}
              value={shelf.key}
            />
          ) : null
        }
        note={films.length}
        title={films.length === 1 ? "Film" : "Films"}
      />
      <SeenLine films={films} />
      <PersonSwap
        as="ul"
        className={cn(
          "grid w-full",
          wide
            ? "grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
            : POSTER_GRID,
        )}
        cue="tiles"
        id={shelf.key}
      >
        {shelf.films.map((film, index) => (
          <PersonPart
            as="li"
            className="min-w-0 list-none"
            index={index}
            key={film.key}
            name="tile"
          >
            {wide ? (
              <FilmFrame film={film} logo={logos[film.id]} />
            ) : (
              <FilmPoster film={film} />
            )}
          </PersonPart>
        ))}
      </PersonSwap>
    </PersonSection>
  );
}
