import { type JSX } from "react";
import {
  useDockActionClass,
  useDockActions,
  useDockRegistration,
} from "@omerdlw/core/dock";
import { REGISTRY_SOURCES } from "@omerdlw/core/kernel";
import { Pager } from "@/design/primitives/pager";
import {
  ACCOUNT_SHELF,
  ACCOUNT_SHELF_SIZES,
  cn,
  UNDERLINE_HOVER,
} from "@/design/tokens";
import { ListCommentAction, ListLikeButton, ListReportButton } from "./buttons";
import {
  listFormSurface,
  postSurface,
  reviewEditorSurface,
} from "@/features/surfaces/handles";
import { ReviewActions, ReviewBody } from "@/features/reviews/controls";
import { tmdbImageUrl, tmdbPosterImage } from "@guffin/shared/lib/tmdb";
import { formatShortDate } from "@guffin/shared/lib/format";
import { accountHref, listHref } from "@guffin/shared/lib/site";
import {
  countTitles,
  LIST_KINDS,
  LIST_ITEMS_PAGE_SIZE,
  type ListComment,
  type ListDetail,
  type ListEntriesPage,
  type ListEntry,
} from "@guffin/shared/features/lists/model";
import { accountTip } from "@/design/primitives/tip";
import { ActionIcon, ActionLabel } from "@/design/dock/action";
import { DockAction } from "@/design/dock/surface";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";
import { useSurfacePreload } from "@omerdlw/core/dock";
import { Avatar } from "@omerdlw/ui-sdk";
import { EmptyLine } from "@/design/primitives/empty-line";
const STRONG = `font-medium text-ui-foreground ${UNDERLINE_HOVER}`;

interface ListOwner {
  displayName: string;
  id: string;
}

function ListAction({
  comment,
  isOwner,
  list,
  owner,
  signedIn,
  username,
}: {
  comment: string | null;
  isOwner: boolean;
  list: ListDetail;
  owner: ListOwner;
  signedIn: boolean;
  username: string;
}): JSX.Element {
  const actionClass = useDockActionClass();
  const { openSurface } = useDockActions();
  useSurfacePreload(listFormSurface);

  if (isOwner) {
    return (
      <DockAction>
        <div className="flex w-full items-center gap-2">
          <button
            className={actionClass({ className: "min-w-0 flex-1" })}
            onClick={() =>
              void listFormSurface.open(openSurface, {
                data: {
                  list: {
                    description: list.description,
                    id: list.id,
                    isPrivate: list.isPrivate,
                    isRanked: list.isRanked,
                    itemsCount: list.itemsCount,
                    kind: list.kind,
                    slug: list.slug,
                    title: list.title,
                  },
                  posters: list.previews,
                  username,
                },
              })
            }
            type="button"
          >
            <ActionIcon icon="solar:pen-bold" />
            <ActionLabel>Edit list</ActionLabel>
          </button>
          {list.isPrivate ? null : (
            <button
              aria-label="Post this list"
              className={actionClass({ className: "w-auto shrink-0 px-3.5" })}
              onClick={() =>
                void postSurface.open(openSurface, {
                  data: {
                    attachment: {
                      films: list.itemsCount,
                      id: list.id,
                      kind: "list",
                      previews: list.previews,
                      slug: list.slug,
                      title: list.title,
                    },
                    kind: "new",
                  },
                })
              }
              type="button"
            >
              <ActionIcon
                className="center"
                icon="solar:pen-new-square-linear"
              />
            </button>
          )}
        </div>
      </DockAction>
    );
  }

  return (
    <DockAction>
      <div className="flex w-full items-center gap-2">
        <ListLikeButton
          liked={list.liked}
          likesCount={list.likesCount}
          listId={list.id}
          signedIn={signedIn}
        />
        <div className="min-w-0 flex-1">
          <ListCommentAction
            target={{
              content: comment,
              href: listHref(username, list.slug),
              listId: list.id,
              title: list.title,
            }}
          />
        </div>
        {signedIn ? (
          <ListReportButton target={{ ...owner, listId: list.id, username }} />
        ) : null}
      </div>
    </DockAction>
  );
}

export function ListDock({
  comment,
  isOwner,
  list,
  owner,
  signedIn,
  username,
}: {
  comment: string | null;
  isOwner: boolean;
  list: ListDetail;
  owner: ListOwner;
  signedIn: boolean;
  username: string;
}): null {
  const config = {
    action: (
      <ListAction
        comment={comment}
        isOwner={isOwner}
        list={list}
        owner={owner}
        signedIn={signedIn}
        username={username}
      />
    ),
    description: [
      countTitles(list.itemsCount, list.kind),
      list.isRanked ? "Ranked" : null,
      `Updated ${formatShortDate(list.updatedAt)}`,
    ]
      .filter(Boolean)
      .join(" · "),
    icon:
      tmdbImageUrl("poster", list.previews[0] ?? null, "w185") ??
      "solar:list-bold",
    path: listHref(username, list.slug),
    title: list.title,
  };
  useDockRegistration(config, {
    priority: 270,
    source: REGISTRY_SOURCES.DYNAMIC,
  });
  return null;
}

