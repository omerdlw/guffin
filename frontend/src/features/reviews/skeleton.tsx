import type { JSX } from "react";
import { RADIUS, REVIEW_POSTER } from "@/design/tokens";
import {
  STAR_GAP,
  REVIEWS_PAGE_SIZE,
} from "@guffin/shared/features/reviews/model";
import {
  range,
  SkeletonBlock,
  SkeletonLines,
  SkeletonText,
} from "@/design/primitives/skeleton";
import {
  PosterTileSkeleton,
  FilterSkeleton,
  PagerSkeleton,
} from "@/features/account/skeleton";

function StarsSkeleton({ size }: { size: number }): JSX.Element {
  return (
    <SkeletonBlock
      className="inline-block shrink-0 rounded-full"
      style={{
        height: size,
        marginInline: -size * 0.1425,
        verticalAlign: `calc(0.355em - ${size / 2}px)`,
        width: size * 5 + STAR_GAP * 4,
      }}
    />
  );
}

const phoneLines = (lines: readonly string[], stretch: number): string[] =>
  lines.length === 0
    ? []
    : [
        ...range(Math.round(lines.length * stretch) - 1).map(() => "100%"),
        "52%",
      ];

export function AccountReviewSkeleton({
  lines,
  stretch = 2.3,
}: {
  lines: readonly string[];
  stretch?: number;
}): JSX.Element {
  return (
    <li className="flex gap-3 border-t border-ui-border py-5 first:border-t-0 first:pt-0 sm:gap-5">
      <div className={`shrink-0 self-start ${REVIEW_POSTER}`}>
        <PosterTileSkeleton radius={RADIUS.sm} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <StarsSkeleton size={14} />
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <SkeletonText
              className="text-ui-lg font-semibold"
              text="A film of some length"
            />
            <SkeletonText className="text-ui-sm tabular-nums" text="2000" />
          </div>
          <SkeletonText className="text-ui-sm tabular-nums" text="Jan 1" />
        </div>
        <div className="flex max-w-measure flex-col gap-3">
          <SkeletonLines
            className="text-ui-md leading-6"
            phone={phoneLines(lines, stretch)}
            widths={lines}
          />
        </div>
        <div className="-mb-2 -ml-2">
          <span className="flex h-ui-sm items-center gap-1.5 px-2">
            <SkeletonBlock className="size-3.5 rounded-full" />
          </span>
        </div>
      </div>
    </li>
  );
}

const ACCOUNT_REVIEW_LINES = [
  ["100%", "100%", "100%", "100%", "40%"],
  [],
  [],
  ["100%", "100%", "100%", "100%", "56%"],
  [],
  ["78%"],
  [],
  [],
  ["100%", "100%", "100%", "100%", "100%", "28%"],
  [],
] as const;

export function AccountReviewsSkeleton(): JSX.Element {
  return (
    <section aria-hidden="true" className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterSkeleton width={210} />
        <SkeletonBlock className="h-ui-md w-40 rounded-ui-md" />
      </div>
      <div className="flex flex-col gap-8">
        <ul className="flex flex-col">
          {range(REVIEWS_PAGE_SIZE).map((index) => (
            <AccountReviewSkeleton
              key={index}
              lines={ACCOUNT_REVIEW_LINES[index % ACCOUNT_REVIEW_LINES.length]!}
            />
          ))}
        </ul>
        <PagerSkeleton />
      </div>
    </section>
  );
}
