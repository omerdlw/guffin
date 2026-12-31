import type { CSSProperties, JSX, ReactNode } from "react";
import {
  BLEED_CLASS,
  CHAPTER_TITLE,
  CHAPTERS_GAP,
  cn,
  COLUMNS_CLASS,
  CONTAINER_CLASS,
  HEADER_CLASS,
  HERO_HEADER_CLASS,
  MAIN_COLUMN_CLASS,
  MOVIE_HERO,
  PAGE_CLASS,
  pageBodyClass,
} from "@/design/tokens";
import { CAST, CAST_SEATS } from "@/features/detail/page.model";
import { BackdropSkeleton } from "@/design/primitives/backdrop";
import { DockClear } from "@/design/dock/control";
import {
  SkeletonBlock,
  SkeletonButton,
  SkeletonLines,
  SkeletonText,
} from "@/design/primitives/skeleton";
import { RailSkeleton } from "@/design/primitives/rail";

export function DetailFrameSkeleton({
  after,
  backdrop = true,
  className,
  header,
  hero = false,
  main,
  tall = false,
}: {
  after?: ReactNode;
  backdrop?: boolean;
  className: string;
  header: ReactNode;
  hero?: boolean;
  main: ReactNode;
  tall?: boolean;
}): JSX.Element {
  return (
    <main
      aria-busy="true"
      className={`${className} overflow-x-clip ${PAGE_CLASS}`}
      id="main"
    >
      <DockClear extra="2rem" />
      <span className="sr-only">Loading</span>
      <div className={CONTAINER_CLASS}>
        {backdrop ? (
          <BackdropSkeleton size={tall ? "tall" : "default"} />
        ) : null}
        <div className={cn(pageBodyClass(backdrop, tall), CHAPTERS_GAP)}>
          <div className={cn(COLUMNS_CLASS, CHAPTERS_GAP)}>
            <header className={hero ? HERO_HEADER_CLASS : HEADER_CLASS}>
              {header}
            </header>
            <div className={cn(MAIN_COLUMN_CLASS, CHAPTERS_GAP)}>{main}</div>
          </div>
          {after}
        </div>
      </div>
    </main>
  );
}

export function HeroHeadSkeleton(): JSX.Element {
  return <div aria-hidden="true" className={MOVIE_HERO.head} />;
}

const SYNOPSIS = ["100%", "96%", "100%", "92%", "56%"];

export function LeadSkeleton({
  facts,
}: {
  facts: readonly (readonly [label: string, value: string])[];
}): JSX.Element {
  return (
    <div aria-hidden="true" className={MOVIE_HERO.lead}>
      <SkeletonLines className={MOVIE_HERO.synopsis} widths={SYNOPSIS} />
      <div className={MOVIE_HERO.factGrid}>
        {facts.map(([label, value]) => (
          <div className={MOVIE_HERO.factCell} key={label}>
            <SkeletonText className={MOVIE_HERO.creditLabel} text={label} />
            <SkeletonBlock
              className="h-5 rounded-full"
              style={{ width: value }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChapterSkeleton({ title }: { title: string }): JSX.Element {
  return (
    <div aria-hidden="true" className="mb-6 sm:mb-8">
      <SkeletonText as="h2" className={CHAPTER_TITLE} text={title} />
    </div>
  );
}

export function PeopleSkeleton(): JSX.Element {
  return (
    <section className={CAST.section}>
      <div className="flex flex-col gap-3">
        <div className={CAST.stack}>
          {CAST_SEATS.map((seat, index) => (
            <div
              className={CAST.seat}
              data-lead={index === 0 ? "" : undefined}
              key={index}
              style={{ "--grow": "2.86", order: seat.order } as CSSProperties}
            >
              <SkeletonBlock className={cn(CAST.holder, "rounded-shell")} />
            </div>
          ))}
        </div>
        <div className={CAST.foot}>
          <div className={CAST.roll}>
            <SkeletonLines
              className="flex w-full flex-col gap-1 sm:hidden *:justify-center"
              widths={["100%", "60%"]}
            />
            <SkeletonLines
              className="w-full max-sm:hidden *:justify-center"
              widths={["24rem"]}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export function ScreenSkeleton(): JSX.Element {
  return (
    <section aria-hidden="true" className={cn(BLEED_CLASS, "flex flex-col")}>
      <div className="h-[max(26rem,min(56.25vw,90svh))]" />
      <div className={cn(CONTAINER_CLASS, "-mt-28 sm:-mt-40")}>
        <ChapterSkeleton title="Stills 64" />
        <div className="mb-4 flex">
          <SkeletonButton label="Stills       Videos       Posters" />
        </div>
        <RailSkeleton count={4} item="still" />
      </div>
    </section>
  );
}

export function PostersSkeleton({ title }: { title: string }): JSX.Element {
  return (
    <section className="flex w-full flex-col">
      <ChapterSkeleton title={title} />
      <RailSkeleton count={7} />
    </section>
  );
}
