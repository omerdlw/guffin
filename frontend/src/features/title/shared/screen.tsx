import { type JSX, useState } from "react";
import type { VideoModalData } from "@guffin/shared/features/detail/model";
import { Button, Image, Segmented } from "@omerdlw/ui-sdk";
import {
  type MovieVideo,
  tmdbImageSrcSet,
  tmdbImageUrl,
} from "@guffin/shared/lib/tmdb";
import { BLEED_CLASS, cn, CONTAINER_CLASS, LABEL } from "@/design/tokens";
import { Chapter } from "@/design/primitives/chapter";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";
import { Rail } from "@/design/primitives/rail";
import { segment } from "@/design/primitives/segment";
import { backdropAttributes } from "@/lib/backdrop-store";
import "@/motion/effects/curtain.css";
import {
  GALLERY_TABS,
  galleryOriginal,
  type GalleryTab,
  pictureName,
  thumbnailFor,
  WallButton,
} from "./gallery";
import {
  ImageDialog,
  type ImageDialogData,
} from "@/features/detail/image.dialog";
import { DetailSection, DetailSwap } from "@/features/detail/theme";
import { VideoDialog } from "@/features/detail/video.dialog";

type ScreenTab = GalleryTab | "videos";

const RAILS = {
  backdrops: "still",
  posters: "poster",
  videos: "wide",
} as const;

const REACH_STEP = 18;

const SCREEN_WIDTHS = ["w780", "w1280", "original"] as const;

const SCREEN_SIZES = "max(100vw, 46rem)";

const VIDEO_SIZES = "(min-width: 1280px) 264px, (min-width: 640px) 50vw, 100vw";

const VIDEO_ORDER = [
  "Trailer",
  "Teaser",
  "Clip",
  "Featurette",
  "Behind the Scenes",
];

const rankOf = (video: MovieVideo) => {
  const at = VIDEO_ORDER.indexOf(video.type);
  return at === -1 ? VIDEO_ORDER.length : at;
};

const programme = (videos: readonly MovieVideo[]) =>
  videos
    .filter((video) => video.site === "YouTube")
    .toSorted(
      (a, b) =>
        rankOf(a) - rankOf(b) ||
        Number(b.official) - Number(a.official) ||
        (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""),
    );

function Screen({
  onOpen,
  path,
  title,
}: {
  onOpen: () => void;
  path: string;
  title: string;
}): JSX.Element {
  const [reel, setReel] = useState({ last: path, now: path });
  if (reel.now !== path) setReel({ last: reel.now, now: path });

  return (
    <div
      {...backdropAttributes(path)}
      className="screen-curtain relative h-[max(26rem,min(56.25vw,90svh))] w-full overflow-hidden"
    >
      <div className="screen-picture absolute inset-0">
        {[...new Set([reel.last, reel.now])].map((picture) => (
          <Image
            alt=""
            className="absolute inset-0 size-full"
            key={picture}
            placeholder={<span />}
            radius="none"
            sizes={SCREEN_SIZES}
            src={tmdbImageUrl("backdrop", picture, "w1280")}
            srcSet={
              tmdbImageSrcSet("backdrop", picture, SCREEN_WIDTHS) ?? undefined
            }
          />
        ))}
      </div>
      <button
        aria-label={`View this scene of ${title} in full`}
        className="absolute inset-0 cursor-pointer -outline-offset-4"
        onClick={onOpen}
        type="button"
      />
    </div>
  );
}

function VideoCaption({ video }: { video: MovieVideo }): JSX.Element {
  return (
    <span className="flex min-w-0 flex-col gap-0.5 px-1.5 pt-1">
      <span className="truncate text-ui-md font-medium text-ui-foreground">
        {video.name}
      </span>
      <span className="text-ui-sm text-ui-foreground-muted">{video.type}</span>
    </span>
  );
}

