import type { JSX } from "react";
import {
  range,
  SkeletonBlock,
  SkeletonText,
} from "@/design/primitives/skeleton";
import { PosterTileSkeleton } from "@/features/account/skeleton";

const DIARY_DAYS = [2, 4, 3];

const DIARY_SHOWS = 6;

function DiaryHeaderSkeleton({ summary }: { summary: string }): JSX.Element {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <SkeletonText
          as="h2"
          className="flex items-baseline gap-2 font-zuume text-figure uppercase"
          text="November 2026"
        />
        <div className="flex gap-1">
          {range(2).map((step) => (
            <span className="center size-ui-sm" key={step}>
              <SkeletonBlock className="size-4 rounded-full" />
            </span>
          ))}
        </div>
      </div>
      <SkeletonText as="p" className="text-ui-sm tabular-nums" text={summary} />
    </header>
  );
}

export function DiarySkeleton(): JSX.Element {
  return (
    <section aria-hidden="true" className="flex flex-col gap-8">
      <DiaryHeaderSkeleton summary="15 films · 9 days · ★ 3.5 average" />
      <div className="flex flex-col gap-10">
        <SkeletonBlock className="h-12 w-full rounded-mark" />
        {DIARY_DAYS.map((count, day) => (
          <div
            className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:gap-6"
            key={day}
          >
            <SkeletonText
              className="self-start font-zuume text-figure tabular-nums"
              text="12"
            />
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {range(count).map((at) => (
                <li key={at}>
                  <PosterTileSkeleton />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SeriesDiarySkeleton(): JSX.Element {
  return (
    <section aria-hidden="true" className="flex flex-col gap-8">
      <DiaryHeaderSkeleton summary="30 episodes · 9 days · ★ 3.5 average" />
      <ul className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        {range(DIARY_SHOWS).map((show) => (
          <li className="flex min-w-0 gap-4" key={show}>
            <div className="w-20 shrink-0">
              <PosterTileSkeleton />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <SkeletonText className="text-ui-md" text="Series title" />
              <SkeletonText className="text-ui-xs" text="6 episodes" />
              <SkeletonBlock className="h-3 w-full rounded-mark" />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
