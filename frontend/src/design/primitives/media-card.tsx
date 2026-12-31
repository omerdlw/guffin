import { type CSSProperties, Fragment, type ReactNode } from "react";
import { useDockHoldable } from "@omerdlw/core/dock";
import { Image } from "@omerdlw/ui-sdk";
import { cn, recipe, type RecipeProps } from "@/design/tokens/recipe";
import { RADIUS } from "@/design/tokens/shape";
import { Icon } from "@/design/primitives/icon";
import { DockLink } from "@/design/dock/link";
import { tipProps } from "@/design/primitives/tip";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { movieHref } from "@guffin/shared/lib/site";
import { readable } from "@/motion/webgl/gl";
import { type HoldTitle, toHoldThing } from "./hold";
import { useSeriesTag } from "./series-tag";
import { cursorProps } from "@/motion/cursor/props";

const ASPECT = {
  free: "",
  poster: "aspect-2/3",
  square: "aspect-square",
  video: "aspect-video",
} as const;

const mediaCardVariants = recipe({
  base: "media-card group/media flex min-w-0 flex-col gap-1.5 outline-none",
  variants: {
    aspect: { free: "", poster: "w-full", square: "w-full", video: "w-full" },
  },
  defaultVariants: { aspect: "poster" },
});

const mediaFrameVariants = recipe({
  base: "relative isolate overflow-hidden",
  variants: {
    aspect: ASPECT,
    framed: { false: "", true: "bg-ui-control" },
    shaded: { false: "", true: "mask-[linear-gradient(#000_0_0)]" },
  },
  defaultVariants: { aspect: "poster", framed: true, shaded: false },
});

type MediaCardVariants = RecipeProps<typeof mediaCardVariants>;

export type MediaCardAspect = NonNullable<MediaCardVariants["aspect"]>;

interface MediaCardImage {
  crossOrigin?: "anonymous";
  priority?: boolean;
  sizes?: string;
  src: string | null;
  srcSet?: string;
}

type DataAttributes = { [key: `data-${string}`]: string | undefined };

interface MediaCardProps extends DataAttributes {
  aspect?: MediaCardAspect;
  caption?: ReactNode;
  className?: string;
  fallbackIcon?: string;
  fallbackIconSize?: number;
  frameClassName?: string;
  framed?: boolean;
  hold?: HoldTitle | null;
  href?: string;
  image: MediaCardImage;
  label?: string;
  onNavigated?: () => void;
  onClick?: () => void;
  overlay?: ReactNode;
  radius?: number | string;
  tooltip?: string;
}

function throughProxy({ src, srcSet }: MediaCardImage) {
  return {
    src: src ? readable(src) : src,
    srcSet: srcSet
      ?.split(",")
      .map((entry) => {
        const [url, ...rest] = entry.trim().split(/\s+/);
        return [readable(url!), ...rest].join(" ");
      })
      .join(", "),
  };
}

export function MediaCard({
  aspect = "poster",
  caption,
  className,
  fallbackIcon = "solar:gallery-bold",
  fallbackIconSize = 22,
  frameClassName,
  framed = true,
  hold = null,
  href,
  image,
  label,
  onClick,
  onNavigated,
  overlay,
  radius = RADIUS.md,
  tooltip,
  ...rest
}: MediaCardProps) {
  const style: CSSProperties = { borderRadius: radius };
  const series = useSeriesTag(href);
  const { handleRef, ref } = useDockHoldable(hold && toHoldThing(hold));
  const cursorLabel = series ? (series.tag ?? tooltip ?? "") : tooltip;
  const classes = cn(mediaCardVariants({ aspect }), className);

  const picture = image.crossOrigin ? throughProxy(image) : image;

  const shared = {
    ...rest,
    ...tipProps(series?.tag ?? tooltip, { owned: true }),
    "data-kind": "media",
    ref: handleRef,
    style,
  };

  const body = (
    <>
      <div
        className={cn(
          mediaFrameVariants({ aspect, framed, shaded: Boolean(overlay) }),
          frameClassName,
        )}
        {...cursorProps({ frame: true })}
        data-slot="frame"
        ref={ref}
        style={style}
      >
        <Image
          alt=""
          className="size-full"
          crossOrigin={image.crossOrigin}
          draggable={false}
          fallback={<Icon icon={fallbackIcon} size={fallbackIconSize} />}
          priority={image.priority}
          radius="none"
          sizes={image.sizes}
          src={picture.src}
          srcSet={picture.srcSet}
        />
        <Fragment key="overlay">{overlay}</Fragment>
        {framed ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-ui-border ring-inset in-data-active:ring-ui-border-strong"
          />
        ) : null}
      </div>
      {caption}
    </>
  );

  if (href) {
    return (
      <DockLink
        aria-label={label}
        className={classes}
        {...cursorProps({ mode: "card", label: cursorLabel })}
        {...shared}
        onFocus={series?.load}
        onPointerEnter={series?.load}
        href={href}
        onNavigated={onNavigated}
      >
        {body}
      </DockLink>
    );
  }
  if (onClick) {
    return (
      <button
        aria-label={label}
        className={cn(classes, "cursor-pointer text-left")}
        {...cursorProps({ mode: "card", label: tooltip })}
        {...shared}
        onClick={onClick}
        type="button"
      >
        {body}
      </button>
    );
  }
  return (
    <div className={classes} {...shared}>
      {body}
    </div>
  );
}

interface MoviePosterLinkProps {
  movie: {
    id: number;
    posterPath: string | null;
    title: string;
    year: number | null;
  };
  caption?: ReactNode;
  detail?: string | null;
  hold?: HoldTitle | null;
  href?: string;
  onNavigated?: () => void;
  overlay?: ReactNode;
  radius?: number;
  sizes?: string;
}

const POSTER_LINK_WIDTHS = ["w185", "w342"] as const;

export function MoviePosterPlaceholder() {
  return <MediaCard framed={false} image={{ src: null }} />;
}

export function MoviePosterLink({
  caption,
  detail = null,
  hold,
  href,
  movie,
  onNavigated,
  overlay,
  radius,
  sizes = "110px",
}: MoviePosterLinkProps) {
  const posterPath = movie.posterPath;
  const title = movie.year ? `${movie.title} (${movie.year})` : movie.title;
  const label = detail ? `${title}, ${detail}` : title;

  return (
    <MediaCard
      caption={caption}
      fallbackIcon="solar:clapperboard-play-bold"
      hold={
        hold === undefined
          ? { id: movie.id, kind: "movie", posterPath, title: movie.title }
          : hold
      }
      href={href ?? movieHref(movie.id)}
      image={{
        crossOrigin: "anonymous",
        sizes,
        src: tmdbImageUrl("poster", posterPath, "w342"),
        srcSet:
          tmdbImageSrcSet("poster", posterPath, POSTER_LINK_WIDTHS) ??
          undefined,
      }}
      label={label}
      onNavigated={onNavigated}
      overlay={overlay}
      radius={radius}
      tooltip={label}
    />
  );
}
