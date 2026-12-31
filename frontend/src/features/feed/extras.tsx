import type { JSX } from "react";
import type { HomeReview, HomeTitle } from "@guffin/shared/features/home/model";
import type { FriendsTitle } from "@guffin/shared/features/posts/model";
import { reviewHref, titleHref } from "@guffin/shared/lib/site";
import { DockLink } from "@/design/dock/link";
import { MoviePosterLink } from "@/design/primitives/media-card";
import { RADIUS } from "@/design/tokens";
import { AvatarStack } from "@/features/follows/social-proof";
import { MemberLink, TitleName, toAvatarPeople } from "@/features/home/parts";
import { RatingStars } from "@/features/reviews/rating";
import { friendsLine } from "./weave";

export function FeedPoster({
  detail,
  radius = RADIUS.sm,
  sizes,
  title,
}: {
  detail?: string;
  radius?: number;
  sizes: string;
  title: HomeTitle;
}): JSX.Element {
  return (
    <MoviePosterLink
      detail={detail}
      hold={{
        id: title.id,
        kind: title.media,
        posterPath: title.posterPath,
        title: title.title,
      }}
      href={titleHref(title.media, title.id)}
      movie={title}
      radius={radius}
      sizes={sizes}
    />
  );
}

export function FriendsRow({ title }: { title: FriendsTitle }): JSX.Element {
  return (
    <div className="flex min-w-0 items-center gap-3 py-5" data-row="friends">
      <div className="w-10 shrink-0">
        <FeedPoster radius={RADIUS.xs} sizes="40px" title={title} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <DockLink
          className="text-ui-md text-pretty text-ui-foreground"
          href={titleHref(title.media, title.id)}
        >
          {friendsLine(title)}
        </DockLink>
        <AvatarStack people={toAvatarPeople(title.faces)} size={20} />
      </div>
    </div>
  );
}

export function ReviewRow({ review }: { review: HomeReview }): JSX.Element {
  const { author, content, rating, subject } = review;
  return (
    <article className="flex min-w-0 gap-3 py-5" data-row="review">
      <div className="w-20 shrink-0">
        <FeedPoster sizes="80px" title={subject} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <TitleName as="p" className="text-ui-lg" title={subject} />
        {rating ? <RatingStars rating={rating} size={14} /> : null}
        <p className="line-clamp-4 font-sans text-ui-md text-pretty wrap-anywhere text-ui-foreground">
          {content}
        </p>
        <div className="flex min-w-0 items-center justify-between gap-4 text-ui-md">
          <MemberLink member={author} size={20} />
          <DockLink
            aria-label={`Read ${author.displayName}’s review of ${subject.title}`}
            className="shrink-0 font-semibold text-ui-foreground"
            href={reviewHref(subject.media, subject.id, author.username)}
            variant="reveal"
          >
            Read review
          </DockLink>
        </div>
      </div>
    </article>
  );
}
