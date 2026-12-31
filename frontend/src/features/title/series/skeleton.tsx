import type { JSX } from "react";
import { TitleSkeleton } from "@/features/title/shared/page.skeleton";
import { BoardSkeleton } from "@/features/title/shared/reviews.skeleton";
import { SeasonRailSkeleton } from "./seasons";
import { range, SkeletonBlock } from "@/design/primitives/skeleton";

const SERIES_FACTS = [
  ["Creator", "7.5rem"],
  ["Premiered", "8.5rem"],
  ["Episodes", "2rem"],
  ["Language", "3.75rem"],
  ["Network", "5rem"],
] as const;

export function SeriesSkeleton(): JSX.Element {
  return (
    <TitleSkeleton
      facts={SERIES_FACTS}
      under={
        <div className="mt-20 w-full text-left sm:mt-24 lg:mt-32">
          <SeasonRailSkeleton count={4} />
        </div>
      }
    />
  );
}

const EPISODES = 4;

export function SeasonSkeleton(): JSX.Element {
  return (
    <BoardSkeleton>
      <div aria-hidden="true" className="flex w-full flex-col gap-14">
        <div className="flex w-full flex-col items-center gap-5">
          <SkeletonBlock className="h-10 w-56 rounded-ui-md" />
          <SkeletonBlock className="h-3 w-64 rounded-full" />
          <SkeletonBlock className="h-5 w-full rounded-full" />
          <SkeletonBlock className="h-5 w-3/4 rounded-full" />
        </div>
        <div className="flex flex-col gap-12">
          {range(EPISODES).map((index) => (
            <div
              className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8"
              key={index}
            >
              <SkeletonBlock className="aspect-video w-full shrink-0 rounded-ui-md sm:w-72" />
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <SkeletonBlock className="h-3 w-40 rounded-full" />
                <SkeletonBlock className="h-7 w-1/2 rounded-ui-md" />
                <SkeletonBlock className="h-4 w-full rounded-full" />
                <SkeletonBlock className="h-4 w-3/4 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </BoardSkeleton>
  );
}
