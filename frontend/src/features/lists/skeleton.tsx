import type { JSX } from "react";
import {
  range,
  SKELETON,
  SkeletonBlock,
  SkeletonText,
} from "@/design/primitives/skeleton";
import { ACCOUNT_SHELF } from "@/design/tokens";
import { BACK_ICON_GHOST } from "@/features/account/classes";
import { ToolbarSkeleton } from "@/features/library/skeleton";
import { PosterTileSkeleton } from "@/features/account/skeleton";
import { POSTER_STACK_SLOTS } from "./classes";

export function PosterStackSkeleton(): JSX.Element {
  return (
    <div className="flex w-full rounded-ui-md">
      {range(POSTER_STACK_SLOTS).map((slot) => (
        <div
          className={`${SKELETON} relative aspect-2/3 w-[28%] shrink-0 rounded-ui-md not-first:ml-[-10%]`}
          key={slot}
          style={{ zIndex: POSTER_STACK_SLOTS - slot }}
        >
          <span className="absolute inset-0 rounded-[inherit] ring-1 ring-ui-border ring-inset" />
        </div>
      ))}
    </div>
  );
}

function ListCardSkeleton(): JSX.Element {
  return (
    <li className="flex min-w-0 flex-col gap-3">
      <PosterStackSkeleton />
      <div className="flex min-w-0 flex-col gap-1">
        <SkeletonText
          as="h3"
          className="truncate text-ui-lg font-semibold"
          text="A list of films"
        />
        <SkeletonText
          as="p"
          className="text-ui-sm tabular-nums"
          text="10 films · Jan 1"
        />
      </div>
    </li>
  );
}

export function ListsGridSkeleton({ count }: { count: number }): JSX.Element {
  return (
    <ul className="grid grid-cols-1 gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
      {range(count).map((index) => (
        <ListCardSkeleton key={index} />
      ))}
    </ul>
  );
}

export function AccountListsSkeleton(): JSX.Element {
  return (
    <section aria-hidden="true" className="flex flex-col gap-8">
      <ToolbarSkeleton fields={1} />
      <div className="flex flex-col gap-8">
        <ListsGridSkeleton count={3} />
      </div>
    </section>
  );
}

const LIST_ENTRIES = 12;

export function ListDetailSkeleton(): JSX.Element {
  return (
    <section aria-hidden="true" className="flex flex-col gap-14">
      <header className="flex flex-col gap-5">
        <span className="inline-flex w-fit items-center gap-1 text-ui-sm font-medium">
          <SkeletonBlock className={`${BACK_ICON_GHOST} rounded-full`} />
          <SkeletonText text="All lists" />
        </span>
        <div className="flex min-w-0 flex-col gap-3">
          <SkeletonText
            as="h2"
            className="text-heading"
            text="A list of films"
          />
        </div>
      </header>
      <div className="flex flex-col gap-8">
        <ToolbarSkeleton fields={3} />
        <div className="flex flex-col gap-8">
          <ol className={ACCOUNT_SHELF}>
            {range(LIST_ENTRIES).map((index) => (
              <li className="flex min-w-0 flex-col gap-2" key={index}>
                <PosterTileSkeleton />
              </li>
            ))}
          </ol>
        </div>
      </div>
      <section className="flex flex-col gap-5">
        <SkeletonText
          as="h3"
          className="text-ui-lg font-semibold"
          text="Comments 0"
        />
        <SkeletonText
          as="p"
          className="py-8 text-center text-ui-md"
          text="No comments yet"
        />
      </section>
    </section>
  );
}
