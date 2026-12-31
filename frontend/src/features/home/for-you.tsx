import { type JSX, type ReactNode, useState } from "react";
import { Avatar, Segmented } from "@omerdlw/ui-sdk";
import {
  formatCompact,
  formatRelativeTime,
  formatReleaseDay,
} from "@guffin/shared/lib/format";
import {
  CHAPTERS,
  type ForYouTab,
  forYouTabs,
  type HomeFeed,
  type TvTab,
  tvTabs,
  type SocialTitle,
  type Action,
  type ActivityEntry,
  type FreshEpisode,
  type ReturningShow,
  type HomeTitle,
  type Member,
} from "@guffin/shared/features/home/model";
import { POSTER_SIZES, CAPTION_CLASS } from "./classes";

import {
  ChapterHead,
  FacesCaption,
  TitlePoster,
  titleKey,
  useSlideCue,
} from "./parts";

import { HomeSection, HomeSwap } from "./theme";
import { Icon } from "@/design/primitives/icon";
import { RatingStars } from "@/features/reviews/rating";
import { Rail } from "@/design/primitives/rail";
import { segment } from "@/design/primitives/segment";

const NEW_CHIP =
  "absolute top-2 right-2 z-10 rounded-ui-xs bg-ui-foreground px-2 py-0.5 text-ui-xs font-semibold tracking-label uppercase text-ui-background";

function FreshCaption({ episode }: { episode: FreshEpisode }): JSX.Element {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className={CAPTION_CLASS}>
        <span className="truncate text-ui-foreground">
          S{episode.season} · E{episode.episode} ·{" "}
          <time dateTime={episode.airDate}>
            {formatReleaseDay(episode.airDate)}
          </time>
        </span>
      </span>
      {episode.name ? (
        <span className={CAPTION_CLASS}>
          <span className="truncate">{episode.name}</span>
        </span>
      ) : null}
    </span>
  );
}

const WHAT: Record<ReturningShow["kind"], (show: ReturningShow) => string> = {
  premiere: () => "Series premiere",
  return: (show) => `Returns with E${show.episode}`,
  season: (show) => `Season ${show.season} premiere`,
};

function ReturningCaption({ show }: { show: ReturningShow }): JSX.Element {
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <time
        className="truncate font-zuume text-figure uppercase text-ui-foreground tabular-nums"
        dateTime={show.airDate}
      >
        {formatReleaseDay(show.airDate)}
      </time>
      <span className="truncate text-ui-sm font-medium text-ui-foreground-muted">
        {WHAT[show.kind](show)}
      </span>
    </span>
  );
}

const VERB: Record<Action, string> = {
  finished: "finished",
  liked: "liked",
  rated: "rated",
  reviewed: "reviewed",
  wants: "wants to see",
  watched: "watched",
  watching: "is watching",
};

const firstName = (entry: ActivityEntry) =>
  entry.author.displayName.split(/\s+/)[0] ?? entry.author.username;

function ActivityCaption({ entry }: { entry: ActivityEntry }): JSX.Element {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className={CAPTION_CLASS}>
        <Avatar
          className="size-4.5"
          name={entry.author.displayName}
          src={entry.author.avatarUrl}
        />
        <span className="min-w-0 truncate">
          <span className="text-ui-foreground-muted">{firstName(entry)}</span>{" "}
          {VERB[entry.action]}
        </span>
      </span>
      <span className={CAPTION_CLASS}>
        {entry.rating ? (
          <span className="flex shrink-0">
            <RatingStars rating={entry.rating} size={10} />
          </span>
        ) : null}
        <time className="truncate" dateTime={entry.at}>
          {formatRelativeTime(entry.at)}
        </time>
      </span>
    </span>
  );
}

function WaitingCaption({ title }: { title: SocialTitle }): JSX.Element {
  return (
    <span className={CAPTION_CLASS}>
      <FacesCaption
        faces={title.faces}
        label={`${formatCompact(title.friends)} friend${title.friends === 1 ? "" : "s"} watched`}
      />
      {title.rating ? (
        <span className="ml-auto inline-flex shrink-0 items-center gap-0.5">
          <Icon className="text-ui-rating" icon="solar:star-bold" size={11} />
          {title.rating.toFixed(1)}
        </span>
      ) : null}
    </span>
  );
}

interface Tab<K extends string> {
  key: K;
  label: string;
}

