import { type JSX, useEffect, useRef } from "react";
import { runtimeLabel } from "@guffin/shared/features/detail/model";
import {
  countLabel,
  seasonArtworkKey,
} from "@guffin/shared/features/series/model";
import { compact } from "@guffin/shared/lib/array";
import { formatDay, yearOf } from "@guffin/shared/lib/format";
import { seasonHref, seriesHref } from "@guffin/shared/lib/site";
import {
  type SeasonDetails,
  tmdbImageSrcSet,
  tmdbImageUrl,
} from "@guffin/shared/lib/tmdb";
import { MediaCard } from "@/design/primitives/media-card";
import { DockLink } from "@/design/dock/link";
import { cn, LABEL } from "@/design/tokens";
import { useBackdropPath } from "@/features/detail/artwork";
import {
  DetailLogo,
  DetailReviewsLayout,
} from "@/features/title/shared/layout";
import { ReviewsHeader } from "@/features/title/shared/reviews";
import { DetailStage } from "@/features/title/shared/stage";
import { DetailPart, DetailSection, DetailSwap } from "@/features/detail/theme";
import { SeriesLogProvider } from "@/features/log/series/state";
import { ReviewText } from "@/features/reviews/card";
import { backdropAttributes } from "@/lib/backdrop-store";
import { CENTRE } from "@guffin/shared/features/detail/focus";
import { SeriesPageChrome } from "./chrome";
import { SeriesBackdropHero } from "./hero";
import { TitleProjection } from "@/features/title/shared/projection";
import type { SeasonPage } from "./load";
import { EpisodeMark } from "./marks";

type Episode = SeasonDetails["episodes"][number];

const STILL_SIZES = "(min-width: 640px) 18rem, 100vw";

const STILL_WIDTHS = ["w300", "w780"] as const;

const META = cn(LABEL, "text-ui-foreground-muted tabular-nums");

const NUMERAL = "block px-1 font-zuume text-display-sm tabular-nums";

function seasonRuntime(season: SeasonDetails): string | null {
  return runtimeLabel(
    season.episodes.reduce(
      (total, episode) => total + (episode.runtimeMinutes ?? 0),
      0,
    ),
  );
}

function seasonDescription(season: SeasonDetails): string {
  return compact<string>([
    season.name,
    season.episodes.length > 0 && countLabel(season.episodes.length, "episode"),
  ]).join(" · ");
}

function seasonFacts(season: SeasonDetails): string {
  return compact<string>([
    season.name,
    season.airYear ? String(season.airYear) : null,
    season.episodes.length > 0 && countLabel(season.episodes.length, "episode"),
    seasonRuntime(season),
  ]).join(" · ");
}

function SeasonNumbers({ season, series }: SeasonPage): JSX.Element {
  const row = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = row.current;
    const lit = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !lit) return;
    const box = lit.getBoundingClientRect();
    const view = list.getBoundingClientRect();
    list.scrollLeft += box.left + box.width / 2 - view.left - view.width / 2;
  }, [season.number]);

  return (
    <DetailPart className="w-full min-w-0" name="control">
      <nav aria-label="Seasons">
        <ul
          className="flex w-full gap-5 overflow-x-auto [scrollbar-width:none]"
          ref={row}
        >
          {series.seasons.map((entry, index) => (
            <li
              className={cn(
                "shrink-0",
                index === 0 && "ml-auto",
                index === series.seasons.length - 1 && "mr-auto",
              )}
              key={entry.id}
            >
              <DockLink
                aria-current={
                  entry.number === season.number ? "page" : undefined
                }
                aria-label={entry.name}
                className={cn(
                  NUMERAL,
                  entry.number === season.number
                    ? "text-ui-foreground"
                    : "text-ui-foreground/30 hover:text-ui-foreground/70",
                )}
                href={seasonHref(series.id, entry.number)}
              >
                {entry.number === 0 ? "SP" : entry.number}
              </DockLink>
            </li>
          ))}
        </ul>
      </nav>
    </DetailPart>
  );
}

function SeasonIntro(page: SeasonPage): JSX.Element {
  const { season } = page;

  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-5 text-center">
      <SeasonNumbers {...page} />
      <DetailPart as="p" className={META} name="control">
        {seasonFacts(season)}
      </DetailPart>
      {season.overview ? (
        <DetailPart className="flex justify-center" name="control">
          <ReviewText
            clamp={false}
            className="text-center"
            content={season.overview}
            fold="brief"
            id={`season-${season.number}`}
            isSpoiler={false}
            key={season.number}
            toggleClassName="self-center"
          />
        </DetailPart>
      ) : null}
    </div>
  );
}

