import type { JSX } from "react";
import {
  range,
  SkeletonCircle,
  SkeletonLines,
  SkeletonText,
} from "@/design/primitives/skeleton";
import { FEED_COLUMN, FEED_FRAME, FEED_INSET, FEED_PAGE } from "./classes";

const LINES = [
  ["100%", "72%"],
  ["58%"],
  ["100%", "100%", "34%"],
  ["84%"],
] as const;

export function PostSkeleton({ index = 0 }: { index?: number }): JSX.Element {
  return (
    <div aria-hidden="true" className="flex min-w-0 gap-3 py-5">
      <SkeletonCircle size={40} />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <SkeletonText className="text-ui-md" text="A member of Guffin" />
        <SkeletonLines
          className="text-ui-lg"
          widths={LINES[index % LINES.length]!}
        />
        <span className="h-ui-sm" />
      </div>
    </div>
  );
}

export function PostsSkeleton({ count = 6 }: { count?: number }): JSX.Element {
  return (
    <section aria-hidden="true" className={FEED_COLUMN}>
      {range(count).map((index) => (
        <div
          className={`border-t border-ui-border first:border-t-0 ${FEED_INSET}`}
          key={index}
        >
          <PostSkeleton index={index} />
        </div>
      ))}
    </section>
  );
}

export function PostsPageSkeleton(): JSX.Element {
  return (
    <main aria-busy="true" className={FEED_PAGE} id="main">
      <div className={FEED_FRAME}>
        <PostsSkeleton />
      </div>
    </main>
  );
}
