import { type JSX, useState } from "react";
import { useDockActions } from "@omerdlw/core/dock";
import { globalEvents } from "@omerdlw/core/events";
import { useGlobalEvent } from "@omerdlw/core/hooks";
import { cn } from "@/design/tokens";
import { SOCIAL_EVENTS } from "@/features/follows/client.model";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { formatShortDate } from "@guffin/shared/lib/format";
import { useLoad } from "@omerdlw/core/hooks";
import { Avatar, Button } from "@omerdlw/ui-sdk";
import { accountHref, reviewsHref, titleHref } from "@guffin/shared/lib/site";
import { safetySurface } from "@/features/surfaces/handles";
import { getMemberReviewAction } from "./actions";
import { RatingStars } from "./rating";
import { ReviewReplies } from "./replies/replies";
import { ReviewBody, useReviewLike, useReviewRemoval } from "./controls";
import {
  isRated,
  type MovieReview,
  REVIEW_EVENTS,
  REVIEW_ICON,
} from "@guffin/shared/features/reviews/model";
import { defineSurface } from "@/design/dock/define";
import { SideButton } from "@/design/dock/form";
import { DockLink } from "@/design/dock/link";
import {
  SurfaceHeaderActions,
  SurfaceHeaderLink,
  SurfaceHeaderSubject,
} from "@/design/dock/header";
import { Icon } from "@/design/primitives/icon";
import {
  SURFACE_META,
  SURFACE_STACK,
  SURFACE_TITLE,
  SurfaceActions,
  SurfaceLoading,
  SurfacePart,
  SurfaceStage,
  SurfaceSwap,
  SurfaceMessage,
} from "@/design/dock/surface";

export interface ReviewTarget {
  from?: string;
  media: "movie" | "series";
  replyId?: string;
  tmdbId: number;
  username: string;
}

interface Subject {
  posterPath: string | null;
  title: string;
}

const REVIEW_SURFACE_WIDTH = 560;

export const reviewSurface = defineSurface<{ target: ReviewTarget }>({
  component: ReviewSurface,
  description: ({ target }) => `@${target.username}`,
  icon: REVIEW_ICON,
  title: "Review",
  width: REVIEW_SURFACE_WIDTH,
});

function useMemberReview({ media, tmdbId, username }: ReviewTarget) {
  const [version, setVersion] = useState(0);
  useGlobalEvent<{ reason?: string }>(REVIEW_EVENTS.CHANGE, (payload) => {
    if (payload?.reason !== "like" && payload?.reason !== "reply") {
      setVersion((current) => current + 1);
    }
  });
  return useLoad(
    `${media}:${tmdbId}:${username}:${version}`,
    () => getMemberReviewAction(media, tmdbId, username),
    {
      fallback: "Couldn't load this review. Please try again",
      name: "Review surface",
      stale: true,
    },
  );
}

