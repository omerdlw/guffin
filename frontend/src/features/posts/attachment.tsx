import type { JSX, ReactNode } from "react";
import { Image } from "@omerdlw/ui-sdk";
import type {
  PostAttachment,
  PostTag,
} from "@guffin/shared/features/posts/model";
import { tagHref } from "@guffin/shared/features/posts/model";
import { isRated } from "@guffin/shared/features/reviews/model";
import { listHref, reviewHref } from "@guffin/shared/lib/site";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { cn } from "@/design/tokens";
import { RatingStars } from "@/features/reviews/rating";

const TAG_ICON = {
  movie: "solar:clapperboard-play-bold",
  person: "solar:user-rounded-bold",
  series: "solar:tv-bold",
} as const;

const BOX = "flex w-full min-w-0 gap-3 rounded-ui-md bg-ui-control p-3";

function Poster({ path }: { path: string | null }): JSX.Element {
  const src = tmdbImageUrl("poster", path, "w92");
  return (
    <span className="center h-15 w-10 shrink-0 overflow-hidden rounded-ui-xs bg-ui-control text-ui-foreground-muted">
      {src ? (
        <Image alt="" radius="none" src={src} />
      ) : (
        <Icon icon={TAG_ICON.movie} size={16} />
      )}
    </span>
  );
}

function About({
  children,
  detail,
  title,
}: {
  children?: ReactNode;
  detail: ReactNode;
  title: string;
}): JSX.Element {
  return (
    <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
      <span className="truncate text-ui-md font-semibold text-ui-foreground">
        {title}
      </span>
      <span className="text-ui-sm text-ui-foreground-muted tabular-nums">
        {detail}
      </span>
      {children}
    </span>
  );
}

export function Attachment({
  attachment,
  username,
}: {
  attachment: PostAttachment;
  username?: string;
}): JSX.Element {
  const isList = attachment.kind === "list";
  const body = isList ? (
    <>
      <span className="flex shrink-0 gap-1">
        {(attachment.previews.length ? attachment.previews : [null]).map(
          (path, index) => (
            <Poster key={index} path={path} />
          ),
        )}
      </span>
      <About
        detail={`List · ${attachment.films} ${attachment.films === 1 ? "title" : "titles"}`}
        title={attachment.title}
      />
    </>
  ) : (
    <>
      <Poster path={attachment.posterPath} />
      <About
        detail={
          isRated(attachment.rating) ? (
            <RatingStars rating={attachment.rating} size={14} />
          ) : (
            "Review"
          )
        }
        title={attachment.title}
      >
        <span className="line-clamp-3 text-ui-md whitespace-pre-line text-ui-foreground-muted">
          {attachment.isSpoiler
            ? "This review may contain spoilers"
            : attachment.excerpt}
        </span>
      </About>
    </>
  );
  if (!username) return <div className={BOX}>{body}</div>;
  return (
    <DockLink
      className={cn(BOX, "hover:bg-ui-control-hover")}
      href={
        isList
          ? listHref(username, attachment.slug)
          : reviewHref(attachment.media, attachment.tmdbId, username)
      }
    >
      {body}
    </DockLink>
  );
}

const CHIP =
  "inline-flex h-ui-sm max-w-full min-w-0 items-center gap-2 rounded-ui-sm bg-ui-control pr-3 pl-1.5 text-ui-sm font-medium text-ui-foreground";

export function TagFace({ tag }: { tag: PostTag }): JSX.Element {
  const src =
    tag.kind === "person"
      ? tmdbImageUrl("profile", tag.imagePath, "w45")
      : tmdbImageUrl("poster", tag.imagePath, "w92");
  return (
    <>
      <span className="center h-6 w-4 shrink-0 overflow-hidden rounded-mark text-ui-foreground-muted">
        {src ? (
          <Image alt="" radius="none" src={src} />
        ) : (
          <Icon icon={TAG_ICON[tag.kind]} size={14} />
        )}
      </span>
      <span className="truncate">{tag.name}</span>
    </>
  );
}

export function TagLinks({ tags }: { tags: readonly PostTag[] }): JSX.Element {
  return (
    <div className="flex flex-wrap gap-2">
      {tags.map((tag) => (
        <DockLink
          className={cn(CHIP, "hover:bg-ui-control-hover")}
          href={tagHref(tag)}
          key={`${tag.kind}:${tag.id}`}
        >
          <TagFace tag={tag} />
        </DockLink>
      ))}
    </div>
  );
}

export function TagChips({
  disabled,
  onRemove,
  tags,
}: {
  disabled: boolean;
  onRemove: (tag: PostTag) => void;
  tags: readonly PostTag[];
}): JSX.Element {
  return (
    <div className="flex w-full flex-wrap gap-2">
      {tags.map((tag) => (
        <button
          aria-label={`Remove ${tag.name}`}
          className={cn(CHIP, "cursor-pointer hover:bg-ui-control-hover")}
          disabled={disabled}
          key={`${tag.kind}:${tag.id}`}
          onClick={() => onRemove(tag)}
          type="button"
        >
          <TagFace tag={tag} />
          <Icon
            className="text-ui-foreground-muted"
            icon="solar:close-circle-bold"
            size={14}
          />
        </button>
      ))}
    </div>
  );
}
