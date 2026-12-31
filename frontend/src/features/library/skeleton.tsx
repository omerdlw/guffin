import type { JSX } from "react";
import { ACCOUNT_SHELF, cn } from "@/design/tokens";
import { LIBRARY_PAGE_SIZE } from "@guffin/shared/features/library/model";
import { range, SkeletonBlock } from "@/design/primitives/skeleton";
import { PosterTileSkeleton, PagerSkeleton } from "@/features/account/skeleton";
import { fieldWidth, searchWidth } from "./toolbar";

export function ToolbarSkeleton({ fields }: { fields: number }): JSX.Element {
  const single = fields === 1;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SkeletonBlock
        className={cn("h-ui-md min-w-0 rounded-ui-md", searchWidth(single))}
      />
      {range(fields).map((field) => (
        <SkeletonBlock
          className={cn("h-ui-md rounded-ui-md", fieldWidth(single))}
          key={field}
        />
      ))}
    </div>
  );
}

export function LibrarySkeleton(): JSX.Element {
  return (
    <section aria-hidden="true" className="flex flex-col gap-8">
      <ToolbarSkeleton fields={3} />
      <div className="flex flex-col gap-8">
        <ul className={ACCOUNT_SHELF}>
          {range(LIBRARY_PAGE_SIZE).map((index) => (
            <li className="min-w-0" key={index}>
              <PosterTileSkeleton />
            </li>
          ))}
        </ul>
        <PagerSkeleton />
      </div>
    </section>
  );
}
