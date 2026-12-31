import type { JSX, MouseEvent } from "react";
import { Avatar, Button } from "@omerdlw/ui-sdk";
import { useDockActions, useSurfacePreload } from "@omerdlw/core/dock";
import {
  isGone,
  type Post,
  splitPost,
  type ThreadPost,
} from "@guffin/shared/features/posts/model";
import { formatShortDate, parseDate } from "@guffin/shared/lib/format";
import { accountHref, postHref } from "@guffin/shared/lib/site";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { useConfirmedAction } from "@/design/dock/confirm";
import { DockLink } from "@/design/dock/link";
import { Age, useNow } from "@/design/primitives/age";
import { Icon } from "@/design/primitives/icon";
import { ExternalLink } from "@/design/primitives/link";
import { MediaCard } from "@/design/primitives/media-card";
import { accountTip, tipProps } from "@/design/primitives/tip";
import { cn } from "@/design/tokens";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { LikeCount } from "@/features/reviews/controls";
import { useSpoiler } from "@/features/reviews/spoiler";
import { postSurface, safetySurface } from "@/features/surfaces/handles";
import { deletePostAction } from "./actions";
import { Attachment, TagLinks } from "./attachment";
import { focusReply } from "./composer/inline";
import { tellPosts } from "./events";
import { usePostLike } from "./hooks";
import { Pictures } from "./pictures";

type Standing = "above" | "feed" | "main";

const ADDRESS_SHOWN = 40;

const shorten = (text: string) =>
  text.length > ADDRESS_SHOWN ? `${text.slice(0, ADDRESS_SHOWN - 1)}…` : text;

function PostText({ text }: { text: string }): JSX.Element {
  return (
    <>
      {splitPost(text).map((part, index) => {
        if (typeof part === "string") return part;
        if ("username" in part)
          return (
            <DockLink
              className="font-medium text-ui-foreground"
              href={accountHref(part.username)}
              key={index}
              variant="reveal"
            >
              @{part.username}
            </DockLink>
          );
        return (
          <ExternalLink
            href={part.href}
            key={index}
            rel="noopener noreferrer nofollow ugc"
            title={part.href}
            variant="inline"
          >
            {shorten(part.text)}
          </ExternalLink>
        );
      })}
    </>
  );
}

const EXACT = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
});

function Moment({ value }: { value: string }): string {
  const date = parseDate(value);
  return useNow() !== null && date
    ? EXACT.format(date)
    : formatShortDate(value);
}

export function useWriteReply(): () => void {
  const openSignIn = useOpenSignIn();
  return () => {
    if (!focusReply()) openSignIn();
  };
}

function OwnerActions({ post }: { post: Post }): JSX.Element {
  const { openSurface } = useDockActions();
  useSurfacePreload(postSurface);
  const { busy, confirmThen } = useConfirmedAction({
    fallback: "Couldn't delete this post. Please try again",
    name: "Post delete",
    onSuccess: () => tellPosts({ post, type: "remove" }),
  });
  return (
    <>
      <Button
        {...tipProps("Edit", { kind: "control" })}
        aria-label="Edit this post"
        disabled={busy}
        icon
        intent="ghost"
        onClick={() =>
          void postSurface.open(openSurface, { data: { kind: "edit", post } })
        }
        size="sm"
      >
        <Icon icon="solar:pen-bold" size={14} />
      </Button>
      <Button
        {...tipProps("Delete", { kind: "control" })}
        aria-label="Delete this post"
        icon
        intent="ghost"
        loading={busy}
        onClick={() =>
          void confirmThen(
            {
              description: "It is removed for good",
              title: "Delete this post?",
            },
            () => deletePostAction(post.id),
          )
        }
        size="sm"
      >
        <Icon icon="solar:trash-bin-trash-bold" size={14} />
      </Button>
    </>
  );
}

function PostActions({
  isMain,
  post,
}: {
  isMain: boolean;
  post: Post;
}): JSX.Element {
  const { isAuthenticated, user } = useAuth();
  const { openSurface } = useDockActions();
  const openSignIn = useOpenSignIn();
  const like = usePostLike(post);
  const { navigate } = useDockActions();
  const write = useWriteReply();
  const { author, authorId, id, liked, likes, replies } = post;
  const isOwner = user?.id === authorId;

  return (
    <div className="-ml-2 flex items-center gap-1.5">
      <Button
        {...tipProps(isMain ? "Reply" : "Replies", { kind: "control" })}
        aria-label={
          isMain ? `Reply. ${replies} so far` : `Replies, ${replies} so far`
        }
        icon={replies === 0}
        intent="ghost"
        onClick={isMain ? write : () => void navigate(postHref(post.id))}
        size="sm"
      >
        <Icon icon="solar:chat-round-linear" size={14} />
        {replies || null}
      </Button>
      {isOwner ? (
        <LikeCount count={likes} />
      ) : (
        <Button
          {...tipProps(liked ? "Unlike" : "Like", { kind: "control" })}
          aria-label={`${liked ? "Unlike" : "Like"} this post. ${likes} so far`}
          aria-pressed={liked}
          className={cn(liked && "text-ui-primary")}
          icon={likes === 0}
          intent="ghost"
          onClick={() => void like.toggle()}
          size="sm"
        >
          <Icon
            icon={liked ? "solar:heart-bold" : "solar:heart-linear"}
            size={14}
          />
          {likes || null}
        </Button>
      )}
      {isOwner ? (
        <OwnerActions post={post} />
      ) : (
        <Button
          {...tipProps("Mute, block or report", { kind: "control" })}
          aria-label={`Mute, block or report @${author.username}`}
          icon
          intent="ghost"
          onClick={() => {
            if (!isAuthenticated) return openSignIn();
            void safetySurface.open(openSurface, {
              target: { ...author, id: authorId, postId: id },
            });
          }}
          size="sm"
        >
          <Icon icon="solar:menu-dots-bold" size={14} />
        </Button>
      )}
    </div>
  );
}