export function DetailScreen({
  backdrops,
  hero,
  posters,
  title,
  videos,
}: {
  backdrops: readonly string[];
  hero: string | null;
  posters: readonly string[];
  title: string;
  videos: readonly MovieVideo[];
}): JSX.Element | null {
  const [image, setImage] = useState<ImageDialogData | null>(null);
  const [playing, setPlaying] = useState<VideoModalData | null>(null);
  const shows = programme(videos);
  const counts: Record<ScreenTab, number> = {
    backdrops: backdrops.length,
    posters: posters.length,
    videos: shows.length,
  };
  const labels: Record<ScreenTab, string> = {
    backdrops: "Stills",
    posters: GALLERY_TABS.posters.label,
    videos: "Videos",
  };
  const tabs = (["backdrops", "videos", "posters"] as const).filter(
    (key) => counts[key] > 0,
  );
  const [shelf, setShelf] = useState<{ reach: number; tab: ScreenTab }>({
    reach: REACH_STEP,
    tab: tabs[0] ?? "backdrops",
  });
  const [picked, setPicked] = useState<string | null>(null);
  const tab = tabs.includes(shelf.tab) ? shelf.tab : tabs[0];
  if (!tab) return null;

  const scene =
    picked ?? backdrops.find((path) => path !== hero) ?? backdrops[0] ?? null;
  const trailer = shows.find((video) => video.type === "Trailer") ?? null;
  const more = () =>
    setShelf((current) =>
      current.reach < counts[tab]
        ? { ...current, reach: current.reach + REACH_STEP }
        : current,
    );
  const play = (video: MovieVideo) =>
    setPlaying({ key: video.key, name: video.name });
  const open = (kind: GalleryTab, path: string) => {
    const src = galleryOriginal(kind, path);
    if (!src) return;
    const index = (kind === "backdrops" ? backdrops : posters).indexOf(path);
    setImage({
      alt: pictureName(GALLERY_TABS[kind].noun, index, title),
      src,
    });
  };

  const stills = (kind: GalleryTab) =>
    (kind === "backdrops" ? backdrops : posters)
      .slice(0, shelf.reach)
      .map((path, index) => {
        const { crossOrigin, src, srcSet } = thumbnailFor(kind, path);
        const { aspect, noun, sizes } = GALLERY_TABS[kind];
        const onScreen = kind === "backdrops" && path === scene;
        const name = `${noun} ${index + 1} of ${title}`;
        return (
          <MediaCard
            {...(kind === "backdrops" ? backdropAttributes(path) : null)}
            aspect={aspect}
            image={{ crossOrigin, sizes, src, srcSet }}
            key={path}
            label={
              kind === "posters"
                ? `View ${name}`
                : onScreen
                  ? `Showing ${name}`
                  : `Show ${name} on the screen`
            }
            onClick={() =>
              kind === "backdrops" ? setPicked(path) : open(kind, path)
            }
            overlay={
              onScreen ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-1 rounded-[inherit] ring-2 ring-ui-primary ring-inset"
                />
              ) : null
            }
          />
        );
      });

  return (
    <DetailSection className={cn(BLEED_CLASS, "flex flex-col")} cue="shelf">
      {scene ? (
        <Screen
          onOpen={() => open("backdrops", scene)}
          path={scene}
          title={title}
        />
      ) : null}
      <div className={cn(CONTAINER_CLASS, scene && "-mt-28 sm:-mt-40")}>
        <Chapter
          actions={
            trailer ? (
              <Button intent="primary" onClick={() => play(trailer)} size="lg">
                <Icon icon="solar:play-bold" size={16} />
                Play the trailer
              </Button>
            ) : null
          }
          note={counts[tab]}
          title={labels[tab]}
        />
        <div className="mb-4 flex items-center justify-between gap-3">
          {tabs.length > 1 ? (
            <Segmented
              aria-label="What to look at"
              className="min-w-0"
              items={tabs.map((key) => segment({ key, label: labels[key] }))}
              onChange={(next) => setShelf({ reach: REACH_STEP, tab: next })}
              value={tab}
            />
          ) : (
            <span className={LABEL}>{labels[tab]}</span>
          )}
          {tab === "videos" ? null : <WallButton set={tab} />}
        </div>
        <DetailSwap cue="slides" id={tab}>
          <Rail
            item={RAILS[tab]}
            label={labels[tab]}
            onNearEnd={more}
            part="still"
          >
            {tab === "videos"
              ? shows.slice(0, shelf.reach).map((video) => (
                  <MediaCard
                    aspect="video"
                    caption={<VideoCaption video={video} />}
                    fallbackIcon="solar:video-frame-play-horizontal-bold"
                    image={{
                      sizes: VIDEO_SIZES,
                      src: `https://img.youtube.com/vi/${encodeURIComponent(video.key)}/hqdefault.jpg`,
                    }}
                    key={video.id}
                    label={`Play ${video.name}`}
                    onClick={() => play(video)}
                    overlay={
                      <span className="center pointer-events-none absolute inset-0 bg-ui-background/25 text-ui-foreground">
                        <Icon icon="solar:play-circle-bold" size={44} />
                      </span>
                    }
                  />
                ))
              : stills(tab)}
          </Rail>
        </DetailSwap>
      </div>
      <ImageDialog image={image} onClose={() => setImage(null)} />
      <VideoDialog video={playing} onClose={() => setPlaying(null)} />
    </DetailSection>
  );
}
