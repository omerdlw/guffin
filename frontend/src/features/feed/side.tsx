import type { JSX, ReactNode } from "react";
import { Avatar } from "@omerdlw/ui-sdk";
import type { HomeMember } from "@guffin/shared/features/home/model";
import type {
  FeedExtras,
  FriendsTitle,
} from "@guffin/shared/features/posts/model";
import { accountHref, titleHref } from "@guffin/shared/lib/site";
import { DockLink } from "@/design/dock/link";
import { accountTip } from "@/design/primitives/tip";
import { SECTION_TITLE } from "@/design/tokens";
import { MemberFollow } from "@/features/follows/member-follow";
import { FeedPoster } from "./extras";
import type { SideSection } from "./weave";

const MEMBERS_MAX = 3;

const TOPICS_TITLE = {
  today: "Talked about today",
  week: "Talked about this week",
} as const;

export interface SideData {
  friends: readonly FriendsTitle[];
  members: readonly HomeMember[];
  onFollow: () => void;
  topics: FeedExtras["topics"];
}

function Section({
  children,
  name,
  title,
}: {
  children: ReactNode;
  name: SideSection;
  title: string;
}): JSX.Element {
  return (
    <section className="flex min-w-0 flex-col gap-4" data-section={name}>
      <h2 className={SECTION_TITLE}>{title}</h2>
      {children}
    </section>
  );
}

function Friends({ friends }: SideData): JSX.Element {
  return (
    <Section name="friends" title="Friends are watching">
      <ul className="grid grid-cols-4 gap-3">
        {friends.map((title) => (
          <li className="min-w-0" key={`${title.media}:${title.id}`}>
            <FeedPoster
              detail={`${title.friends} friends`}
              sizes="80px"
              title={title}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Topics({ topics }: SideData): JSX.Element {
  return (
    <Section name="topics" title={TOPICS_TITLE[topics.period]}>
      <ol className="flex flex-col gap-3">
        {topics.titles.map((title, index) => (
          <li
            className="flex min-w-0 items-baseline gap-3 text-ui-md"
            key={`${title.media}:${title.id}`}
          >
            <span
              aria-hidden="true"
              className="w-4 shrink-0 text-ui-foreground-muted tabular-nums"
            >
              {index + 1}
            </span>
            <DockLink
              className="min-w-0 truncate font-semibold text-ui-foreground"
              href={titleHref(title.media, title.id)}
              variant="reveal"
            >
              {title.title}
            </DockLink>
            <span className="ms-auto shrink-0 text-ui-sm text-ui-foreground-muted tabular-nums">
              {title.people} people
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Members({ members, onFollow }: SideData): JSX.Element {
  return (
    <Section name="members" title="Members to follow">
      <ul className="flex flex-col gap-4">
        {members.slice(0, MEMBERS_MAX).map((member) => (
          <li className="flex min-w-0 items-center gap-3" key={member.id}>
            <Avatar
              className="size-10 shrink-0"
              name={member.displayName}
              src={member.avatarUrl}
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <DockLink
                className="truncate text-ui-md font-semibold text-ui-foreground"
                href={accountHref(member.username)}
                variant="reveal"
                {...accountTip(member.username)}
              >
                {member.displayName}
              </DockLink>
              <span className="truncate text-ui-sm text-ui-foreground-muted">
                {member.reason}
              </span>
            </span>
            <MemberFollow member={member} onFollow={onFollow} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

const SECTIONS = { friends: Friends, members: Members, topics: Topics };

export function SidePart({
  data,
  section,
}: {
  data: SideData;
  section: SideSection;
}): JSX.Element {
  const Part = SECTIONS[section];
  return <Part {...data} />;
}

export function FeedSide({ data }: { data: SideData }): JSX.Element {
  const shown = (["friends", "topics", "members"] as const).filter(
    (section) =>
      (section === "topics" ? data.topics.titles : data[section]).length > 0,
  );
  return (
    <aside aria-label="Beside the feed" className={FEED_SIDE}>
      {shown.map((section) => (
        <SidePart data={data} key={section} section={section} />
      ))}
    </aside>
  );
}

export const FEED_SIDE =
  "sticky top-0 hidden col-start-3 max-h-screen w-full max-w-85 shrink-0 flex-col gap-10 self-start overflow-y-auto pt-5 pr-5 pb-24 xl:flex";