export function ListHeader({
  list,
  username,
}: {
  list: ListDetail;
  username: string;
}): JSX.Element {
  return (
    <header className="flex flex-col gap-5" data-scene-part="header">
      <DockLink
        className="inline-flex w-fit items-center gap-1 text-ui-sm font-medium text-ui-foreground-muted hover:text-ui-foreground"
        href={`${accountHref(username)}/lists${list.kind === "series" ? "?media=series" : ""}`}
      >
        <Icon icon="solar:alt-arrow-left-linear" size={13} />
        All lists
      </DockLink>
      <div className="flex min-w-0 flex-col gap-3">
        <h2 className="flex min-w-0 items-center gap-2 text-heading break-words text-ui-foreground">
          {list.title}
          {list.isPrivate ? (
            <Icon
              aria-label="Private list"
              className="shrink-0 text-ui-foreground-muted"
              icon="solar:lock-bold"
              size={16}
            />
          ) : null}
        </h2>
        {list.description ? (
          <p className="max-w-measure text-ui-md leading-6 whitespace-pre-line text-pretty text-ui-foreground-muted">
            {list.description}
          </p>
        ) : null}
      </div>
    </header>
  );
}

function EntryTile({
  entry,
  list,
}: {
  entry: ListEntry;
  list: ListDetail;
}): JSX.Element {
  const label = entry.year ? `${entry.title} (${entry.year})` : entry.title;
  return (
    <li className="flex min-w-0 flex-col gap-2" data-scene-part="tile">
      <MediaCard
        fallbackIcon={LIST_KINDS[list.kind].fallbackIcon}
        fallbackIconSize={20}
        hold={{
          id: entry.tmdbId,
          kind: list.kind,
          posterPath: entry.posterPath,
          title: entry.title,
        }}
        href={LIST_KINDS[list.kind].href(entry.tmdbId)}
        image={{
          sizes: ACCOUNT_SHELF_SIZES,
          ...tmdbPosterImage(entry.posterPath),
        }}
        label={label}
        tooltip={label}
      />
      {list.isRanked ? (
        <span className="text-center text-ui-sm font-semibold text-ui-foreground-muted tabular-nums">
          {entry.place}
        </span>
      ) : null}
    </li>
  );
}

export function ListEntries({
  empty,
  list,
  page,
}: {
  empty: string;
  list: ListDetail;
  page: ListEntriesPage;
}): JSX.Element {
  const { items, total } = page;

  if (items.length === 0) {
    return (
      <div>
        <EmptyLine>{empty}</EmptyLine>
        <Pager size={LIST_ITEMS_PAGE_SIZE} total={total} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <ol className={ACCOUNT_SHELF}>
        {items.map((entry) => (
          <EntryTile entry={entry} key={entry.tmdbId} list={list} />
        ))}
      </ol>
      <Pager size={LIST_ITEMS_PAGE_SIZE} total={page.total} />
    </div>
  );
}

function CommentRow({
  comment,
  list,
  username,
  viewerId,
}: {
  comment: ListComment;
  list: ListDetail;
  username: string;
  viewerId: string | null;
}): JSX.Element {
  const { openSurface } = useDockActions();
  const profile = accountHref(comment.author.username);
  return (
    <li
      className="flex gap-3 border-t border-ui-border py-5 first:border-t-0 first:pt-0"
      data-scene-part="row"
    >
      <DockLink
        className="flex shrink-0 self-start"
        href={profile}
        {...accountTip(comment.author.username)}
      >
        <Avatar
          className="size-9"
          name={comment.author.displayName}
          src={comment.author.avatarUrl}
        />
      </DockLink>
      <article className="flex min-w-0 flex-1 flex-col gap-2">
        <header className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <DockLink
            className={cn(STRONG, "text-ui-md")}
            href={profile}
            {...accountTip(comment.author.username)}
          >
            {comment.author.displayName}
          </DockLink>
          <time
            className="text-ui-sm text-ui-foreground-muted tabular-nums"
            dateTime={comment.createdAt}
          >
            {formatShortDate(comment.createdAt)}
          </time>
        </header>
        <div className="max-w-measure [&_p]:text-ui-md [&_p]:leading-6 [&_p]:text-ui-foreground-muted">
          <ReviewBody
            content={comment.content}
            id={comment.id}
            isSpoiler={false}
          />
        </div>
        <footer className="-mb-2 -ml-2">
          <ReviewActions
            id={comment.id}
            isOwner={comment.author.id === viewerId}
            liked={comment.liked}
            likesCount={comment.likesCount}
            onEdit={() =>
              void reviewEditorSurface.open(openSurface, {
                data: {
                  href: listHref(username, list.slug),
                  kind: "list",
                  listId: list.id,
                  review: { content: comment.content },
                  title: list.title,
                },
              })
            }
            quietZero
            signedIn={viewerId !== null}
          />
        </footer>
      </article>
    </li>
  );
}

export function ListComments({
  comments,
  list,
  total,
  username,
  viewerId,
}: {
  comments: readonly ListComment[];
  list: ListDetail;
  total: number;
  username: string;
  viewerId: string | null;
}): JSX.Element {
  useSurfacePreload(reviewEditorSurface);

  return (
    <section className="flex flex-col gap-5" data-section="comments">
      <h3
        className="flex items-baseline gap-2 text-ui-lg font-semibold text-ui-foreground"
        data-scene-part="heading"
      >
        Comments
        <span className="text-ui-sm text-ui-foreground-muted tabular-nums">
          {total}
        </span>
      </h3>
      {comments.length === 0 ? (
        <p className="py-8 text-center text-ui-md text-ui-foreground-muted">
          No comments yet
        </p>
      ) : (
        <ul className="flex flex-col">
          {comments.map((comment) => (
            <CommentRow
              comment={comment}
              key={comment.id}
              list={list}
              username={username}
              viewerId={viewerId}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
