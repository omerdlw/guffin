import { type JSX, type ReactNode, useState, useTransition } from "react";
import { Segmented } from "@omerdlw/ui-sdk";
import { useRouter } from "@/lib/router";
import { cn, RADIUS, UNDERLINE_HOVER } from "@/design/tokens";
import {
  ACTIVITY_GROUPS,
  ACTIVITY_PAGE_SIZE,
  ACTIVITY_PARAM,
  type ActivityDays,
  type ActivityGroup,
  type ActivityItem,
  type ActivityMedia,
  type ActivityPage,
} from "@guffin/shared/features/account/model";
import { DAY_MS, pluralize } from "@guffin/shared/lib/format";
import { RatingStars } from "@/features/reviews/rating";
import { REVIEW_ICON } from "@guffin/shared/features/reviews/model";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import {
  accountHref,
  listHref,
  reviewHref,
  reviewsHref,
  titleHref as mediaHref,
} from "@guffin/shared/lib/site";
import { Age, useNow } from "@/design/primitives/age";
import type { ActivityLoaded } from "./load";
import { Pager } from "@/design/primitives/pager";
import { accountTip, tipProps } from "@/design/primitives/tip";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";
import { EmptyLine } from "@/design/primitives/empty-line";

function ActivityFilters({
  base,
  group,
  keep,
  media,
}: {
  base: string;
  group: ActivityGroup;
  keep?: string;
  media: ActivityMedia;
}): JSX.Element {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [chosen, setChosen] = useState(group);
  const [served, setServed] = useState(group);
  if (group !== served) {
    setServed(group);
    setChosen(group);
  }

  const choose = (key: ActivityGroup) => {
    if (key === chosen) return;
    setChosen(key);
    const params = new URLSearchParams(keep);
    if (key !== "all") params.set(ACTIVITY_PARAM, key);
    const search = params.toString();
    const href = search ? `${base}?${search}` : base;
    startTransition(() => router.replace(href));
  };

  return (
    <div className="overflow-x-auto" data-scene-part="filters">
      <Segmented
        aria-label="Kinds of activity"
        items={Object.keys(ACTIVITY_GROUPS[media]).map((key) => ({
          label: ACTIVITY_GROUPS[media][key]?.label ?? key,
          value: key,
        }))}
        onChange={choose}
        value={chosen}
      />
    </div>
  );
}

const NARROW_WEEKS = 26;

const LEVELS = [
  "bg-ui-control",
  "bg-ui-primary/25",
  "bg-ui-primary/40",
  "bg-ui-primary/60",
  "bg-ui-primary",
];

const CELL = "aspect-square w-full rounded-mark";

const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", ""];

const utcFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });

const MONTH = utcFormat({ month: "short" });

const DATE = utcFormat({ day: "numeric", month: "short", weekday: "short" });

interface Day {
  count: number;
  date: Date;
  level: number;
}

interface Week {
  days: (Day | null)[];
  month: string | null;
}

function leveller(counts: readonly number[]): (count: number) => number {
  const active = counts.filter(Boolean).sort((a, b) => a - b);
  const at = (share: number) =>
    active[Math.floor(share * (active.length - 1))] ?? 0;
  const steps = [at(0.25), at(0.5), at(0.75)];
  return (count) =>
    count === 0 ? 0 : 1 + steps.filter((step) => count > step).length;
}

