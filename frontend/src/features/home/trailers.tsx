import { type JSX, useState } from "react";
import { Image } from "@omerdlw/ui-sdk";
import { VideoDialog } from "@/features/detail/video.dialog";
import type { VideoModalData } from "@guffin/shared/features/detail/model";
import { HOME } from "./classes";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { formatReleaseDay } from "@guffin/shared/lib/format";
import { type Trailer } from "@guffin/shared/features/home/model";
import { WIDE_SIZES } from "./classes";
import { ChapterHead, titleKey } from "./parts";
import { HomePart, HomeSection, HomeSwap } from "./theme";
import { PosterScrim } from "@/design/primitives/poster-scrim";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";

const dayOf = (trailer: Trailer) =>
  trailer.publishedAt
    ? formatReleaseDay(trailer.publishedAt.slice(0, 10))
    : null;

function TrailerCard({ trailer }: { trailer: Trailer }): JSX.Element {
  const [playing, setPlaying] = useState<VideoModalData | null>(null);
  const day = dayOf(trailer);
  return (
    <>
      <MediaCard
        aspect="video"
        fallbackIcon="solar:video-frame-play-horizontal-bold"
        image={{
          crossOrigin: "anonymous",
          sizes: WIDE_SIZES,
          src: tmdbImageUrl("backdrop", trailer.backdropPath, "w780"),
        }}
        label={`Play the trailer for ${trailer.title}`}
        onClick={() => {
          setPlaying({
            key: trailer.videoKey,
            name: `${trailer.title}: ${trailer.name}`,
          });
        }}
        overlay={
          <>
            <div className="center pointer-events-none absolute inset-0 text-ui-foreground">
              <Icon icon="solar:play-circle-bold" size={48} />
            </div>
            <PosterScrim className="flex min-w-0 flex-col gap-1 p-4 pt-20">
              <h3 className="truncate text-ui-md font-semibold text-(--scrim-ink)">
                {trailer.title}
              </h3>
              <span className="flex min-h-5 min-w-0 items-center gap-1.5 text-ui-sm font-medium text-(--scrim-soft) tabular-nums">
                <span className="truncate">{trailer.name}</span>
                {day ? <span className="ml-auto shrink-0">{day}</span> : null}
              </span>
            </PosterScrim>
          </>
        }
      />
      <VideoDialog video={playing} onClose={() => setPlaying(null)} />
    </>
  );
}

const POOL = 6;

function Entry({
  onChoose,
  trailer,
}: {
  onChoose: () => void;
  trailer: Trailer;
}): JSX.Element {
  const day = dayOf(trailer);
  return (
    <button
      aria-label={`Feature the trailer for ${trailer.title}`}
      className={HOME.trailerEntry}
      onClick={onChoose}
      type="button"
    >
      <span className="relative block aspect-video w-28 shrink-0 overflow-hidden rounded-ui-sm bg-ui-overlay">
        <Image
          alt=""
          sizes="112px"
          src={tmdbImageUrl("backdrop", trailer.backdropPath, "w300")!}
          className="absolute inset-0"
          radius="none"
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-ui-md font-semibold text-ui-foreground-muted group-hover:text-ui-foreground">
          {trailer.title}
        </span>
        <span className="truncate text-ui-sm text-ui-foreground-muted">
          {trailer.name}
        </span>
        {day ? (
          <span className="text-ui-sm text-ui-foreground-muted/60 tabular-nums">
            {day}
          </span>
        ) : null}
      </span>
    </button>
  );
}

export function HomeTrailers({
  trailers,
}: {
  trailers: Trailer[];
}): JSX.Element | null {
  const [chosen, setChosen] = useState(0);
  if (trailers.length < 2) return null;
  const pool = trailers.slice(0, POOL);
  const feature = pool[chosen] ?? pool[0]!;
  return (
    <HomeSection className="flex w-full flex-col" cue="screen">
      <ChapterHead title="Latest trailers" />
      <div className={HOME.trailers}>
        <HomeSwap cue="slides" id={titleKey(feature)}>
          <HomePart name="projection">
            <TrailerCard trailer={feature} />
          </HomePart>
        </HomeSwap>
        <ul className="flex flex-col justify-between gap-2">
          {pool.map((trailer, index) =>
            index === chosen ? null : (
              <HomePart
                as="li"
                index={index}
                key={titleKey(trailer)}
                name="entry"
              >
                <Entry onChoose={() => setChosen(index)} trailer={trailer} />
              </HomePart>
            ),
          )}
        </ul>
      </div>
    </HomeSection>
  );
}
