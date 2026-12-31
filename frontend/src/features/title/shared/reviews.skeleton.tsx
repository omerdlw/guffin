import type { JSX, ReactNode } from "react";
import {
  BLEED_CLASS,
  cn,
  FILM_CONTAINER_CLASS,
  HEADLINE_CLASS,
  marqueeClass,
  PAGE_CLASS,
  pageBodyClass,
} from "@/design/tokens";
import { shapesFor } from "./chorus/model";
import { TITLE_LIMITS } from "@/features/detail/page.model";
import { REVIEW_ROW } from "@/features/reviews/card";
import { REVIEWS_PAGE_SIZE } from "@guffin/shared/features/reviews/model";
import { ChapterSkeleton } from "./skeleton";
import { BackdropSkeleton } from "@/design/primitives/backdrop";
import { DockClear } from "@/design/dock/control";
import {
  range,
  SkeletonBlock,
  SkeletonCircle,
  SkeletonLines,
  SkeletonText,
} from "@/design/primitives/skeleton";

function TitleSkeleton({
  className = HEADLINE_CLASS,
  width = "58%",
}: {
  className?: string;
  width?: string;
}): JSX.Element {
  return (
    <div aria-hidden="true" className={className}>
      <div className="flex h-lh items-center">
        <SkeletonBlock className="h-[0.72em] rounded-ui-md" style={{ width }} />
      </div>
    </div>
  );
}

const DIGEST_LINES = [
  ["62%"],
  ["100%", "100%", "100%", "48%"],
  ["74%"],
  ["100%", "100%", "62%"],
  ["100%", "56%"],
] as const;

function ReviewCardSkeleton({
  className = REVIEW_ROW,
  lines,
}: {
  className?: string;
  lines: readonly string[];
}): JSX.Element {
  return (
    <li className={className}>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 items-center gap-x-3">
          <SkeletonCircle size={32} />
          <SkeletonText
            className="text-ui-lg font-medium"
            text="Account name"
          />
          <span className="ml-auto flex items-center gap-1">
            {range(5).map((index) => (
              <SkeletonCircle key={index} size={14} />
            ))}
          </span>
        </div>
        <SkeletonLines className="max-w-measure text-ui-lg" widths={lines} />
        <div className="flex items-center gap-x-2 text-ui-sm">
          <SkeletonText className="tabular-nums" text="Nov 16" />
          <SkeletonCircle size={14} />
        </div>
      </div>
    </li>
  );
}

const DIGEST_FROM = [
  "",
  "max-sm:hidden",
  "max-lg:hidden",
  "max-[85rem]:hidden",
  "max-[112.5rem]:hidden",
] as const;

export function DigestSkeleton(): JSX.Element {
  return (
    <section className="flex w-full min-w-0 flex-col">
      <div
        className={`${BLEED_CLASS} flex items-start gap-x-8 px-4 sm:px-6 lg:gap-x-12 lg:px-8`}
      >
        {shapesFor(DIGEST_LINES.length).map(({ drop, grow }, index) => (
          <div
            className={cn("min-w-0", DIGEST_FROM[index])}
            key={index}
            style={{ flex: `${grow} 1 0`, paddingTop: `${drop}rem` }}
          >
            {index === 0 ? <ChapterSkeleton title="Reviews" /> : null}
            <ul>
              <ReviewCardSkeleton
                className="min-w-0"
                lines={DIGEST_LINES[index]!}
              />
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

const BOARD_LINES = [
  ["62%"],
  ["100%", "100%", "100%", "48%"],
  ["74%"],
  ["100%", "56%"],
  ["40%"],
] as const;

export function BoardSkeleton({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  return (
    <main
      aria-busy="true"
      className={`movie-page overflow-x-clip ${PAGE_CLASS}`}
      id="main"
    >
      <DockClear extra="2rem" />
      <span className="sr-only">Loading</span>
      <div className={FILM_CONTAINER_CLASS}>
        <BackdropSkeleton size="short" />
        <div
          className={`${pageBodyClass(true, "short")} mx-auto max-w-3xl items-center`}
        >
          <header className="relative flex w-full min-w-0 flex-col items-center text-center">
            <TitleSkeleton
              className={`${marqueeClass("Film title", TITLE_LIMITS)} invisible flex w-full flex-col items-center`}
              width="3.6em"
            />
          </header>
          <div className="flex w-full min-w-0 flex-col">{children}</div>
        </div>
      </div>
    </main>
  );
}

export function ReviewsPageSkeleton(): JSX.Element {
  return (
    <BoardSkeleton>
      <section className="flex w-full flex-col">
        <div className="mb-6 grid w-full grid-cols-2 gap-3">
          <SkeletonBlock className="h-ui-md w-full rounded-ui-md" />
          <SkeletonBlock className="h-ui-md w-full rounded-ui-md" />
        </div>
        <ul className="flex flex-col">
          {range(REVIEWS_PAGE_SIZE).map((index) => (
            <ReviewCardSkeleton
              key={index}
              lines={BOARD_LINES[index % BOARD_LINES.length]!}
            />
          ))}
        </ul>
      </section>
    </BoardSkeleton>
  );
}
