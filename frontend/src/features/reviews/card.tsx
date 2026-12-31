import { type JSX, type ReactNode, useEffect, useRef, useState } from "react";
import { cn, RADIUS, REVIEW_POSTER, UNDERLINE_HOVER } from "@/design/tokens";
import { formatShortDate } from "@guffin/shared/lib/format";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";
import { isRated } from "@guffin/shared/features/reviews/model";
import { RatingStars } from "./rating";
import { useSpoiler } from "./spoiler";
import { DockLink } from "@/design/dock/link";

export const REVIEW_ROW =
  "border-t border-ui-border py-5 first:border-t-0 first:pt-0";

const TITLE = `text-ui-lg font-medium text-ui-foreground ${UNDERLINE_HOVER}`;

const FOLDS = {
  brief: "line-clamp-2",
  short: "line-clamp-5",
  tall: "line-clamp-10",
} as const;

const TEXT = "max-w-measure text-ui-lg text-pretty text-ui-foreground-muted";

const TOGGLE =
  "self-start text-ui-sm font-medium text-ui-foreground-muted hover:text-ui-foreground";

function paragraphsOf(content: string): string[] {
  return content
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function ReviewText({
  clamp,
  className,
  content,
  fold,
  id,
  isSpoiler,
  toggleClassName,
}: {
  className?: string;
  toggleClassName?: string;
  clamp: boolean;
  content: string;
  fold: keyof typeof FOLDS;
  id: string;
  isSpoiler: boolean;
}): JSX.Element {
  const { hidden, reveal } = useSpoiler(id, isSpoiler);
  const [open, setOpen] = useState(false);
  const [folds, setFolds] = useState(false);
  const folded = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const text = folded.current;
    if (!text) return;
    const watch = new ResizeObserver(() =>
      setFolds(text.scrollHeight > text.clientHeight + 1),
    );
    watch.observe(text);
    return () => watch.disconnect();
  }, [clamp, content, hidden, open]);

  if (hidden) {
    return (
      <p className="text-ui-md text-ui-foreground-muted italic">
        This review may contain spoilers.{" "}
        <button
          className="font-medium text-ui-foreground-muted not-italic hover:text-ui-foreground"
          onClick={reveal}
          type="button"
        >
          Show it anyway
        </button>
      </p>
    );
  }
  const paragraphs = paragraphsOf(content);
  if (clamp) {
    return (
      <p className={cn("line-clamp-4", TEXT)} ref={folded}>
        {paragraphs.join(" ")}
      </p>
    );
  }
  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <p
          className={cn(FOLDS[fold], TEXT, "whitespace-pre-line", className)}
          data-review-text=""
          ref={folded}
        >
          {paragraphs.join("\n")}
        </p>
        {folds ? (
          <button
            className={cn(TOGGLE, toggleClassName)}
            onClick={() => setOpen(true)}
            type="button"
          >
            More
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex max-w-measure flex-col gap-3">
      {paragraphs.map((line, index) => (
        <p className={cn(TEXT, className)} key={index}>
          {line}
        </p>
      ))}
      <button
        className={cn(TOGGLE, toggleClassName)}
        onClick={() => setOpen(false)}
        type="button"
      >
        Less
      </button>
    </div>
  );
}

