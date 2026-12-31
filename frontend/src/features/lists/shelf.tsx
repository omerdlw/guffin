import type { JSX } from "react";
import { useDockActions } from "@omerdlw/core/dock";
import { Pager } from "@/design/primitives/pager";
import { PosterStack } from "./popular";
import { listFormSurface } from "@/features/surfaces/handles";
import { formatShortDate } from "@guffin/shared/lib/format";
import { listHref } from "@guffin/shared/lib/site";
import { DockLink } from "@/design/dock/link";
import {
  type AccountList,
  countTitles,
  LIST_KINDS,
  type ListKind,
  LISTS_PAGE_SIZE,
  type ListsPage,
} from "@guffin/shared/features/lists/model";
import { Icon } from "@/design/primitives/icon";
import { useSurfacePreload } from "@omerdlw/core/dock";
import { cn, UNDERLINE_HOVER } from "@/design/tokens";

function NewListCard({
  kind,
  username,
}: {
  kind: ListKind;
  username: string;
}): JSX.Element {
  const { openSurface } = useDockActions();
  useSurfacePreload(listFormSurface);
  return (
    <li className="flex min-w-0 flex-col gap-3" data-scene-part="list">
      <button
        aria-label="New list"
        className="group/new relative block w-full"
        onClick={() =>
          void listFormSurface.open(openSurface, {
            data: { kind, username },
          })
        }
        type="button"
      >
        <PosterStack paths={[]} />
        <span className="absolute inset-0 center text-ui-foreground-muted group-hover/new:text-ui-foreground">
          <Icon icon="solar:add-bold" size={28} />
        </span>
      </button>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-ui-lg font-semibold text-ui-foreground">
          New list
        </span>
        <span className="text-ui-sm text-ui-foreground-muted">
          {LIST_KINDS[kind].tagline}
        </span>
      </div>
    </li>
  );
}

function ListCard({
  list,
  username,
}: {
  list: AccountList;
  username: string;
}): JSX.Element {
  const href = listHref(username, list.slug);
  return (
    <li className="flex min-w-0 flex-col gap-3" data-scene-part="list">
      <DockLink
        aria-label={list.title}
        className="block w-full text-left"
        href={href}
      >
        <PosterStack paths={list.previews} />
      </DockLink>
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="flex min-w-0 items-center gap-2">
          <DockLink
            className={cn(
              UNDERLINE_HOVER,
              "truncate text-left text-ui-lg font-semibold text-ui-foreground",
            )}
            href={href}
          >
            {list.title}
          </DockLink>
          {list.isPrivate ? (
            <Icon
              aria-label="Private"
              className="shrink-0 text-ui-foreground-muted"
              icon="solar:lock-bold"
              size={13}
            />
          ) : null}
        </h3>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ui-sm text-ui-foreground-muted tabular-nums">
          <span>
            {countTitles(list.itemsCount, list.kind)}
            {list.isRanked ? " · Ranked" : ""}
          </span>
          {list.likesCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Icon icon="solar:heart-bold" size={12} />
              {list.likesCount}
            </span>
          ) : null}
          {list.reviewsCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Icon icon="solar:chat-round-bold" size={12} />
              {list.reviewsCount}
            </span>
          ) : null}
          <time dateTime={list.updatedAt}>
            {formatShortDate(list.updatedAt)}
          </time>
        </p>
        {list.description ? (
          <p className="mt-1 line-clamp-2 text-ui-md text-pretty text-ui-foreground-muted">
            {list.description}
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function ListsShelf({
  empty,
  isOwner,
  kind,
  page,
  query,
  username,
}: {
  empty: string | null;
  isOwner: boolean;
  kind: ListKind;
  page: ListsPage;
  query: string;
  username: string;
}): JSX.Element {
  const { items } = page;

  return (
    <div className="flex flex-col gap-8">
      <ul className="grid grid-cols-1 gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
        {isOwner && !query ? (
          <NewListCard kind={kind} username={username} />
        ) : null}
        {items.map((list) => (
          <ListCard key={list.id} list={list} username={username} />
        ))}
      </ul>
      {empty && items.length === 0 ? (
        <p className="py-8 text-center text-ui-md text-ui-foreground-muted">
          {empty}
        </p>
      ) : null}
      <Pager size={LISTS_PAGE_SIZE} total={page.total} />
    </div>
  );
}