function ReviewSheet({
  review,
  subject,
  target,
  viewerId,
}: {
  review: MovieReview;
  subject: Subject;
  target: ReviewTarget;
  viewerId: string | null;
}): JSX.Element {
  const { openSurface } = useDockActions();
  const { author } = review;
  const profile = accountHref(author.username);
  const isOwner = author.id === viewerId;
  const edited = review.updatedAt !== review.createdAt;
  const removal = useReviewRemoval(review.id);
  const likes = useReviewLike({
    id: review.id,
    liked: review.liked,
    likesCount: review.likesCount,
    signedIn: viewerId !== null,
  });
  const facts = [
    formatShortDate(review.createdAt),
    edited ? `edited ${formatShortDate(review.updatedAt)}` : null,
    likes.count > 0
      ? `${likes.count} ${likes.count === 1 ? "like" : "likes"}`
      : null,
  ].filter(Boolean);

  const edit = () =>
    globalEvents.emit(SOCIAL_EVENTS.OPEN_LOG, {
      id: target.tmdbId,
      media: target.media,
      posterPath: subject.posterPath,
      title: subject.title,
    });

  const flag = () =>
    void safetySurface.open(openSurface, {
      target: {
        avatarUrl: author.avatarUrl,
        displayName: author.displayName,
        id: author.id,
        reviewId: review.id,
        username: author.username,
      },
    });

  return (
    <>
      <SurfacePart name="item">
        <article className="flex flex-col gap-3 px-2 pt-2 pb-1">
          <header className="flex items-center gap-3">
            <DockLink className="flex shrink-0" href={profile}>
              <Avatar name={author.displayName} src={author.avatarUrl} />
            </DockLink>
            <span className="flex min-w-0 flex-1 flex-col">
              <DockLink
                className={SURFACE_TITLE}
                href={profile}
                variant="reveal"
              >
                {author.displayName}
              </DockLink>
              <span className={cn(SURFACE_META, "tabular-nums")}>
                {facts.join(" · ")}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {isRated(review.rating) ? (
                <RatingStars rating={review.rating} size={16} />
              ) : null}
              {review.authorLiked ? (
                <Icon
                  aria-label={`${author.displayName} liked this`}
                  className="text-liked"
                  icon="solar:heart-bold"
                  size={16}
                />
              ) : null}
            </span>
          </header>
          {review.content ? (
            <div className="max-h-scroll-sm overflow-y-auto overscroll-contain text-pretty select-text [overflow-wrap:anywhere] [&_p]:text-ui-lg [&_p]:leading-7 [&_p]:text-ui-foreground">
              <ReviewBody
                content={review.content}
                id={review.id}
                isSpoiler={review.isSpoiler}
              />
            </div>
          ) : null}
        </article>
      </SurfacePart>
      <SurfacePart name="item">
        <ReviewReplies
          end={
            viewerId ? (
              <SideButton
                icon="solar:danger-triangle-linear"
                label="Report review"
                onClick={flag}
              />
            ) : null
          }
          focus={{
            from: target.from ?? null,
            replyId: target.replyId ?? null,
          }}
          key={review.id}
          review={review}
          start={
            <SideButton
              disabled={likes.busy}
              icon="solar:heart-linear"
              iconClassName="text-liked"
              iconOn="solar:heart-bold"
              label={likes.liked ? "Unlike" : "Like"}
              onClick={likes.toggle}
              pressed={likes.liked}
            />
          }
          subject={{ id: target.tmdbId, media: target.media }}
          viewerId={viewerId}
        />
      </SurfacePart>
      {isOwner ? (
        <SurfaceActions>
          <Button
            disabled={removal.busy}
            loading={removal.busy}
            onClick={removal.remove}
          >
            <Icon icon="solar:trash-bin-trash-bold" size={16} />
            Delete
          </Button>
          <Button disabled={removal.busy} intent="primary" onClick={edit}>
            Edit
          </Button>
        </SurfaceActions>
      ) : null}
    </>
  );
}

function ReviewSurface({ target }: { target: ReviewTarget }): JSX.Element {
  const source = useMemberReview(target);
  const status =
    source.status === "ready" && !source.data.review
      ? "missing"
      : source.status;

  return (
    <SurfaceStage>
      <SurfaceHeaderActions>
        {source.status === "ready" ? (
          <SurfaceHeaderSubject
            href={titleHref(target.media, target.tmdbId)}
            icon={REVIEW_ICON}
            posterUrl={tmdbImageUrl(
              "poster",
              source.data.subject.posterPath,
              "w92",
            )}
            title={source.data.subject.title}
          />
        ) : null}
        <SurfaceHeaderLink
          href={reviewsHref(target.media, target.tmdbId)}
          icon="solar:chat-round-line-bold"
          label="All reviews"
          text
        />
      </SurfaceHeaderActions>
      <SurfaceSwap className={SURFACE_STACK} cue="items" id={status}>
        {source.status === "error" ? (
          <SurfaceMessage
            description={source.error}
            icon="solar:danger-bold"
            title="Couldn't load this review"
          />
        ) : source.status === "loading" ? (
          <SurfaceLoading />
        ) : source.data.review ? (
          <ReviewSheet
            review={source.data.review}
            subject={source.data.subject}
            target={target}
            viewerId={source.data.viewerId}
          />
        ) : (
          <SurfaceMessage
            description="Its author may have taken it down"
            icon={REVIEW_ICON}
            title="This review isn't here anymore"
          />
        )}
      </SurfaceSwap>
    </SurfaceStage>
  );
}
