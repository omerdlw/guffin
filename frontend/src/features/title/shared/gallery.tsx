import {
  ImageDialog,
  type ImageDialogData,
} from "@/features/detail/image.dialog";
import { useEffect, useRef, useState } from "react";
import { Button, Segmented } from "@omerdlw/ui-sdk";
import { cn, DETAIL, LABEL, RADIUS } from "@/design/tokens";
import { useWall } from "@/motion/choreography/stage";
import {
  WALL_SIZES,
  type WallPicture,
  type WallSet,
} from "@/features/detail/page.model";
import { DetailPart, DetailSection, DetailSwap } from "@/features/detail/theme";
import { Heading } from "./layout";
import { useWallSet } from "./stage";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { backdropAttributes } from "@/lib/backdrop-store";
import { Icon } from "@/design/primitives/icon";
import {
  MediaCard,
  type MediaCardAspect,
} from "@/design/primitives/media-card";
import type { RailItem } from "@/design/primitives/rail";
import { segment } from "@/design/primitives/segment";
import { tipProps } from "@/design/primitives/tip";

const WALL_REACH_STEP = 30;

const MEDIA_GRID_CLASS: Record<MediaCardAspect, string> = {
  free: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
  poster: "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8",
  square: "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6",
  video: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4",
};

export function WallButton({ set }: { set: string }) {
  const wall = useWall();
  const { choose } = useWallSet();
  const button = useRef<HTMLButtonElement>(null);
  if (!wall) return null;
  return (
    <Button
      {...tipProps("See the whole gallery", { kind: "control" })}
      aria-label="See the whole gallery"
      icon
      onClick={() => {
        choose(set);
        wall.open(button.current?.closest("section") ?? null);
      }}
      ref={button}
      type="button"
    >
      <Icon icon="solar:widget-bold" size={16} />
    </Button>
  );
}

function useWallReach(total: number) {
  const [reach, setReach] = useState(WALL_REACH_STEP);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = sentinel.current;
    if (!element || reach >= total) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setReach((count) => count + WALL_REACH_STEP);
      },
      { rootMargin: "0px 0px 100% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [reach, total]);

  return { reach, resetReach: () => setReach(WALL_REACH_STEP), sentinel };
}

function GalleryWall({
  back,
  sets,
  title,
}: {
  back: string;
  sets: WallSet[];
  title: string;
}) {
  const wall = useWall();
  const { set } = useWallSet();
  const [image, setImage] = useState<ImageDialogData | null>(null);
  const [chosenKey, setChosenKey] = useState(set ?? sets[0]?.key);
  const shown = sets.find((item) => item.key === chosenKey) ?? sets[0];
  const { reach, resetReach, sentinel } = useWallReach(
    shown?.pictures.length ?? 0,
  );

  if (!shown) return null;

  const choose = (key: string) => {
    setChosenKey(key);
    resetReach();
  };

  const open = (picture: WallPicture, index: number) => {
    if (!picture.full) return;
    setImage({
      alt: pictureName(shown.noun, index, title),
      src: picture.full,
    });
  };

  return (
    <div
      className={`mx-auto w-full ${DETAIL.galleryWall} px-4 pt-16 sm:px-6 sm:pt-20 lg:px-8`}
    >
      <DetailSection className="flex w-full flex-col" cue="wall">
        <Heading
          actions={
            <div className="flex items-center gap-2">
              {sets.length > 1 ? (
                <Segmented
                  size="sm"
                  aria-label="Gallery images"
                  items={sets
                    .map((item) => ({
                      count: item.pictures.length,
                      key: item.key,
                      label: item.label,
                    }))
                    .map(segment)}
                  onChange={choose}
                  value={shown.key}
                />
              ) : null}
              <Button className={LABEL} onClick={() => wall?.close()} size="sm">
                <Icon icon="solar:close-bold" size={14} />
                {back}
              </Button>
            </div>
          }
          title={`${title} · Gallery`}
        />
        <DetailSwap
          className={cn("grid gap-3", MEDIA_GRID_CLASS[shown.aspect])}
          cue="tiles"
          id={shown.key}
        >
          <div className="contents">
            {shown.pictures.slice(0, reach).map((picture, index) => (
              <div
                className="overflow-hidden"
                key={picture.path}
                style={{ borderRadius: RADIUS.md }}
              >
                <DetailPart index={index} name="tile">
                  <MediaCard
                    {...(shown.pickable
                      ? backdropAttributes(picture.path)
                      : null)}
                    aspect={shown.aspect}
                    image={{
                      crossOrigin: picture.crossOrigin,
                      sizes: picture.sizes,
                      src: picture.src,
                      srcSet: picture.srcSet,
                    }}
                    label={`View ${shown.noun} ${index + 1} of ${title}`}
                    onClick={() => open(picture, index)}
                  />
                </DetailPart>
              </div>
            ))}
          </div>
        </DetailSwap>
        <div aria-hidden="true" className="h-px" ref={sentinel} />
        <ImageDialog image={image} onClose={() => setImage(null)} />
      </DetailSection>
    </div>
  );
}