function streaks(counts: readonly number[]): {
  current: number;
  longest: number;
} {
  let longest = 0;
  let run = 0;
  for (const count of counts) {
    run = count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let end = counts.length - 1;
  if (counts[end] === 0) end -= 1;
  let current = 0;
  while (end >= 0 && counts[end] > 0) {
    current += 1;
    end -= 1;
  }
  return { current, longest };
}

function build(days: ActivityDays) {
  const level = leveller(days.counts);
  const from = Date.parse(`${days.from}T00:00:00Z`);
  const weeks: Week[] = [];
  let lastMonth = -1;

  days.counts.forEach((count, index) => {
    const date = new Date(from + index * DAY_MS);
    if (index % 7 === 0) {
      const month = date.getUTCMonth();
      weeks.push({
        days: [],
        month: month !== lastMonth && index > 0 ? MONTH.format(date) : null,
      });
      lastMonth = month;
    }
    weeks[weeks.length - 1].days.push({ count, date, level: level(count) });
  });
  const last = weeks[weeks.length - 1];
  while (last && last.days.length < 7) last.days.push(null);

  return {
    total: days.counts.reduce((sum, count) => sum + count, 0),
    weeks,
    ...streaks(days.counts),
  };
}

function Legend(): JSX.Element {
  return (
    <span aria-hidden="true" className="flex items-center gap-1 @max-sm:hidden">
      <span className="mr-1">Less</span>
      {LEVELS.map((level) => (
        <span className={cn("size-2.5 rounded-mark", level)} key={level} />
      ))}
      <span className="ml-1">More</span>
    </span>
  );
}

export function ActivityCalendar({
  days,
  heading,
}: {
  days: ActivityDays;
  heading?: ReactNode;
}): JSX.Element {
  const { current, longest, total, weeks } = build(days);
  const narrowFrom = weeks.length - NARROW_WEEKS;
  if (total === 0)
    return (
      <section className="flex flex-col" data-section="activity">
        {heading}
        <p className="text-ui-md text-ui-foreground-muted">
          Nothing logged in the past year
        </p>
      </section>
    );
  return (
    <section className="flex flex-col" data-section="activity">
      {heading}

      <div className="@container flex flex-1 flex-col justify-between gap-5">
        <div
          className="grid grid-cols-[auto_repeat(26,minmax(0,1fr))] gap-0.75 @xl:grid-cols-[auto_repeat(53,minmax(0,1fr))]"
          data-scene-part="week"
        >
          <div
            aria-hidden="true"
            className="flex flex-col gap-0.75 pr-1 text-ui-xs text-ui-foreground-muted"
          >
            <span className="h-3" />
            {WEEKDAYS.map((label, index) => (
              <span className="flex flex-1 items-center" key={index}>
                {label}
              </span>
            ))}
          </div>
          {weeks.map((week, index) => (
            <div
              className={cn(
                "flex min-w-0 flex-col gap-0.75",
                index < narrowFrom && "@max-xl:hidden",
              )}
              key={index}
            >
              <span className="relative h-3">
                {week.month ? (
                  <span className="absolute top-0 left-0 text-ui-xs whitespace-nowrap text-ui-foreground-muted">
                    {week.month}
                  </span>
                ) : null}
              </span>
              {week.days.map((day, weekday) =>
                day ? (
                  <span
                    className={cn(
                      CELL,
                      LEVELS[day.level],
                      "hover:bg-ui-foreground",
                    )}
                    key={weekday}
                    {...tipProps(
                      day.count
                        ? pluralize(day.count, "activity", "activities")
                        : "No activity",
                      { sub: DATE.format(day.date) },
                    )}
                  />
                ) : (
                  <span className={CELL} key={weekday} />
                ),
              )}
            </div>
          ))}
        </div>

        <footer className="flex items-center justify-between gap-3 text-ui-xs text-ui-foreground-muted tabular-nums">
          <span className="flex gap-5 tabular-nums">
            <span>
              Longest streak{" "}
              <span className="text-ui-foreground">
                {pluralize(longest, "day")}
              </span>
            </span>
            <span>
              Current{" "}
              <span className="text-ui-foreground">
                {pluralize(current, "day")}
              </span>
            </span>
          </span>
          <Legend />
        </footer>
      </div>
    </section>
  );
}

const STRONG = `font-medium text-ui-foreground ${UNDERLINE_HOVER}`;

interface Kind {
  icon: string;
  label: string;
  tone: string;
}

const kind = (label: string, icon: string, tone: string): Kind => ({
  icon,
  label,
  tone: `text-${tone}`,
});

const HEART = "solar:heart-bold";

const KINDS: Record<string, Kind> = {
  LIKED_ADDED: kind("Like", HEART, "liked"),
  LIST_COMMENTED: kind("Comment", "solar:chat-round-bold", "content-secondary"),
  LIST_CREATED: kind("List", "solar:list-bold", "listed"),
  LIST_LIKED: kind("List like", HEART, "liked"),
  RATING_LOGGED: kind("Rating", "solar:star-bold", "rated"),
  REVIEW_LIKED: kind("Review like", HEART, "liked"),
  REVIEW_PUBLISHED: kind("Review", REVIEW_ICON, "rated"),
  WATCH_DIARY_LOGGED: kind("Diary", "solar:calendar-mark-bold", "watched"),
  WATCH_DIARY_REWATCHED: kind("Rewatch", "solar:restart-bold", "watched"),
  WATCHED_ADDED: kind("Watched", "solar:eye-bold", "watched"),
  WATCHLIST_ADDED: kind("Watchlist", "solar:bookmark-bold", "listed"),
};

const SERIES_KINDS: Record<string, Kind> = {
  SERIES_COMPLETED: kind("Completed", "solar:cup-star-bold", "watched"),
  SERIES_DIARY_LOGGED: KINDS.WATCH_DIARY_LOGGED,
  SERIES_DIARY_REWATCHED: KINDS.WATCH_DIARY_REWATCHED,
  SERIES_LIKED_ADDED: KINDS.LIKED_ADDED,
  SERIES_RATING_LOGGED: KINDS.RATING_LOGGED,
  SERIES_REVIEW_LIKED: KINDS.REVIEW_LIKED,
  SERIES_REVIEW_PUBLISHED: KINDS.REVIEW_PUBLISHED,
  SERIES_SEASON_RATED: { ...KINDS.RATING_LOGGED, label: "Season rating" },
  SERIES_WATCHLIST_ADDED: KINDS.WATCHLIST_ADDED,
};

const FALLBACK_KIND = kind("Activity", "solar:bolt-bold", "content-secondary");

function kindOf(item: ActivityItem) {
  if (item.type === "REVIEW_LIKED" && !item.tmdbId) {
    return { ...KINDS.REVIEW_LIKED, label: "Comment like" };
  }
  return KINDS[item.type] ?? SERIES_KINDS[item.type] ?? FALLBACK_KIND;
}

function titleHref(item: ActivityItem, actor: string): string | null {
  const media = item.series ? "series" : "movie";
  const id = item.series?.id ?? item.tmdbId;
  if (!id) return null;
  switch (item.type) {
    case "REVIEW_PUBLISHED":
    case "SERIES_REVIEW_PUBLISHED":
      return reviewHref(media, id, actor);
    case "REVIEW_LIKED":
    case "SERIES_REVIEW_LIKED":
      return item.target
        ? reviewHref(media, id, item.target.username)
        : reviewsHref(media, id);
    default:
      return mediaHref(media, id);
  }
}

function Mention({
  children,
  href,
  tip,
}: {
  children: ReactNode;
  href: string | null;
  tip?: ReturnType<typeof accountTip>;
}): JSX.Element {
  return href ? (
    <DockLink className={STRONG} href={href} {...tip}>
      {children}
    </DockLink>
  ) : (
    <span className="font-medium text-ui-foreground">{children}</span>
  );
}

function episodeLabel({ series }: ActivityItem): string {
  if (!series?.season) return "";
  return series.episode
    ? ` · S${series.season}·E${series.episode}`
    : ` · Season ${series.season}`;
}

function sentenceParts(item: ActivityItem, actor: string) {
  const { list, listOwner, target } = item;
  return {
    edited: item.edited ? (
      <span className="text-ui-foreground-muted"> · edited</span>
    ) : null,
    list: (
      <Mention href={list && listOwner ? listHref(listOwner, list.slug) : null}>
        {list?.title ?? "a list"}
      </Mention>
    ),
    stars: item.rating ? (
      <>
        {" "}
        <RatingStars rating={item.rating} />
      </>
    ) : null,
    target: target ? (
      <Mention
        href={accountHref(target.username)}
        tip={accountTip(target.username)}
      >
        {target.displayName}
      </Mention>
    ) : (
      "someone"
    ),
    title: (
      <Mention href={titleHref(item, actor)}>
        {item.title ?? (item.series ? "a series" : "a film")}
      </Mention>
    ),
    where: episodeLabel(item),
  };
}

type Sentence = (
  parts: ReturnType<typeof sentenceParts>,
  item: ActivityItem,
) => ReactNode;

const onTitle =
  (verb: string): Sentence =>
  ({ title }) => (
    <>
      {verb} {title}
    </>
  );

const onEpisode =
  (verb: string): Sentence =>
  ({ title, where }) => (
    <>
      {verb} {title}
      {where}
    </>
  );

const scored =
  (verb: string): Sentence =>
  ({ edited, stars, title }) => (
    <>
      {verb} {title}
      {stars}
      {edited}
    </>
  );

const shelved =
  (verb: string, shelf: string): Sentence =>
  ({ title }) => (
    <>
      {verb} {title} {shelf}
    </>
  );

const likedReview: Sentence = ({ target, title }) => (
  <>
    liked {target}’s review of {title}
  </>
);

const SENTENCES: Record<string, Sentence> = {
  LIKED_ADDED: onTitle("liked"),
  LIST_COMMENTED: ({ edited, list, target }) => (
    <>
      commented on {list} by {target}
      {edited}
    </>
  ),
  LIST_CREATED: ({ list }) => <>created the list {list}</>,
  LIST_LIKED: ({ list, target }) => (
    <>
      liked the list {list} by {target}
    </>
  ),
  RATING_LOGGED: scored("rated"),
  REVIEW_LIKED: (parts, item) =>
    item.tmdbId ? (
      likedReview(parts, item)
    ) : (
      <>
        liked {parts.target}’s comment on {parts.list}
      </>
    ),
  REVIEW_PUBLISHED: scored("reviewed"),
  SERIES_COMPLETED: onTitle("finished"),
  SERIES_DIARY_LOGGED: onEpisode("watched"),
  SERIES_DIARY_REWATCHED: onEpisode("rewatched"),
  SERIES_LIKED_ADDED: onTitle("liked"),
  SERIES_RATING_LOGGED: scored("rated"),
  SERIES_REVIEW_LIKED: likedReview,
  SERIES_REVIEW_PUBLISHED: scored("reviewed"),
  SERIES_SEASON_RATED: ({ edited, stars, title, where }) => (
    <>
      rated {title}
      {where}
      {stars}
      {edited}
    </>
  ),
  SERIES_WATCHLIST_ADDED: shelved("added", "to the watchlist"),
  WATCH_DIARY_LOGGED: onTitle("logged"),
  WATCH_DIARY_REWATCHED: onTitle("rewatched"),
  WATCHED_ADDED: shelved("marked", "as watched"),
  WATCHLIST_ADDED: shelved("added", "to the watchlist"),
};

function describe(item: ActivityItem, actor: string): ReactNode {
  const sentence = SENTENCES[item.type];
  return sentence ? (
    sentence(sentenceParts(item, actor), item)
  ) : (
    <>did something</>
  );
}

const WEEKDAY = utcFormat({ weekday: "long" });

const MONTH_DAY = utcFormat({ day: "numeric", month: "long" });

const FULL_DATE = utcFormat({
  day: "numeric",
  month: "long",
  year: "numeric",
});

function DayLabel({ day }: { day: string }): string {
  const now = useNow();
  const date = Date.parse(day);
  if (now === null) return FULL_DATE.format(date);
  const ago = Math.round((now - (now % DAY_MS) - date) / DAY_MS);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago > 1 && ago < 7) return WEEKDAY.format(date);
  const sameYear =
    new Date(date).getUTCFullYear() === new Date(now).getUTCFullYear();
  return (sameYear ? MONTH_DAY : FULL_DATE).format(date);
}