function PostBody({
  large,
  post,
}: {
  large: boolean;
  post: Post;
}): JSX.Element {
  const { user } = useAuth();
  const { hidden, reveal } = useSpoiler(
    post.id,
    post.isSpoiler && user?.id !== post.authorId,
  );
  const { attachment, author, content, pictures, still } = post;
  if (hidden)
    return (
      <Button className="w-fit" onClick={reveal} size="sm">
        <Icon icon="solar:eye-closed-bold" size={14} />
        Contains spoilers, show anyway
      </Button>
    );
  return (
    <>
      {content ? (
        <p
          className={cn(
            "font-sans whitespace-pre-line text-pretty wrap-anywhere text-ui-foreground",
            large ? "text-title leading-relaxed font-normal" : "text-ui-lg",
          )}
        >
          <PostText text={content} />
        </p>
      ) : null}
      {pictures.length ? <Pictures pictures={pictures} /> : null}
      {still ? (
        <MediaCard
          aspect="video"
          href={still.href}
          image={{
            sizes: "(min-width: 672px) 580px, 85vw",
            src: tmdbImageUrl("backdrop", still.path, "w780"),
            srcSet:
              tmdbImageSrcSet("backdrop", still.path, ["w780", "w1280"]) ??
              undefined,
          }}
          label={still.title}
          tooltip={still.title}
        />
      ) : null}
      {attachment ? (
        <Attachment attachment={attachment} username={author.username} />
      ) : null}
    </>
  );
}

const CONTROLS = "a, button, input, textarea, video, [role=dialog]";

function useOpenOnPress(id: string, enabled: boolean) {
  const { navigate } = useDockActions();
  if (!enabled) return undefined;
  return (event: MouseEvent<HTMLElement>) => {
    const pressed = event.target as Element;
    if (!event.currentTarget.contains(pressed) || event.defaultPrevented)
      return;
    if (pressed.closest(CONTROLS)) return;
    if (window.getSelection()?.isCollapsed === false) return;
    void navigate(postHref(id));
  };
}

export function PostCard({
  post,
  standing = "feed",
}: {
  post: ThreadPost;
  standing?: Standing;
}): JSX.Element {
  const isMain = standing === "main";
  const open = useOpenOnPress(post.id, !isMain && !isGone(post));
  if (isGone(post))
    return (
      <p className="py-5 text-ui-md text-ui-foreground-muted">
        This post was deleted
      </p>
    );
  const { author, createdAt, editedAt, id, reason, tags } = post;
  const profile = accountHref(author.username);

  return (
    <article
      className={cn("flex min-w-0 gap-3 py-5", open && "cursor-pointer")}
      data-post={id}
      onClick={open}
    >
      <div className="flex shrink-0 flex-col items-center gap-2">
        <DockLink
          aria-hidden="true"
          className="flex"
          href={profile}
          tabIndex={-1}
          {...accountTip(author.username)}
        >
          <Avatar
            className="size-10"
            name={author.displayName}
            src={author.avatarUrl}
          />
        </DockLink>
        {standing === "above" ? (
          <span
            aria-hidden="true"
            className="-mb-5 w-(--hairline) flex-1 bg-ui-border"
          />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        {reason && standing === "feed" ? (
          <p className="-mb-1.5 truncate text-ui-sm text-ui-foreground-muted">
            {reason}
          </p>
        ) : null}
        <header className="flex min-w-0 items-baseline gap-2">
          <DockLink
            className="truncate text-ui-md font-semibold text-ui-foreground"
            href={profile}
            variant="reveal"
          >
            {author.displayName}
          </DockLink>
          <span className="truncate text-ui-sm text-ui-foreground-muted">
            @{author.username}
          </span>
          <DockLink
            className="shrink-0 text-ui-sm tabular-nums"
            href={postHref(id)}
            variant="quiet"
          >
            <time dateTime={createdAt}>
              {isMain ? (
                <Moment value={createdAt} />
              ) : (
                <Age value={createdAt} />
              )}
            </time>
          </DockLink>
          {editedAt ? (
            <span
              className="shrink-0 text-ui-sm text-ui-foreground-muted"
              title={`Edited ${formatShortDate(editedAt)}`}
            >
              edited
            </span>
          ) : null}
        </header>
        <PostBody large={isMain} post={post} />
        {tags.length ? <TagLinks tags={tags} /> : null}
        <PostActions isMain={isMain} post={post} />
      </div>
    </article>
  );
}
