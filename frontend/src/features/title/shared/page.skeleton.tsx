import type { ComponentProps, JSX, ReactNode } from "react";
import { DigestSkeleton } from "./reviews.skeleton";
import {
  DetailFrameSkeleton,
  HeroHeadSkeleton,
  LeadSkeleton,
  PeopleSkeleton,
  PostersSkeleton,
  ScreenSkeleton,
} from "./skeleton";

/** A film's or a series' page before it is there. */
export function TitleSkeleton({
  children,
  facts,
  under,
}: {
  /** What stands between the reviews and where to go next. */
  children?: ReactNode;
  facts: ComponentProps<typeof LeadSkeleton>["facts"];
  /** What follows the lead, under the header. */
  under?: ReactNode;
}): JSX.Element {
  return (
    <DetailFrameSkeleton
      after={
        <>
          <DigestSkeleton />
          {children}
          <PostersSkeleton title="Watch next" />
        </>
      }
      className="movie-page"
      header={
        <>
          <HeroHeadSkeleton />
          <LeadSkeleton facts={facts} />
          {under}
        </>
      }
      hero
      main={
        <>
          <PeopleSkeleton />
          <ScreenSkeleton />
        </>
      }
      tall
    />
  );
}
