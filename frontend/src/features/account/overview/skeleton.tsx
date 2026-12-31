import type { JSX } from "react";
import { cn } from "@/design/tokens";
import { ACCOUNT_OVERVIEW } from "@/features/account/classes";
import { range, SKELETON, SkeletonText } from "@/design/primitives/skeleton";
import {
  AccountHeadingSkeleton,
  PosterTileSkeleton,
  CalendarSkeleton,
} from "@/features/account/skeleton";
import { AccountReviewSkeleton } from "@/features/reviews/skeleton";
import { ListsGridSkeleton } from "@/features/lists/skeleton";

function FavoritesSkeleton({ title }: { title: string }): JSX.Element {
  return (
    <section className="flex min-w-0 flex-col">
      <AccountHeadingSkeleton title={title} />
      <ol className={ACCOUNT_OVERVIEW.favorites}>
        {range(5).map((index) => (
          <li className="min-w-0" key={index}>
            <PosterTileSkeleton />
          </li>
        ))}
      </ol>
    </section>
  );
}

const REVIEW_LINES = [
  ["100%", "38%"],
  ["100%", "100%", "56%"],
  ["70%"],
  ["100%", "62%"],
  ["84%"],
] as const;

function PostersSkeleton({
  className,
  count = 6,
  title,
}: {
  className: string;
  count?: number;
  title: string;
}): JSX.Element {
  return (
    <section className="flex min-w-0 flex-col">
      <AccountHeadingSkeleton title={title} />
      <ul className={className}>
        {range(count).map((index) => (
          <li className="min-w-0" key={index}>
            <PosterTileSkeleton />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ContinueSkeleton(): JSX.Element {
  return (
    <section className="flex min-w-0 flex-col">
      <AccountHeadingSkeleton title="Continue watching" />
      <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
        {range(3).map((index) => (
          <li className="flex min-w-0 gap-4" key={index}>
            <span className={cn("block aspect-2/3 w-16 shrink-0", SKELETON)} />
            <span className="flex flex-1 flex-col justify-center gap-2">
              <span className={cn("block h-4 w-3/5", SKELETON)} />
              <span className={cn("block h-1 w-full", SKELETON)} />
              <span className={cn("block h-3 w-4/5", SKELETON)} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReviewsSkeleton({ title }: { title: string }): JSX.Element {
  return (
    <section className="flex min-w-0 flex-col">
      <AccountHeadingSkeleton title={title} />
      <ul className="flex flex-col">
        {REVIEW_LINES.map((lines, index) => (
          <AccountReviewSkeleton key={index} lines={lines} stretch={1.6} />
        ))}
      </ul>
    </section>
  );
}

function ListsSkeleton(): JSX.Element {
  return (
    <section className="flex min-w-0 flex-col">
      <AccountHeadingSkeleton title="Lists" />
      <ListsGridSkeleton count={3} />
    </section>
  );
}

function StatsSkeleton(): JSX.Element {
  return (
    <div className="flex flex-wrap gap-x-12 gap-y-6">
      {["Series started", "Completed", "Episodes watched", "Planned"].map(
        (label) => (
          <div className="flex flex-col gap-1" key={label}>
            <SkeletonText
              className="font-zuume text-figure tabular-nums"
              text="000"
            />
            <SkeletonText className="text-ui-sm" text={label} />
          </div>
        ),
      )}
    </div>
  );
}

function YearSkeleton(): JSX.Element {
  return (
    <div className={ACCOUNT_OVERVIEW.year}>
      <CalendarSkeleton heading={<AccountHeadingSkeleton title="The year" />} />
      <section className="flex flex-col lg:hidden">
        <AccountHeadingSkeleton title="Ratings" />
        <span className={cn(SKELETON, "min-h-20 flex-1 rounded-ui-xs")} />
      </section>
    </div>
  );
}

export function FilmOverviewSkeleton(): JSX.Element {
  return (
    <div aria-hidden="true" className={ACCOUNT_OVERVIEW.page}>
      <YearSkeleton />
      <FavoritesSkeleton title="Favorite films" />
      <PostersSkeleton
        className={ACCOUNT_OVERVIEW.recent}
        title="Recently watched"
      />
      <PostersSkeleton className={ACCOUNT_OVERVIEW.recent} title="Watchlist" />
      <ReviewsSkeleton title="Reviews" />
      <ListsSkeleton />
    </div>
  );
}

export function SeriesOverviewSkeleton(): JSX.Element {
  return (
    <div aria-hidden="true" className={ACCOUNT_OVERVIEW.page}>
      <YearSkeleton />
      <FavoritesSkeleton title="Favorite series" />
      <StatsSkeleton />
      <ContinueSkeleton />
      <PostersSkeleton
        className={ACCOUNT_OVERVIEW.recent}
        title="Recently watched"
      />
      <PostersSkeleton className={ACCOUNT_OVERVIEW.recent} title="Watchlist" />
      <ReviewsSkeleton title="Reviews" />
      <ListsSkeleton />
    </div>
  );
}
