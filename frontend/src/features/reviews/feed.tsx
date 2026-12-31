import { type JSX, useState, useTransition } from "react";
import { Segmented, Select } from "@omerdlw/ui-sdk";
import { useRouter } from "@/lib/router";
import { ACCOUNT_SHELF, ACCOUNT_SHELF_SIZES } from "@/design/tokens";
import { PosterMarks } from "./marks";
import {
  FALLBACK_ICON,
  REVIEW_ROW,
  ReviewCard,
  ReviewMeta,
  ReviewPoster,
  reviewStars,
} from "./card";
import { ReviewActions } from "./controls";
import { tmdbPosterImage } from "@guffin/shared/lib/tmdb";
import { reviewHref } from "@guffin/shared/lib/site";
import { SORT_PARAM } from "@guffin/shared/features/account/model";
import {
  KIND_PARAM,
  type AccountReview,
  REVIEW_KINDS,
  REVIEW_SORTS,
  REVIEWS_PAGE_SIZE,
  type ReviewKind,
  type ReviewSort,
  type ReviewsPage,
} from "@guffin/shared/features/reviews/model";
import { useDockActions } from "@omerdlw/core/dock";
import { postSurface } from "@/features/surfaces/handles";
import { Pager } from "@/design/primitives/pager";
import { MediaCard } from "@/design/primitives/media-card";

const SORT_OPTIONS = (Object.keys(REVIEW_SORTS) as ReviewSort[]).map(
  (value) => ({ label: REVIEW_SORTS[value], value }),
);

export function ReviewsFilters({
  base,
  keep,
  kind,
  sort,
}: {
  base: string;
  keep?: Record<string, string>;
  kind: ReviewKind;
  sort: ReviewSort;
}): JSX.Element {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [chosen, setChosen] = useState({ kind, sort });
  const [served, setServed] = useState({ kind, sort });
  if (served.kind !== kind || served.sort !== sort) {
    setServed({ kind, sort });
    setChosen({ kind, sort });
  }

  const go = (next: { kind: ReviewKind; sort: ReviewSort }) => {
    if (next.kind === chosen.kind && next.sort === chosen.sort) return;
    setChosen(next);
    const query = new URLSearchParams(keep);
    if (next.kind !== "all") query.set(KIND_PARAM, next.kind);
    if (next.sort !== "newest") query.set(SORT_PARAM, next.sort);
    const search = query.toString();
    const href = search ? `${base}?${search}` : base;
    startTransition(() => router.replace(href));
  };

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3"
      data-scene-part="filters"
    >
      <Segmented
        aria-label="Kinds of review"
        items={(Object.keys(REVIEW_KINDS) as ReviewKind[]).map((key) => ({
          label: REVIEW_KINDS[key],
          value: key,
        }))}
        onChange={(key) => go({ ...chosen, kind: key })}
        value={chosen.kind}
      />
      <Select
        aria-label="Order"
        className="w-40"
        onChange={(value) => go({ ...chosen, sort: value as ReviewSort })}
        items={SORT_OPTIONS}
        value={chosen.sort}
      />
    </div>
  );
}

type Media = "movie" | "series";

function RatingTile({
  media,
  review,
  username,
}: {
  media: Media;
  review: AccountReview;
  username: string;
}): JSX.Element {
  const label = review.title;

  return (
    <li data-scene-part="tile">
      <MediaCard
        fallbackIcon={FALLBACK_ICON[media]}
        fallbackIconSize={20}
        hold={{
          id: review.tmdbId,
          kind: media,
          posterPath: review.posterPath,
          title: review.title,
        }}
        href={reviewHref(media, review.tmdbId, username)}
        image={{
          sizes: ACCOUNT_SHELF_SIZES,
          ...tmdbPosterImage(review.posterPath),
        }}
        label={review.year ? `${label} (${review.year})` : label}
        overlay={
          <PosterMarks
            hasReview={review.content !== ""}
            isRewatch={review.isRewatch}
            liked={review.filmLiked}
            rating={review.rating}
            tint={review.tint}
            title={label}
          />
        }
      />
    </li>
  );
}

function Row({
  isOwner,
  media,
  review,
  signedIn,
  username,
}: {
  isOwner: boolean;
  media: Media;
  review: AccountReview;
  signedIn: boolean;
  username: string;
}): JSX.Element {
  const href = reviewHref(media, review.tmdbId, username);
  const { openSurface } = useDockActions();
  const post = () =>
    void postSurface.open(openSurface, {
      data: {
        attachment: {
          excerpt: review.content,
          id: review.id,
          isSpoiler: review.isSpoiler,
          kind: "review",
          media,
          posterPath: review.posterPath,
          rating: review.rating,
          title: review.title,
          tmdbId: review.tmdbId,
        },
        kind: "new",
      },
    });

  return (
    <li className={REVIEW_ROW} data-scene-part="review">
      <ReviewCard
        actions={
          <ReviewActions
            id={review.id}
            isOwner={isOwner}
            liked={review.liked}
            likesCount={review.likesCount}
            onPost={post}
            quietZero
            signedIn={signedIn}
          />
        }
        content={review.content}
        date={review.updatedAt}
        href={href}
        id={review.id}
        isSpoiler={review.isSpoiler}
        lead={
          <ReviewPoster
            href={href}
            id={review.tmdbId}
            kind={media}
            posterPath={review.posterPath}
            title={review.title}
            year={review.year}
          />
        }
        meta={review.year ? <ReviewMeta meta>{review.year}</ReviewMeta> : null}
        rating={review.rating}
        stars={reviewStars(review.rating, review.filmLiked)}
        title={review.title}
      />
    </li>
  );
}

export function ReviewsList({
  isOwner,
  kind,
  media = "movie",
  page,
  signedIn,
  username,
}: {
  isOwner: boolean;
  kind: ReviewKind;
  media?: Media;
  page: ReviewsPage;
  signedIn: boolean;
  username: string;
}): JSX.Element {
  const { items } = page;

  return (
    <div className="flex flex-col gap-8">
      {kind === "ratings" ? (
        <ul className={ACCOUNT_SHELF}>
          {items.map((review) => (
            <RatingTile
              key={review.id}
              media={media}
              review={review}
              username={username}
            />
          ))}
        </ul>
      ) : (
        <ul className="flex flex-col">
          {items.map((review) => (
            <Row
              isOwner={isOwner}
              key={review.id}
              media={media}
              review={review}
              signedIn={signedIn}
              username={username}
            />
          ))}
        </ul>
      )}
      <Pager size={REVIEWS_PAGE_SIZE} total={page.total} />
    </div>
  );
}