function byDay(items: readonly ActivityItem[]) {
  const days: { items: ActivityItem[]; key: string }[] = [];
  for (const item of items) {
    const key = item.createdAt.slice(0, 10);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(item);
    else days.push({ items: [item], key });
  }
  return days;
}

function Row({
  actor,
  item,
}: {
  actor: { displayName: string; username: string };
  item: ActivityItem;
}): JSX.Element {
  const kind = kindOf(item);
  const href = titleHref(item, actor.username);
  const itemId = item.series?.id ?? item.tmdbId;

  return (
    <li className="relative flex items-center gap-3 py-2" data-scene-part="row">
      <span
        aria-hidden="true"
        className={cn(
          "center relative size-8 shrink-0 rounded-full bg-ui-overlay ring-1 ring-ui-border ring-inset",
          kind.tone,
        )}
      >
        <Icon icon={kind.icon} size={14} />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-ui-md text-ui-foreground-muted">
          <span className="font-medium text-ui-foreground">
            {actor.displayName}
          </span>{" "}
          {describe(item, actor.username)}
        </p>
        <p className="text-ui-sm text-ui-foreground-muted tabular-nums">
          {kind.label}
          <span aria-hidden="true" className="mx-1">
            ·
          </span>
          <time className="tabular-nums" dateTime={item.createdAt}>
            <Age value={item.createdAt} />
          </time>
        </p>
      </div>

      {(item.tmdbId || item.series) && item.posterPath ? (
        <MediaCard
          className="w-8 shrink-0"
          fallbackIcon={
            item.series ? "solar:tv-bold" : "solar:clapperboard-play-bold"
          }
          fallbackIconSize={14}
          hold={
            itemId && item.title
              ? {
                  id: itemId,
                  kind: item.series ? "series" : "movie",
                  posterPath: item.posterPath,
                  title: item.title,
                }
              : null
          }
          href={href ?? undefined}
          image={{
            sizes: "34px",
            src: tmdbImageUrl("poster", item.posterPath, "w92"),
            srcSet:
              tmdbImageSrcSet("poster", item.posterPath, ["w92", "w185"]) ??
              undefined,
          }}
          label={item.title ?? "Poster"}
          radius={RADIUS.xs}
        />
      ) : null}
    </li>
  );
}

