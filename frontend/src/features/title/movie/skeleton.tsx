import type { JSX } from "react";
import { TitleSkeleton } from "@/features/title/shared/page.skeleton";
import { ChapterSkeleton } from "@/features/title/shared/skeleton";
import { PosterStackSkeleton } from "@/features/lists/skeleton";
import {
  range,
  SkeletonCircle,
  SkeletonLines,
} from "@/design/primitives/skeleton";

const MOVIE_FACTS = [
  ["Director", "7.5rem"],
  ["Writers", "9.75rem"],
  ["Released", "8.5rem"],
  ["Language", "3.75rem"],
  ["Budget", "2rem"],
  ["Revenue", "3.75rem"],
  ["Studio", "5rem"],
] as const;

export function MovieSkeleton(): JSX.Element {
  return (
    <TitleSkeleton facts={MOVIE_FACTS}>
      <PopularListsSkeleton />
    </TitleSkeleton>
  );
}

function PopularListsSkeleton(): JSX.Element {
  return (
    <section className="flex w-full flex-col">
      <ChapterSkeleton title="Popular lists" />
      <ul className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
        {range(3).map((index) => (
          <li className="flex min-w-0 flex-col gap-3" key={index}>
            <PosterStackSkeleton />
            <div className="flex min-w-0 flex-col gap-1.5">
              <SkeletonLines className="text-title" widths={["12rem"]} />
              <span className="flex min-w-0 items-center gap-2 text-ui-md">
                <SkeletonCircle size={16} />
                <SkeletonLines widths={["8rem"]} />
              </span>
            </div>
            <SkeletonLines className="text-ui-md" widths={["100%", "60%"]} />
            <SkeletonLines className="text-ui-sm" widths={["5rem"]} />
          </li>
        ))}
      </ul>
    </section>
  );
}