function TabbedRow<K extends string>({
  ariaLabel,
  children,
  tabs,
  text,
  title,
}: {
  ariaLabel: string;
  children: (tab: K) => ReactNode;
  tabs: Tab<K>[];
  text?: string;
  title: string;
}): JSX.Element | null {
  const [chosen, setChosen] = useState<K | null>(null);
  const current = tabs.find((tab) => tab.key === chosen) ?? tabs[0];
  const cue = useSlideCue(current ? tabs.indexOf(current) : 0);
  if (!current) return null;

  return (
    <HomeSection className="flex w-full flex-col" cue="row">
      <ChapterHead
        actions={
          tabs.length > 1 ? (
            <Segmented
              aria-label={ariaLabel}
              items={tabs.map(segment)}
              onChange={setChosen}
              value={current.key}
            />
          ) : null
        }
        text={text}
        title={title}
      />
      <HomeSwap cue={cue} id={current.key}>
        <Rail item="shelf" label={current.label} part="slide">
          {children(current.key)}
        </Rail>
      </HomeSwap>
    </HomeSection>
  );
}

const FOR_YOU_LABEL: Record<Exclude<ForYouTab, "picks">, string> = {
  friends: "Friends",
  matches: "Your taste",
  now: "Happening now",
  shared: "Your circle",
  waiting: "On your watchlist",
};

const facePosters = <T extends HomeTitle & { faces: Member[] }>(
  titles: T[],
  label: (title: T) => string,
) =>
  titles.map((title) => (
    <TitlePoster
      caption={<FacesCaption faces={title.faces} label={label(title)} />}
      key={titleKey(title)}
      title={title}
    />
  ));

export function HomeForYou({ feed }: { feed: HomeFeed }): JSX.Element | null {
  const { circle } = feed;
  const keys = forYouTabs(feed);
  const tabs = keys.map((key) => ({
    key,
    label:
      key === "picks"
        ? `Because you liked ${circle?.picks?.because ?? "it"}`
        : FOR_YOU_LABEL[key],
  }));
  if (tabs.length === 0) return null;

  const live = (entries: HomeFeed["live"]) =>
    entries.map((entry) => (
      <TitlePoster
        caption={<ActivityCaption entry={entry} />}
        detail={`${entry.author.displayName} ${VERB[entry.action]}`}
        key={entry.id}
        title={entry.subject}
      />
    ));

  return (
    <TabbedRow
      ariaLabel="Titles for you"
      tabs={tabs}
      text={circle ? undefined : CHAPTERS.live.text}
      title={circle ? "For you" : CHAPTERS.live.title}
    >
      {(tab) => {
        if (!circle) return live(feed.live);
        switch (tab) {
          case "friends":
            return live(circle.activity);
          case "now":
            return live(feed.live);
          case "waiting":
            return circle.waiting.map((title) => (
              <TitlePoster
                caption={<WaitingCaption title={title} />}
                detail="on your watchlist"
                key={titleKey(title)}
                sizes={POSTER_SIZES}
                title={title}
              />
            ));
          case "shared":
            return facePosters(
              circle.shared,
              (title) => `${formatCompact(title.friends)} friends`,
            );
          case "matches":
            return facePosters(
              circle.matches,
              (title) => `${formatCompact(title.fans)} like-minded`,
            );
          case "picks":
            return (circle.picks?.titles ?? []).map((title) => (
              <TitlePoster key={titleKey(title)} title={title} />
            ));
        }
      }}
    </TabbedRow>
  );
}

const TV_TABS: Record<TvTab, Tab<TvTab>> = {
  fresh: { key: "fresh", label: "New episodes" },
  returning: { key: "returning", label: "Coming back" },
};

export function HomeTv({ feed }: { feed: HomeFeed }): JSX.Element | null {
  const tabs = tvTabs(feed).map((key) => TV_TABS[key]);
  if (tabs.length === 0) return null;

  return (
    <TabbedRow
      ariaLabel="This week on TV"
      tabs={tabs}
      text="Episodes from the last week, and shows with a new season or a premiere on the calendar."
      title="This week on TV"
    >
      {(tab) =>
        tab === "fresh"
          ? feed.fresh.map((episode) => (
              <TitlePoster
                caption={<FreshCaption episode={episode} />}
                detail={`S${episode.season} E${episode.episode}`}
                key={episode.id}
                overlay={
                  episode.following ? (
                    <span className={NEW_CHIP}>New</span>
                  ) : null
                }
                sizes={POSTER_SIZES}
                title={episode}
              />
            ))
          : feed.returning.map((show) => (
              <TitlePoster
                caption={<ReturningCaption show={show} />}
                detail={WHAT[show.kind](show)}
                key={show.id}
                sizes={POSTER_SIZES}
                title={show}
              />
            ))
      }
    </TabbedRow>
  );
}
