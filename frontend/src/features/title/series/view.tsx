import { type JSX, Suspense } from "react";
import { DetailStage } from "@/features/title/shared/stage";
import { SerialStageRoot } from "@/features/title/shared/feature";
import { namesFact, textFact } from "@/features/title/shared/layout";
import {
  TitleHeader,
  TitlePage,
  TitleReviews,
} from "@/features/title/shared/page";
import { DetailSection } from "@/features/detail/theme";
import {
  formatReleaseDate,
  runtimeLabel,
} from "@guffin/shared/features/detail/model";
import { type Fact, toFactName } from "@/features/detail/page.model";
import { seriesHref } from "@guffin/shared/lib/site";
import { compact, uniqueById } from "@guffin/shared/lib/array";
import {
  languageName,
  pluralLabel,
  regionName,
  yearOf,
} from "@guffin/shared/lib/format";
import {
  airSpan,
  seriesArtworkKey,
  seriesStatusFact,
} from "@guffin/shared/features/series/model";
import { SeriesPageChrome } from "./chrome";
import { SeriesBackdropHero } from "./hero";
import { TitleProjection } from "@/features/title/shared/projection";
import { SeriesLogActions } from "./log";
import { SeriesLogProvider } from "@/features/log/series/state";
import { SERIES_REVIEWS } from "./reviews";
import { SeriesNext } from "./rails";
import { SeasonRail, SeasonRailSkeleton } from "./seasons";
import { SeasonsAction } from "@/features/title/shared/views";
import type { SeriesPage, SeriesReviewsPage } from "./load";

type Series = SeriesPage["series"];

const MAX_VISIBLE_PEOPLE = 2;

function buildFacts(series: Series): Fact[] {
  const creators = uniqueById(series.creators);
  const premiered = formatReleaseDate(series.firstAirDate);
  const language = languageName(series.originalLanguage);
  const status = seriesStatusFact(series);
  const finished = status === "Ended" || status === "Canceled";
  const lastAired = finished ? formatReleaseDate(series.lastAirDate) : null;
  const runtime = runtimeLabel(series.runtimeMinutes);
  const countries = series.originCountries.map(regionName);

  return compact<Fact>([
    creators.length > 0 &&
      namesFact(
        pluralLabel(creators.length, "Creator", "Creators"),
        MAX_VISIBLE_PEOPLE,
        creators.map(toFactName),
      ),
    premiered && textFact("Premiered", premiered),
    lastAired && textFact("Last aired", lastAired),
    series.episodeCount > 0 &&
      textFact("Episodes", String(series.episodeCount)),
    runtime && textFact("Runtime", `${runtime} an episode`),
    status && textFact("Status", status),
    language && textFact("Language", language),
    countries.length > 0 &&
      textFact(
        pluralLabel(countries.length, "Country", "Countries"),
        countries.join(", "),
      ),
  ]);
}

function SeriesHeader({
  awards,
  certificate,
  frames,
  ink,
  logo,
  maker,
  outside,
  series,
  stats,
}: SeriesPage): JSX.Element {
  const opening =
    series.seasons.find((season) => season.number >= 1) ?? series.seasons[0];

  return (
    <TitleHeader
      actions={SeriesLogActions}
      awards={awards}
      certificate={certificate}
      facts={[airSpan(series), runtimeLabel(series.runtimeMinutes)]}
      genres={series.genres}
      guffin={stats}
      id={series.id}
      lead={{
        facts: buildFacts(series),
        ink,
        maker,
        overview: series.overview,
      }}
      logo={logo}
      media="series"
      moreActions={
        opening ? (
          <SeasonsAction id={series.id} season={opening.number} />
        ) : null
      }
      outside={outside}
      tagline={series.tagline}
      title={series.title}
      tmdb={{ average: series.voteAverage, votes: series.voteCount }}
    >
      {series.seasons.length > 0 ? (
        <DetailSection
          className="mt-20 w-full text-left sm:mt-24 lg:mt-32"
          cue="row"
        >
          <h2 className="sr-only">Seasons</h2>
          <Suspense
            fallback={<SeasonRailSkeleton count={series.seasons.length} />}
          >
            <SeasonRail
              frames={frames}
              part="season"
              seasons={series.seasons}
              series={series}
            />
          </Suspense>
        </DetailSection>
      ) : null}
    </TitleHeader>
  );
}

const loggedOf = ({
  hasAired,
  series,
}: Pick<SeriesPage, "hasAired" | "series">) => ({
  hasAired,
  id: series.id,
  posterPath: series.posterPath,
  title: series.title,
  year: yearOf(series.firstAirDate),
});

function SeriesFilm(page: SeriesPage): JSX.Element {
  const { gallery, series } = page;

  return (
    <SeriesLogProvider series={loggedOf(page)}>
      <DetailStage root={SerialStageRoot}>
        <TitlePage
          back="Back to the series"
          backdrop={
            series.backdropPath ? (
              <SeriesBackdropHero
                artwork={seriesArtworkKey(series.id)}
                focus={page.focus}
                series={series}
              />
            ) : null
          }
          board={SERIES_REVIEWS}
          gallery={gallery}
          header={<SeriesHeader {...page} />}
          heroPath={series.backdropPath}
          id={series.id}
          intermission={
            <TitleProjection
              artwork={seriesArtworkKey(series.id)}
              backdropPath={series.backdropPath}
              title={series.title}
            />
          }
          media="series"
          next={<SeriesNext neighbours={page.neighbours} />}
          people={{
            cast: page.cast,
            crew: page.crew,
            knownFor: page.knownFor,
          }}
          popularLists={page.popularLists}
          title={series.title}
          videos={series.videos}
        />
      </DetailStage>
    </SeriesLogProvider>
  );
}

export function SeriesView(page: SeriesPage): JSX.Element {
  const { series } = page;

  return (
    <>
      <SeriesPageChrome
        artwork={seriesArtworkKey(series.id)}
        description={page.description}
        hasProviders={page.hasProviders}
        palette={page.palette}
        series={series}
      />
      <SeriesFilm {...page} />
    </>
  );
}

export function SeriesReviewsView(page: SeriesReviewsPage): JSX.Element {
  const { logo, series } = page;
  const artwork = seriesArtworkKey(series.id);

  return (
    <>
      <SeriesLogProvider series={loggedOf(page)}>
        <SeriesPageChrome
          artwork={artwork}
          description={page.description}
          palette={page.palette}
          reviews
          series={series}
        />
        <DetailStage>
          <TitleReviews
            backdrop={
              series.backdropPath ? (
                <SeriesBackdropHero
                  artwork={artwork}
                  focus={page.focus}
                  series={series}
                  tall={false}
                />
              ) : null
            }
            board={SERIES_REVIEWS}
            href={seriesHref(series.id)}
            id={series.id}
            intermission={
              <TitleProjection
                artwork={artwork}
                backdropPath={series.backdropPath}
                title={series.title}
              />
            }
            logo={logo}
            media="series"
            sort={page.sort}
            title={series.title}
          />
        </DetailStage>
      </SeriesLogProvider>
    </>
  );
}
