import type { CSSProperties, JSX } from "react";
import { cn } from "@/design/tokens";
import { Icon } from "@/design/primitives/icon";
import { isRated, REVIEW_ICON } from "@guffin/shared/features/reviews/model";
import { RatingStars } from "./rating";

interface PosterMarksProps {
  hasReview?: boolean;
  isRewatch?: boolean;
  liked?: boolean;
  rating: number | null;
  tint?: string | null;
  title?: string;
}

export function LogMarks({
  hasReview,
  isRewatch,
  liked,
  likedClassName,
}: Pick<PosterMarksProps, "hasReview" | "isRewatch" | "liked"> & {
  likedClassName?: string;
}): JSX.Element {
  return (
    <>
      {liked ? (
        <Icon
          aria-label="Liked"
          className={likedClassName}
          icon="solar:heart-bold"
          size={14}
        />
      ) : null}
      {hasReview ? (
        <Icon aria-label="Reviewed" icon={REVIEW_ICON} size={14} />
      ) : null}
      {isRewatch ? (
        <Icon aria-label="Rewatch" icon="solar:restart-bold" size={14} />
      ) : null}
    </>
  );
}

export function PosterMarks({
  hasReview,
  isRewatch,
  liked,
  rating,
  tint,
  title,
}: PosterMarksProps): JSX.Element | null {
  const marked = isRated(rating) || liked || hasReview || isRewatch;
  if (!marked && !title) return null;

  return (
    <span
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center justify-center gap-1.5 rounded-[inherit] bg-linear-to-t from-(--poster) to-transparent px-2 pt-10 pb-3",
      )}
      style={
        {
          "--poster": tint
            ? `oklch(from ${tint} 0.2 min(c, 0.06) h / 0.95)`
            : "color-mix(in oklab, var(--color-ui-background) 90%, transparent)",
        } as CSSProperties
      }
    >
      {title ? (
        <span className="w-full truncate px-1 text-center text-ui-md font-semibold text-ui-foreground">
          {title}
        </span>
      ) : null}
      <span className="flex flex-wrap items-center justify-center gap-1.5 text-ui-foreground-muted">
        {isRated(rating) ? (
          <RatingStars
            offClassName="bg-ui-foreground/30"
            rating={rating}
            size={title ? 14 : 12}
          />
        ) : null}
        <LogMarks
          hasReview={hasReview}
          isRewatch={isRewatch}
          liked={liked}
          likedClassName="text-liked"
        />
      </span>
    </span>
  );
}
