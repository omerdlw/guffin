import type { JSX, ReactNode } from "react";
import {
  cn,
  FILM_CONTAINER_CLASS,
  headlineClass,
  RADIUS,
} from "@/design/tokens";
import { BackdropSkeleton } from "@/design/primitives/backdrop";
import {
  ACCOUNT_HERO,
  ACCOUNT_RATINGS,
  ACCOUNT_SECTION,
  ACCOUNT_TABS,
} from "./classes";
import {
  range,
  SKELETON,
  SkeletonBlock,
  SkeletonLines,
  SkeletonText,
} from "@/design/primitives/skeleton";

const HEADING = "text-ui-xs tracking-label uppercase";

const TABS = [
  "Overview",
  "Activity",
  "Movies",
  "Series",
  "Diary",
  "Reviews",
  "Watchlist",
  "Lists",
  "Likes",
];

export function PosterTileSkeleton({
  radius = RADIUS.md,
}: {
  radius?: number;
}): JSX.Element {
  return (
    <SkeletonBlock
      className="aspect-2/3 w-full"
      style={{ borderRadius: radius }}
    />
  );
}

function TabsSkeleton(): JSX.Element {
  return (
    <div className={`${FILM_CONTAINER_CLASS} pt-8`}>
      <div className={ACCOUNT_TABS.frame}>
        <div className={ACCOUNT_TABS.list}>
          {TABS.map((label) => (
            <span className={ACCOUNT_TABS.item} key={label}>
              <SkeletonText text={label} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AccountHeadSkeleton(): JSX.Element {
  return (
    <>
      <span className="sr-only">Loading</span>
      <AccountHeroSkeleton />
      <TabsSkeleton />
    </>
  );
}

const WEEKS = 53;
const NARROW_WEEKS = 26;
const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", ""];

export function CalendarSkeleton({
  heading,
}: {
  heading?: ReactNode;
}): JSX.Element {
  return (
    <section className="flex flex-col">
      {heading}
      <div className="@container flex flex-1 flex-col justify-between gap-5">
        <div className="grid grid-cols-[auto_repeat(26,minmax(0,1fr))] gap-0.75 @xl:grid-cols-[auto_repeat(53,minmax(0,1fr))]">
          <div className="flex flex-col gap-0.75 pr-1 text-ui-xs">
            <span className="h-3" />
            {WEEKDAYS.map((label, index) => (
              <span className="flex flex-1 items-center" key={index}>
                {label ? <SkeletonText text={label} /> : null}
              </span>
            ))}
          </div>
          {range(WEEKS).map((week) => (
            <div
              className={cn(
                "flex min-w-0 flex-col gap-0.75",
                week < WEEKS - NARROW_WEEKS && "@max-xl:hidden",
              )}
              key={week}
            >
              <span className="relative h-3">
                {week % 9 === 2 ? (
                  <SkeletonText
                    className="absolute top-0 left-0 text-ui-xs whitespace-nowrap"
                    text="Jan"
                  />
                ) : null}
              </span>
              {range(7).map((day) => (
                <span
                  className={cn(SKELETON, "aspect-square w-full rounded-mark")}
                  key={day}
                />
              ))}
            </div>
          ))}
        </div>
        <footer className="flex items-center justify-between gap-3 text-ui-xs">
          <span className="flex gap-5 tabular-nums">
            <SkeletonText text="Longest streak 10 days" />
            <SkeletonText text="Current 1 day" />
          </span>
          <SkeletonText
            className="flex items-center gap-1 @max-sm:hidden"
            text="Less ▪ ▪ ▪ ▪ ▪ More"
          />
        </footer>
      </div>
    </section>
  );
}

export function FilterSkeleton({ width }: { width: number }): JSX.Element {
  return (
    <span
      className={cn(SKELETON, "h-ui-md max-w-full rounded-ui-md")}
      style={{ width }}
    />
  );
}

const ACTIVITY_DAYS = [4, 7, 3, 6, 2, 5, 3];
const EVENT_WIDTHS = ["62%", "48%", "74%", "55%", "40%", "68%"];

function EventSkeleton({ index }: { index: number }): JSX.Element {
  return (
    <li className="relative flex items-center gap-3 py-2">
      <span
        className={cn(
          SKELETON,
          "relative size-8 shrink-0 rounded-full ring-1 ring-ui-border ring-inset",
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <SkeletonLines
          className="text-ui-md"
          phone={["100%", EVENT_WIDTHS[index % EVENT_WIDTHS.length]!]}
          widths={[EVENT_WIDTHS[index % EVENT_WIDTHS.length]!]}
        />
        <SkeletonText className="text-ui-sm" text="Watched · 2h ago" />
      </div>
      <div className="w-8 shrink-0">
        <PosterTileSkeleton radius={RADIUS.xs} />
      </div>
    </li>
  );
}

function TimelineSkeleton(): JSX.Element {
  let index = 0;
  return (
    <div className="flex flex-col gap-8">
      {ACTIVITY_DAYS.map((count, day) => (
        <section className="flex flex-col gap-2" key={day}>
          <SkeletonText as="h3" className={HEADING} text="Yesterday" />
          <ul className="relative before:absolute before:inset-y-3 before:left-[calc(--spacing(8)/2)] before:w-(--hairline) before:bg-ui-border">
            {range(count).map(() => (
              <EventSkeleton index={index++} key={index} />
            ))}
          </ul>
        </section>
      ))}
      <PagerSkeleton />
    </div>
  );
}

export function ActivitySkeleton(): JSX.Element {
  return (
    <>
      <CalendarSkeleton />
      <FilterSkeleton width={490} />
      <TimelineSkeleton />
    </>
  );
}

export function PagerSkeleton(): JSX.Element {
  return <SkeletonBlock className="h-ui-sm w-56 self-center rounded-ui-sm" />;
}

function AccountHeroSkeleton(): JSX.Element {
  return (
    <div className={FILM_CONTAINER_CLASS}>
      <BackdropSkeleton size="wide" />
      <div className={ACCOUNT_HERO.covered}>
        <div className={ACCOUNT_HERO.head}>
          <div className={ACCOUNT_HERO.identity}>
            <div className={ACCOUNT_HERO.top}>
              <div className={ACCOUNT_HERO.avatar}>
                <SkeletonBlock className="size-full" />
              </div>
              <SkeletonText
                className={headlineClass("Member", [10, 16, 24])}
                text="Member"
              />
            </div>
            <div className={ACCOUNT_HERO.about}>
              <SkeletonText
                className={ACCOUNT_HERO.meta}
                text="100 Following 100 Followers Joined January 2026"
              />
            </div>
          </div>
          <div className={cn(ACCOUNT_RATINGS.hero, "flex-col gap-2")}>
            <div className={ACCOUNT_RATINGS.bars}>
              {range(10).map((step) => (
                <SkeletonBlock
                  className="flex-1 rounded-t-hair"
                  key={step}
                  style={{ height: `${12 + ((step * 41) % 80)}%` }}
                />
              ))}
            </div>
            <SkeletonText className="text-ui-sm" text="3.5 of 100 ratings" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AccountHeadingSkeleton({
  title,
}: {
  title: string;
}): JSX.Element {
  return (
    <div aria-hidden="true" className="mb-5 flex min-h-8 items-center">
      <SkeletonText as="h2" className={ACCOUNT_SECTION.title} text={title} />
    </div>
  );
}