export type GalleryTab = "backdrops" | "posters";

export const GALLERY_TABS: Record<
  GalleryTab,
  {
    aspect: MediaCardAspect;
    item: RailItem;
    label: string;
    noun: string;
    sizes: string;
  }
> = {
  backdrops: {
    aspect: "video",
    item: "still",
    label: "Backdrops",
    noun: "scene",
    sizes: "(min-width: 1280px) 330px, (min-width: 640px) 50vw, 100vw",
  },
  posters: {
    aspect: "poster",
    item: "poster",
    label: "Posters",
    noun: "poster",
    sizes: "(min-width: 768px) 160px, 30vw",
  },
};

const GALLERY_TAB_ORDER: readonly GalleryTab[] = ["backdrops", "posters"];

const THUMBNAIL_WIDTHS = {
  backdrops: ["w300", "w780", "w1280"],
  posters: ["w185", "w342", "w500", "w780"],
} as const;

export function thumbnailFor(tab: GalleryTab, path: string) {
  if (tab === "backdrops") {
    return {
      crossOrigin: "anonymous" as const,
      src: tmdbImageUrl("backdrop", path, "w780"),
      srcSet:
        tmdbImageSrcSet("backdrop", path, THUMBNAIL_WIDTHS.backdrops) ??
        undefined,
    };
  }
  return {
    crossOrigin: undefined,
    src: tmdbImageUrl("poster", path, "w500"),
    srcSet:
      tmdbImageSrcSet("poster", path, THUMBNAIL_WIDTHS.posters) ?? undefined,
  };
}

export function galleryOriginal(tab: GalleryTab, path: string) {
  return tab === "backdrops"
    ? tmdbImageUrl("backdrop", path, "original")
    : tmdbImageUrl("poster", path, "original");
}

export const pictureName = (noun: string, index: number, title: string) =>
  `${noun[0].toUpperCase()}${noun.slice(1)} ${index + 1} of ${title}`;

function wallSet(key: GalleryTab, images: readonly string[]): WallSet {
  const { aspect, label, noun } = GALLERY_TABS[key];
  const sizes = key === "backdrops" ? WALL_SIZES.video : WALL_SIZES.poster;
  return {
    aspect,
    key,
    label,
    noun,
    pictures: images.map((path) => {
      const { crossOrigin, src, srcSet } = thumbnailFor(key, path);
      const full = galleryOriginal(key, path);
      return { crossOrigin, full, path, sizes, src, srcSet };
    }),
    pickable: key === "backdrops",
  };
}

export function DetailGalleryWall({
  back = "Back to the film",
  backdrops,
  posters,
  title,
}: {
  back?: string;
  backdrops: readonly string[];
  posters: readonly string[];
  title: string;
}) {
  const images: Record<GalleryTab, readonly string[]> = { backdrops, posters };
  const sets = GALLERY_TAB_ORDER.filter((key) => images[key].length > 0).map(
    (key) => wallSet(key, images[key]),
  );
  return <GalleryWall back={back} sets={sets} title={title} />;
}