function EpisodeRow({
  aired,
  episode,
  index,
  season,
}: {
  aired: boolean;
  episode: Episode;
  index: number;
  season: number;
}): JSX.Element {
  const src = tmdbImageUrl("backdrop", episode.stillPath, "w780");
  const line = compact<string>([
    `Episode ${episode.number}`,
    formatDay(episode.airDate),
    runtimeLabel(episode.runtimeMinutes),
  ]).join(" · ");

  return (
    <DetailPart as="li" index={index} name="review">
      <article className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
        <div className="w-full shrink-0 sm:w-72">
          <MediaCard
            {...backdropAttributes(episode.stillPath)}
            aspect="video"
            framed={false}
            image={{
              sizes: STILL_SIZES,
              src,
              srcSet:
                tmdbImageSrcSet("backdrop", episode.stillPath, STILL_WIDTHS) ??
                undefined,
            }}
            label={episode.name}
            overlay={
              aired ? (
                <EpisodeMark
                  episode={episode.number}
                  name={episode.name}
                  season={season}
                />
              ) : null
            }
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className={META}>{line}</p>
          <h3 className="font-zuume text-figure text-balance wrap-anywhere text-ui-foreground uppercase">
            {episode.name}
          </h3>
          {episode.overview ? (
            <ReviewText
              clamp={false}
              content={episode.overview}
              fold="brief"
              id={String(episode.id)}
              isSpoiler={false}
            />
          ) : null}
        </div>
      </article>
    </DetailPart>
  );
}

function SeasonBoard(page: SeasonPage): JSX.Element {
  const { aired, season } = page;

  return (
    <DetailSection className="flex w-full flex-col gap-14" cue="board" hero>
      <h2 className="sr-only">{season.name}</h2>
      <SeasonIntro {...page} />
      <DetailSwap
        as="ol"
        className="flex flex-col gap-12"
        cue="reviews"
        id={String(season.number)}
      >
        {season.episodes.length > 0 ? (
          season.episodes.map((episode, index) => (
            <EpisodeRow
              aired={season.number >= 1 && aired.includes(episode.number)}
              episode={episode}
              index={index}
              key={episode.id}
              season={season.number}
            />
          ))
        ) : (
          <DetailPart
            as="li"
            className="py-10 text-center text-ui-md text-ui-foreground-muted"
            name="review"
          >
            No episodes yet
          </DetailPart>
        )}
      </DetailSwap>
    </DetailSection>
  );
}

export function SeasonView(page: SeasonPage): JSX.Element {
  const { aired, logo, palette, season } = page;
  const series = {
    ...page.series,
    backdropPath: useBackdropPath(
      "series",
      page.series.id,
      page.series.backdropPath,
    ),
  };
  const artwork = seasonArtworkKey(series.id, season.number);

  return (
    <SeriesLogProvider
      series={{
        hasAired: page.hasAired,
        id: series.id,
        posterPath: series.posterPath,
        season: season.number,
        title: series.title,
        year: yearOf(series.firstAirDate),
      }}
    >
      <SeriesPageChrome
        aired={season.episodes
          .filter((episode) => aired.includes(episode.number))
          .map((episode) => ({
            airDate: episode.airDate!,
            episode: episode.number,
            season: season.number,
          }))}
        artwork={artwork}
        description={seasonDescription(season)}
        name={`series-${series.id}-season-${season.number}`}
        palette={palette}
        season={{ episodes: aired, number: season.number }}
        series={series}
      />
      <DetailStage>
        <DetailReviewsLayout
          backdrop={
            series.backdropPath ? (
              <SeriesBackdropHero
                artwork={artwork}
                focus={
                  series.backdropPath === page.series.backdropPath
                    ? page.focus
                    : CENTRE
                }
                series={series}
                tall={false}
              />
            ) : null
          }
          className="movie-page"
          header={
            <ReviewsHeader
              href={seriesHref(series.id)}
              logo={
                logo ? <DetailLogo logo={logo} title={series.title} /> : null
              }
              title={series.title}
            />
          }
          intermission={
            <TitleProjection
              artwork={artwork}
              backdropPath={series.backdropPath}
              title={series.title}
            />
          }
          main={<SeasonBoard {...page} />}
        />
      </DetailStage>
    </SeriesLogProvider>
  );
}