export function ReviewCard({
  actions,
  actionsInset = true,
  byline,
  clamp = false,
  content,
  date,
  dateLabel,
  dense = false,
  fold = "short",
  href,
  id,
  isSpoiler = false,
  lead,
  leadShape = "poster",
  marks,
  meta,
  rating,
  stars,
  title,
  titleProps,
}: {
  actions?: ReactNode;
  actionsInset?: boolean;
  byline?: ReactNode;
  clamp?: boolean;
  content: string;
  date: string;
  dateLabel?: string;
  dense?: boolean;
  fold?: keyof typeof FOLDS;
  href: string;
  id: string;
  isSpoiler?: boolean;
  lead: ReactNode;
  leadShape?: "avatar" | "poster";
  marks?: ReactNode;
  meta?: ReactNode;
  rating: number | null;
  stars?: ReactNode;
  title: string;
  titleProps?: Record<string, string | undefined>;
}): JSX.Element {
  const scored =
    stars ??
    (isRated(rating) ? (
      <RatingStars className="shrink-0" rating={rating} size={14} />
    ) : null);
  const avatar = leadShape === "avatar";

  return (
    <article className="flex min-w-0 gap-3 sm:gap-5" data-kind="review">
      {avatar ? null : (
        <div className={cn("flex shrink-0 self-start", REVIEW_POSTER)}>
          {lead}
        </div>
      )}
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          dense ? "gap-2" : "gap-3",
        )}
      >
        <header className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-x-3">
            {avatar ? <span className="flex shrink-0">{lead}</span> : null}
            <h3 className="flex min-w-0 items-baseline gap-x-2">
              <DockLink
                className={cn(TITLE, "min-w-0 truncate", dense && "text-ui-md")}
                href={href}
                {...titleProps}
              >
                {title}
              </DockLink>
              {meta ? (
                <span className="flex shrink-0 items-baseline gap-x-2">
                  {meta}
                </span>
              ) : null}
            </h3>
            {scored || marks ? (
              <span className="ml-auto flex shrink-0 items-center gap-2">
                {scored}
                {marks}
              </span>
            ) : null}
          </div>
          {byline ? (
            <div className="flex min-w-0 items-center">{byline}</div>
          ) : null}
        </header>
        {content ? (
          <ReviewText
            clamp={clamp}
            className={dense ? "text-ui-md" : undefined}
            content={content}
            fold={fold}
            id={id}
            isSpoiler={isSpoiler}
          />
        ) : null}
        <footer className="flex min-w-0 items-center gap-x-2 text-ui-sm text-ui-foreground-muted tabular-nums">
          <time className="shrink-0" dateTime={date}>
            {dateLabel ?? formatShortDate(date)}
          </time>
          {actions ? (
            <>
              <span aria-hidden="true">·</span>
              <div className={cn("flex", actionsInset && "-my-2 -ml-2")}>
                {actions}
              </div>
            </>
          ) : null}
        </footer>
      </div>
    </article>
  );
}

export function ReviewMeta({
  children,
  meta = false,
}: {
  children: ReactNode;
  meta?: boolean;
}): JSX.Element {
  return (
    <span
      className={cn(
        meta
          ? "text-ui-sm text-ui-foreground-muted tabular-nums"
          : "text-ui-md font-medium text-ui-foreground-muted",
      )}
    >
      {children}
    </span>
  );
}

export const FALLBACK_ICON = {
  movie: "solar:clapperboard-play-bold",
  series: "solar:tv-bold",
};

export function ReviewPoster({
  href,
  id,
  kind,
  posterPath,
  title,
  year,
}: {
  href: string;
  id: number;
  kind: keyof typeof FALLBACK_ICON;
  posterPath: string | null;
  title: string;
  year: number | string | null | undefined;
}): JSX.Element {
  return (
    <MediaCard
      fallbackIcon={FALLBACK_ICON[kind]}
      fallbackIconSize={16}
      hold={{ id, kind, posterPath, title }}
      href={href}
      image={{
        sizes: "72px",
        src: tmdbImageUrl("poster", posterPath, "w185"),
        srcSet:
          tmdbImageSrcSet("poster", posterPath, ["w92", "w185"]) ?? undefined,
      }}
      label={year ? `${title} (${year})` : title}
      radius={RADIUS.sm}
    />
  );
}

export function reviewStars(
  rating: number | null,
  liked = false,
): ReactNode | null {
  if (!isRated(rating) && !liked) return null;

  return (
    <span
      className="inline-flex shrink-0 items-center gap-2"
      data-scene-part="star"
    >
      {isRated(rating) ? <RatingStars rating={rating} size={14} /> : null}
      {liked ? (
        <Icon
          aria-label="Liked"
          className="text-liked"
          icon="solar:heart-bold"
          size={14}
        />
      ) : null}
    </span>
  );
}
