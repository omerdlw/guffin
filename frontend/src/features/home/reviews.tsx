import type { JSX } from "react";
import { cn, RADIUS } from "@/design/tokens";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { RatingStars } from "@/features/reviews/rating";
import { formatCompact } from "@guffin/shared/lib/format";
import { reviewHref } from "@guffin/shared/lib/site";
import {
  type HomeReview,
  pickReviews,
} from "@guffin/shared/features/home/model";
import { HOME, TEXT_LINK_CLASS } from "./classes";
import { Chapter, MemberLink, TitleName, TitlePoster } from "./parts";
import { HomePart, HomeSection } from "./theme";

function Review({
  index,
  review,
}: {
  index: number;
  review: HomeReview;
}): JSX.Element {
  const { author, content, likes, rating, subject } = review;
  return (
    <HomePart
      as="li"
      className={cn(
        HOME.review,
        index >= HOME.reviewsOnPhone && "max-sm:hidden",
      )}
      index={index}
      name="review"
    >
      <div className="flex min-w-0 items-center gap-4">
        <div className="w-12 shrink-0">
          <TitlePoster radius={RADIUS.xs} sizes="48px" title={subject} />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <TitleName className="text-ui-lg" title={subject} />
          {rating ? <RatingStars rating={rating} size={14} /> : null}
        </div>
      </div>
      <p className="line-clamp-4 text-reading text-pretty wrap-anywhere text-ui-foreground/85">
        {content}
      </p>
      <div className="flex min-h-11 min-w-0 items-center gap-4 self-end text-ui-md">
        <MemberLink className="min-h-11" member={author} size={24} />
        <span className="ml-auto flex shrink-0 items-center gap-4">
          {likes > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-ui-foreground-muted tabular-nums">
              <Icon className="text-liked" icon="solar:heart-bold" size={14} />
              {formatCompact(likes)}
              <span className="sr-only">likes</span>
            </span>
          ) : null}
          <DockLink
            aria-label={`Read ${author.displayName}’s review of ${subject.title}`}
            className="inline-flex min-h-11 items-center font-semibold text-ui-foreground"
            href={reviewHref(subject.media, subject.id, author.username)}
          >
            <span className={TEXT_LINK_CLASS}>Read</span>
          </DockLink>
        </span>
      </div>
    </HomePart>
  );
}

export function HomeReviews({
  reviews,
}: {
  reviews: HomeReview[];
}): JSX.Element | null {
  const shown = pickReviews(reviews);
  if (shown.length === 0) return null;

  return (
    <HomeSection className="flex w-full flex-col" cue="reviews">
      <Chapter chapter="review" />
      <ul className={HOME.reviews}>
        {shown.map((review, index) => (
          <Review index={index} key={review.id} review={review} />
        ))}
      </ul>
    </HomeSection>
  );
}
