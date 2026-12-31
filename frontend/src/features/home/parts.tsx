import { type JSX, type ReactNode, useState } from "react";
import { Avatar } from "@omerdlw/ui-sdk";
import { CHAPTER_TITLE, cn } from "@/design/tokens";
import { HOME } from "./classes";
import { useAuth } from "@/features/auth/provider";
import { AvatarStack } from "@/features/follows/social-proof";
import { accountHref, titleHref } from "@guffin/shared/lib/site";
import {
  type ChapterKey,
  CHAPTERS,
  type HomeTitle,
  type Member,
} from "@guffin/shared/features/home/model";
import { CAPTION_CLASS, POSTER_SIZES, TEXT_LINK_CLASS } from "./classes";
import { PosterScrim } from "@/design/primitives/poster-scrim";
import { HomePart, HomeText } from "./theme";
import { accountTip } from "@/design/primitives/tip";
import { DockLink } from "@/design/dock/link";
import { MoviePosterLink } from "@/design/primitives/media-card";

export const titleKey = (title: HomeTitle) => `${title.media}:${title.id}`;

export const toAvatarPeople = (members: Member[]) =>
  members.slice(0, 3).map((member) => ({ ...member, id: member.username }));

export function MemberLink({
  className,
  member,
  size = 20,
}: {
  className?: string;
  member: Member;
  size?: number;
}): JSX.Element {
  return (
    <DockLink
      className={cn(
        "flex min-w-0 items-center gap-2 font-semibold text-ui-foreground-muted hover:text-ui-foreground",
        className,
      )}
      href={accountHref(member.username)}
      {...accountTip(member.username)}
    >
      <Avatar
        name={member.displayName}
        size="xs"
        src={member.avatarUrl}
        style={{ height: size, width: size }}
      />
      <span className="truncate">{member.displayName}</span>
    </DockLink>
  );
}

export function TitleName({
  as: Tag = "h3",
  className,
  title,
}: {
  as?: "h3" | "p";
  className?: string;
  title: HomeTitle;
}): JSX.Element {
  return (
    <Tag className={cn("flex min-w-0 items-baseline gap-2", className)}>
      <DockLink
        className={`truncate font-semibold text-ui-foreground ${TEXT_LINK_CLASS}`}
        href={titleHref(title.media, title.id)}
      >
        {title.title}
      </DockLink>
      {title.year ? (
        <span className="shrink-0 font-normal text-ui-foreground-muted tabular-nums">
          {title.year}
        </span>
      ) : null}
    </Tag>
  );
}

function SeriesChip(): JSX.Element {
  return (
    <span className="absolute top-2 left-2 z-10 rounded-ui-xs in-data-[mode=series]:hidden bg-ui-background/70 px-2 py-0.5 text-ui-xs font-semibold tracking-label uppercase text-ui-foreground">
      Series
    </span>
  );
}

export function TitlePoster({
  caption,
  detail,
  overlay,
  radius,
  sizes = POSTER_SIZES,
  title,
}: {
  caption?: ReactNode;
  detail?: string | null;
  overlay?: ReactNode;
  radius?: number;
  sizes?: string;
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
      overlay={
        title.media === "series" || overlay || caption ? (
          <>
            {title.media === "series" ? <SeriesChip /> : null}
            {overlay}
            {caption ? (
              <PosterScrim className="p-2.5 pt-16" tint>
                {caption}
              </PosterScrim>
            ) : null}
          </>
        ) : undefined
      }
      radius={radius}
      sizes={sizes}
    />
  );
}

export function FacesCaption({
  faces,
  label,
}: {
  faces: Member[];
  label: string;
}): JSX.Element {
  return (
    <span className={CAPTION_CLASS}>
      {faces.length > 0 ? (
        <AvatarStack people={toAvatarPeople(faces)} size={16} />
      ) : null}
      <span className="truncate">{label}</span>
    </span>
  );
}

export function useSlideCue(index: number): "slidesBack" | "slidesNext" {
  const [state, setState] = useState<{
    cue: "slidesBack" | "slidesNext";
    index: number;
  }>({ cue: "slidesNext", index });
  if (state.index !== index) {
    setState({
      cue: index > state.index ? "slidesNext" : "slidesBack",
      index,
    });
  }
  return state.cue;
}

function Blurb({ text }: { text?: string }): JSX.Element | null {
  return text ? (
    <GuestOnly>
      <HomeText as="p" className={HOME.chapterBlurb} part="blurb" text={text} />
    </GuestOnly>
  ) : null;
}

export function ChapterHead({
  actions,
  text,
  title,
}: {
  actions?: ReactNode;
  text?: string;
  title: string;
}): JSX.Element {
  return (
    <div className={HOME.chapterHead}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <HomeText as="h2" className={CHAPTER_TITLE} part="title" text={title} />
        {actions ? (
          <HomePart className="max-w-full min-w-0" name="header">
            {actions}
          </HomePart>
        ) : null}
      </div>
      <Blurb text={text} />
    </div>
  );
}

export function Chapter({
  actions,
  chapter,
  title,
}: {
  actions?: ReactNode;
  chapter: ChapterKey;
  title?: string;
}): JSX.Element {
  const entry = CHAPTERS[chapter];
  return (
    <ChapterHead
      actions={actions}
      text={entry.text}
      title={title ?? entry.title}
    />
  );
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const auth = useAuth();
  return auth.isAuthenticated ? null : children;
}
