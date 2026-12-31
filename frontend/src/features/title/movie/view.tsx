import { type JSX, Suspense, use } from "react";
import { cn, MOVIE_HERO } from "@/design/tokens";
import { namesFact, textFact } from "@/features/title/shared/layout";
import {
  TitleHeader,
  TitlePage,
  TitleReviews,
} from "@/features/title/shared/page";
import { NEXT_MOST, type NextSet, WatchNext } from "@/features/detail/next";
import {
  formatReleaseDate,
  runtimeLabel,
} from "@guffin/shared/features/detail/model";
import { type Fact, toFactName } from "@/features/detail/page.model";
import {
  formatCompact,
  formatDay,
  formatPremiere,
  pluralLabel,
} from "@guffin/shared/lib/format";
import { compact } from "@guffin/shared/lib/array";
import { movieHref } from "@guffin/shared/lib/site";
import {
  artworkOf,
  type FilmStats,
  hasFilmStats,
  isReportedMoney,
} from "@guffin/shared/features/movie/model";
import type { MoviePage, MovieReviewsPage } from "./load";
import { ReelProvider, MovieStage } from "./reel";
import { MovieLogActions, MovieLogProvider } from "./log";
import { MoneyCount, MovieBackdropHero, MovieProjection } from "./hero";
import { MOVIE_REVIEWS } from "./reviews";
import { MoviePageChrome } from "./chrome";
import { MoviePosterLink } from "@/design/primitives/media-card";
import { PosterGrid, POSTER_GRID_SIZES } from "@/design/primitives/poster-grid";
import { CollectionStep } from "./collection";

type Movie = MoviePage["movie"];

const MAX_VISIBLE_PEOPLE = 2;

function buildFacts({
  directors,
  language,
  movie,
  writers,
}: Pick<MoviePage, "directors" | "language" | "movie" | "writers">): Fact[] {
  const released = formatReleaseDate(movie.releaseDate);

  return compact<Fact>([
    directors.length > 0 &&
      namesFact(
        pluralLabel(directors.length, "Director", "Directors"),
        MAX_VISIBLE_PEOPLE,
        directors.map(toFactName),
      ),
    writers.length > 0 &&
      namesFact(
        pluralLabel(writers.length, "Writer", "Writers"),
        MAX_VISIBLE_PEOPLE,
        writers.map(toFactName),
      ),
    released && textFact("Released", released),
    language && textFact("Language", language),
    movie.status !== "Unknown" &&
      movie.status !== "Released" &&
      textFact("Status", movie.status),
    isReportedMoney(movie.budget) && {
      label: "Budget",
      value: (index) => <MoneyCount index={index} value={movie.budget ?? 0} />,
    },
    isReportedMoney(movie.revenue) && {
      label: "Revenue",
      value: (index) => <MoneyCount index={index} value={movie.revenue ?? 0} />,
    },
  ]);
}

const counted = (count: number, one: string, many: string) =>
  count > 0 ? `${formatCompact(count)} ${count === 1 ? one : many}` : null;

function describeMovie(movie: Movie, stats: FilmStats | null): string {
  const members = hasFilmStats(stats)
    ? [
        counted(stats.watched, "watched", "watched"),
        counted(stats.listed, "list", "lists"),
        counted(stats.liked, "like", "likes"),
      ].filter(Boolean)
    : [];
  return (
    members.length > 0
      ? members
      : [movie.releaseYear, runtimeLabel(movie.runtimeMinutes)].filter(Boolean)
  ).join(" · ");
}

interface RowFilm {
  id: number;
  posterPath: string | null;
  title: string;
  releaseYear: number | null;
}

function NextPosters({
  films,
  label,
}: {
  films: readonly RowFilm[];
  label: string;
}): JSX.Element {
  return (
    <PosterGrid label={label}>
      {films.slice(0, NEXT_MOST).map((film) => (
        <MoviePosterLink
          key={film.id}
          movie={{
            id: film.id,
            posterPath: film.posterPath,
            title: film.title,
            year: film.releaseYear,
          }}
          sizes={POSTER_GRID_SIZES}
        />
      ))}
    </PosterGrid>
  );
}

function MovieNext({
  neighbours,
}: {
  neighbours: MoviePage["neighbours"];
}): JSX.Element {
  const { director, similar, star } = use(neighbours);
  const set = (
    key: string,
    label: string,
    films: readonly RowFilm[],
  ): NextSet => ({
    key,
    label,
    posters: <NextPosters films={films} label={label} />,
  });

  return (
    <WatchNext
      sets={compact<NextSet>([
        director &&
          set("director", `By ${director.names.join(" & ")}`, director.films),
        star && set("star", `With ${star.names.join(" & ")}`, star.films),
        similar.length > 0 && set("similar", "Similar", similar),
      ])}
    />
  );
}

