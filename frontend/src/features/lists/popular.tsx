import { type CSSProperties, type JSX, use } from "react";
import { Avatar, Image } from "@omerdlw/ui-sdk";
import { cn, UNDERLINE_HOVER } from "@/design/tokens";
import { Part, Section } from "@/motion/choreography/stage";
import { formatCompact } from "@guffin/shared/lib/format";
import { accountHref, listHref } from "@guffin/shared/lib/site";
import {
  countTitles,
  type PopularList,
} from "@guffin/shared/features/lists/model";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { Chapter } from "@/design/primitives/chapter";
import { accountTip } from "@/design/primitives/tip";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { POSTER_STACK_SLOTS } from "./classes";

function PopularListItem({
  index,
  list,
}: {
  index: number;
  list: PopularList;
}): JSX.Element {
  const href = listHref(list.owner.username, list.slug);
  return (
    <Part
      as="li"
      className="flex min-w-0 flex-col gap-3"
      index={index}
      name="list"
    >
      <DockLink
        aria-label={list.title}
        className="block w-full text-left"
        href={href}
      >
        <PosterStack paths={list.previews} />
      </DockLink>
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="min-w-0 truncate text-title text-ui-foreground">
          <DockLink
            className={`max-w-full truncate text-left ${UNDERLINE_HOVER}`}
            href={href}
          >
            {list.title}
          </DockLink>
        </h3>
        <div className="flex min-w-0 items-center gap-x-2 text-ui-md text-ui-foreground-muted tabular-nums">
          <DockLink
            className="flex min-w-0 items-center gap-2 font-medium text-ui-foreground-muted hover:text-ui-foreground"
            href={accountHref(list.owner.username)}
            {...accountTip(list.owner.username)}
          >
            <Avatar
              className="size-4"
              name={list.owner.displayName}
              src={list.owner.avatarUrl}
            />
            <span className="truncate">{list.owner.displayName}</span>
          </DockLink>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">
            {countTitles(list.itemsCount, list.kind)}
          </span>
        </div>
      </div>
      {list.description ? (
        <p className="line-clamp-2 text-ui-md text-pretty text-ui-foreground-muted">
          {list.description}
        </p>
      ) : null}
      <div className="flex items-center gap-x-4 text-ui-sm text-ui-foreground-muted tabular-nums">
        <span className="inline-flex items-center gap-1">
          <Icon aria-label="Likes" icon="solar:heart-bold" size={12} />
          {formatCompact(list.likesCount)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Icon aria-label="Reviews" icon="solar:chat-round-bold" size={12} />
          {formatCompact(list.reviewsCount)}
        </span>
      </div>
    </Part>
  );
}

export function PopularLists({
  lists,
}: {
  lists: Promise<PopularList[]>;
}): JSX.Element | null {
  const resolved = use(lists);
  if (resolved.length === 0) return null;

  return (
    <Section className="flex w-full flex-col" cue="lists">
      <Chapter title="Popular lists" />
      <ul className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
        {resolved.map((list, index) => (
          <PopularListItem index={index} key={list.id} list={list} />
        ))}
      </ul>
    </Section>
  );
}

export function PosterStack({
  className,
  paths,
}: {
  className?: string;
  paths: readonly (string | null)[];
}): JSX.Element {
  return (
    <div
      aria-hidden="true"
      className={cn("flex w-full rounded-ui-md", className)}
    >
      {Array.from({ length: POSTER_STACK_SLOTS }, (_, index) => {
        const path = paths[index] ?? null;
        return (
          <div
            className="relative aspect-2/3 w-[28%] shrink-0 overflow-hidden rounded-ui-md bg-ui-overlay not-first:ml-[-10%]"
            data-slot="poster"
            key={index}
            style={
              {
                "--i": index,
                zIndex: POSTER_STACK_SLOTS - index,
              } as CSSProperties
            }
          >
            {path ? (
              <Image
                alt=""
                sizes="96px"
                src={tmdbImageUrl("poster", path, "w185")}
                radius="none"
              />
            ) : null}
            <span className="absolute inset-0 rounded-[inherit] ring-1 ring-ui-border soft-ring ring-inset in-[a:hover,button:hover]:ring-ui-border-strong" />
          </div>
        );
      })}
    </div>
  );
}