function ActivityTimeline({
  actor,
  page,
}: {
  actor: { displayName: string; username: string };
  page: ActivityPage;
}): JSX.Element {
  const { items } = page;

  return (
    <div className="flex flex-col gap-8">
      {byDay(items).map((day) => (
        <section className="flex flex-col gap-2" key={day.key}>
          <h3 className="text-ui-xs tracking-label uppercase text-ui-foreground-muted">
            <DayLabel day={day.key} />
          </h3>
          <ul className="relative before:absolute before:inset-y-3 before:left-[calc(--spacing(8)/2)] before:w-(--hairline) before:bg-ui-border">
            {day.items.map((item) => (
              <Row actor={actor} item={item} key={item.id} />
            ))}
          </ul>
        </section>
      ))}

      <Pager size={ACTIVITY_PAGE_SIZE} total={page.total} />
    </div>
  );
}

function emptyActivity(
  media: ActivityMedia,
  group: ActivityGroup,
  isOwner: boolean,
): string {
  if (group !== "all") {
    const label = ACTIVITY_GROUPS[media][group]?.label.toLowerCase();
    return `No ${label} activity yet`;
  }
  if (!isOwner) return "No activity yet";
  return media === "series"
    ? "Episodes you watch and series you rate show up here"
    : "What you do on Guffin shows up here";
}

export function ActivityView({
  account,
  days,
  group,
  isOwner,
  media,
  page,
}: ActivityLoaded): JSX.Element {
  const actor = {
    displayName: isOwner ? "You" : account.displayName || account.username,
    username: account.username,
  };

  return (
    <>
      <ActivityCalendar days={days} />
      <ActivityFilters
        base={`${accountHref(account.username)}/activity`}
        group={group}
        keep={media === "series" ? "media=series" : undefined}
        media={media}
      />
      {page.items.length > 0 ? (
        <ActivityTimeline actor={actor} page={page} />
      ) : (
        <div>
          <EmptyLine>{emptyActivity(media, group, isOwner)}</EmptyLine>
          <Pager size={ACTIVITY_PAGE_SIZE} total={page.total} />
        </div>
      )}
    </>
  );
}