function releaseFact(
  movie: Movie,
  released: boolean,
  now = new Date(),
): string | null {
  const year = movie.releaseYear ? String(movie.releaseYear) : null;
  if (!released) return formatPremiere(movie.releaseDate, now) ? null : year;
  if (!movie.releaseYear || movie.releaseYear < now.getFullYear()) return year;
  return formatDay(movie.releaseDate, now) ?? year;
}

function MovieHeader(page: MoviePage): JSX.Element {
  const { awards, collection, logo, movie, outside, released, stats } = page;

  return (
    <TitleHeader
      actions={MovieLogActions}
      awards={awards}
      certificate={page.certificate}
      facts={[releaseFact(movie, released), runtimeLabel(movie.runtimeMinutes)]}
      frame={(masthead) => (
        <div
          className={cn(collection && MOVIE_HERO.carousel)}
          data-beside-row={collection ? "" : undefined}
        >
          {collection ? (
            <Suspense fallback={null}>
              <CollectionStep collection={collection} step="previous" />
            </Suspense>
          ) : null}
          {masthead}
          {collection ? (
            <Suspense fallback={null}>
              <CollectionStep collection={collection} step="next" />
            </Suspense>
          ) : null}
        </div>
      )}
      genres={movie.genres}
      guffin={stats}
      id={movie.id}
      kicker={released ? null : formatPremiere(movie.releaseDate)}
      lead={{
        facts: buildFacts(page),
        ink: page.ink,
        maker: page.maker,
        overview: movie.overview,
      }}
      logo={logo}
      mastheadClass={collection ? MOVIE_HERO.carouselName : false}
      media="movie"
      outside={outside}
      tagline={movie.tagline}
      title={movie.title}
      tmdb={{ average: movie.voteAverage, votes: movie.voteCount }}
    />
  );
}

function MovieFilm(page: MoviePage): JSX.Element {
  const { gallery, movie } = page;
  const art = artworkOf(movie);

  return (
    <ReelProvider>
      <MovieStage>
        <MovieLogProvider
          movie={{
            id: movie.id,
            posterPath: movie.posterPath,
            releaseDate: movie.releaseDate,
            title: movie.title,
          }}
        >
          <TitlePage
            backdrop={
              movie.backdropPath ? (
                <MovieBackdropHero focus={page.focus} movie={art} />
              ) : null
            }
            board={MOVIE_REVIEWS}
            gallery={gallery}
            header={<MovieHeader {...page} />}
            heroPath={movie.backdropPath}
            id={movie.id}
            intermission={<MovieProjection movie={art} />}
            media="movie"
            next={<MovieNext neighbours={page.neighbours} />}
            people={{
              cast: page.cast,
              crew: page.crew,
              knownFor: page.knownFor,
            }}
            popularLists={page.popularLists}
            title={movie.title}
            videos={movie.videos}
          />
        </MovieLogProvider>
      </MovieStage>
    </ReelProvider>
  );
}

export function MovieView(page: MoviePage): JSX.Element {
  return (
    <>
      <MoviePageChrome
        description={describeMovie(page.movie, page.stats)}
        hasProviders={page.hasProviders}
        movie={artworkOf(page.movie)}
        palette={page.palette}
        releaseDate={page.movie.releaseDate}
        reviews={false}
      />
      <MovieFilm {...page} />
    </>
  );
}

export function MovieReviewsView({
  focus,
  hasProviders,
  logo,
  movie,
  palette,
  sort,
  stats,
}: MovieReviewsPage): JSX.Element {
  const art = artworkOf(movie);

  return (
    <>
      <MoviePageChrome
        description={describeMovie(movie, stats)}
        hasProviders={hasProviders}
        movie={art}
        palette={palette}
        releaseDate={movie.releaseDate}
        reviews
      />
      <ReelProvider>
        <MovieStage board>
          <TitleReviews
            backdrop={
              movie.backdropPath ? (
                <MovieBackdropHero focus={focus} movie={art} tall={false} />
              ) : null
            }
            board={MOVIE_REVIEWS}
            href={movieHref(movie.id)}
            id={movie.id}
            intermission={<MovieProjection movie={art} />}
            logo={logo}
            media="movie"
            sort={sort}
            title={movie.title}
          />
        </MovieStage>
      </ReelProvider>
    </>
  );
}
