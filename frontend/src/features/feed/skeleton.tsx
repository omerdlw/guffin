import type { JSX } from "react";
import {
  range,
  SkeletonLines,
  SkeletonText,
} from "@/design/primitives/skeleton";
import { cn } from "@/design/tokens";
import { FEED_COLUMNS, FEED_FRAME, FEED_PAGE } from "@/features/posts/classes";
import { ComposerSkeleton } from "@/features/posts/composer/inline";
import { PostsSkeleton } from "@/features/posts/skeleton";
import { FEED_SIDE } from "./side";

export function FeedSkeleton(): JSX.Element {
  return (
    <main aria-busy="true" className={FEED_PAGE} id="main">
      <div className={FEED_COLUMNS}>
        <div className={cn(FEED_FRAME, "xl:col-start-2")}>
          <div aria-hidden="true" className="h-14 border-b border-ui-border" />
          <ComposerSkeleton />
          <PostsSkeleton />
        </div>
        <div aria-hidden="true" className={FEED_SIDE}>
          {range(2).map((index) => (
            <div className="flex flex-col gap-4" key={index}>
              <SkeletonText className="text-ui-sm" text="Members to follow" />
              <SkeletonLines
                className="text-ui-md"
                widths={["100%", "86%", "72%"]}
              />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
