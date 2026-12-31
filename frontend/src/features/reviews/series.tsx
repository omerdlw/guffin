import type { JSX } from "react";
import { reviewHref } from "@guffin/shared/lib/site";
import {
  REVIEW_ROW,
  ReviewCard,
  ReviewMeta,
  ReviewPoster,
  reviewStars,
} from "./card";
import { ReviewActions } from "./controls";

export function SeriesReviewItems({
  rows,
  signedIn,
  username,
  viewerId,
}: {
  rows: {
    authorId: string;
    content: string;
    firstAirDate: string | null;
    id: string;
    isSpoiler: boolean;
    liked: boolean;
    likes: number;
    posterPath: string | null;
    rating: number | string | null;
    title: string;
    tmdbId: number;
    updatedAt: string;
  }[];
  signedIn: boolean;
  username: string;
  viewerId: string | null;
}): JSX.Element {
  return (
    <ul className="flex flex-col">
      {rows.map((row) => {
        const rating = row.rating === null ? null : Number(row.rating);
        const year = row.firstAirDate?.slice(0, 4);
        const href = reviewHref("series", row.tmdbId, username);
        return (
          <li className={REVIEW_ROW} data-scene-part="review" key={row.tmdbId}>
            <ReviewCard
              actions={
                <ReviewActions
                  id={row.id}
                  isOwner={row.authorId === viewerId}
                  liked={row.liked}
                  likesCount={row.likes}
                  quietZero
                  signedIn={signedIn}
                />
              }
              content={row.content}
              date={row.updatedAt}
              href={href}
              id={row.id}
              isSpoiler={row.isSpoiler}
              lead={
                <ReviewPoster
                  href={href}
                  id={row.tmdbId}
                  kind="series"
                  posterPath={row.posterPath}
                  title={row.title}
                  year={year}
                />
              }
              meta={year ? <ReviewMeta meta>{year}</ReviewMeta> : null}
              rating={rating}
              stars={reviewStars(rating)}
              title={row.title}
            />
          </li>
        );
      })}
    </ul>
  );
}
