import type { JSX } from "react";
import { Avatar } from "@omerdlw/ui-sdk";
import { PosterStack } from "@/features/lists/popular";
import { countTitles } from "@guffin/shared/features/lists/model";
import { MemberFollow } from "@/features/follows/member-follow";
import { formatCompact } from "@guffin/shared/lib/format";
import { accountHref, listHref } from "@guffin/shared/lib/site";
import {
  type HomeList,
  type HomeMember,
  LIST_LIMIT,
} from "@guffin/shared/features/home/model";
import { TEXT_LINK_CLASS } from "./classes";
import { HomePart, HomeSection } from "./theme";
import { Chapter, MemberLink } from "./parts";
import { accountTip } from "@/design/primitives/tip";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";

function ListCard({
  index,
  list,
}: {
  index: number;
  list: HomeList;
}): JSX.Element {
  const href = listHref(list.owner.username, list.slug);
  return (
    <HomePart
      as="li"
      className="flex min-w-0 flex-col gap-4"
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
            className={`${TEXT_LINK_CLASS} truncate text-left`}
            href={href}
          >
            {list.title}
          </DockLink>
        </h3>
        {list.description ? (
          <p className="line-clamp-2 text-ui-md text-pretty text-ui-foreground-muted">
            {list.description}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 items-center gap-x-4 text-ui-md text-ui-foreground-muted tabular-nums">
        <MemberLink member={list.owner} />
        <span className="shrink-0">{countTitles(list.films, list.kind)}</span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <Icon icon="solar:heart-bold" size={13} />
          {formatCompact(list.likes)}
        </span>
      </div>
    </HomePart>
  );
}

function MemberCard({
  index,
  member,
}: {
  index: number;
  member: HomeMember;
}): JSX.Element {
  const href = accountHref(member.username);
  return (
    <HomePart
      as="li"
      className="flex min-w-0 flex-col items-center gap-3 text-center"
      index={index}
      name="member"
    >
      <DockLink
        className="flex hover:opacity-80"
        href={href}
        {...accountTip(member.username)}
      >
        <span className="flex" data-slot="avatar">
          <Avatar
            className="size-18"
            name={member.displayName}
            src={member.avatarUrl}
          />
        </span>
      </DockLink>
      <div className="flex w-full min-w-0 flex-col gap-0.5">
        <DockLink
          className={`truncate text-ui-lg font-semibold text-ui-foreground ${TEXT_LINK_CLASS}`}
          href={href}
          {...accountTip(member.username)}
        >
          {member.displayName}
        </DockLink>
        <p className="truncate text-ui-sm text-ui-foreground-muted tabular-nums">
          {member.reason}
        </p>
      </div>
      <div className="mt-auto">
        <MemberFollow member={member} />
      </div>
    </HomePart>
  );
}

export function HomeCommunity({
  lists,
  members,
  membersTitle,
}: {
  lists: HomeList[];
  members: HomeMember[];
  membersTitle: string;
}): JSX.Element | null {
  const shown = lists.slice(0, LIST_LIMIT);
  if (shown.length === 0 && members.length === 0) return null;
  return (
    <HomeSection className="flex w-full flex-col gap-14" cue="community">
      <div className="flex flex-col">
        <Chapter
          chapter={shown.length > 0 ? "lists" : "follow"}
          title={shown.length > 0 ? undefined : membersTitle}
        />
        {shown.length > 0 ? (
          <ul className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((list, index) => (
              <ListCard index={index} key={list.id} list={list} />
            ))}
          </ul>
        ) : null}
      </div>
      {members.length > 0 ? (
        <div className="flex flex-col gap-8">
          {shown.length > 0 ? (
            <h3 className="text-heading text-ui-foreground">{membersTitle}</h3>
          ) : null}
          <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-6">
            {members.map((member, index) => (
              <MemberCard index={index} key={member.id} member={member} />
            ))}
          </ul>
        </div>
      ) : null}
    </HomeSection>
  );
}
