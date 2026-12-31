import type { JSX, ReactNode } from "react";
import {
  CHAPTER_TITLE,
  cn,
  CONTAINER_CLASS,
  HEADLINE_CLASS,
  HEADLINE_LINE,
  LABEL,
  MOVIE_HERO,
  PAGE_CLASS,
} from "@/design/tokens";
import { HOME } from "./classes";
import { useAuth } from "@/features/auth/provider";
import {
  CANON_LIMIT,
  type ChapterKey,
  CHAPTERS,
  FAN_LIMIT,
  FEATURE_LIMIT,
  LIST_LIMIT,
  MEMBER_LIMIT,
  REVIEW_LIMIT,
  WALL_COLUMNS,
  WALL_LIMIT,
  WATCH_LIMIT,
} from "@guffin/shared/features/home/model";
import { CAPTION_CLASS, REEL_BLEED, REEL_MASK } from "./classes";
import { DockClear } from "@/design/dock/control";
import { PosterStackSkeleton } from "@/features/lists/skeleton";
import {
  SkeletonBlock,
  SkeletonButton,
  SkeletonText,
} from "@/design/primitives/skeleton";
import { RailSkeleton } from "@/design/primitives/rail";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

function Bar({
  className,
  width,
}: {
  className?: string;
  width: string;
}): JSX.Element {
  return (
    <span className={cn("flex h-lh min-w-0 items-center", className)}>
      <SkeletonBlock
        className="h-[0.62em] max-w-full rounded-full"
        style={{ width }}
      />
    </span>
  );
}

function Lines({
  className,
  phone,
  widths,
}: {
  className?: string;
  phone?: readonly string[];
  widths: readonly string[];
}): JSX.Element {
  return (
    <div aria-hidden="true" className={className}>
      {widths.map((width, index) => (
        <Bar
          className={phone ? "max-sm:hidden" : undefined}
          key={index}
          width={width}
        />
      ))}
      {phone?.map((width, index) => (
        <Bar className="sm:hidden" key={`phone-${index}`} width={width} />
      ))}
    </div>
  );
}

function Circle({ size }: { size: number }): JSX.Element {
  return (
    <SkeletonBlock
      className="shrink-0 rounded-full"
      style={{ height: size, width: size }}
    />
  );
}

function Heading({
  actions,
  chapter,
  member,
  title,
}: {
  actions?: ReactNode;
  chapter: ChapterKey;
  member: boolean;
  title?: string;
}): JSX.Element {
  const entry = CHAPTERS[chapter];
  const blurb = member ? null : (
    <SkeletonText
      as="p"
      className="max-w-measure-narrow text-ui-lg text-pretty"
      text={entry.text}
    />
  );
  return (
    <div className={HOME.chapterHead}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <SkeletonText
          as="h2"
          className={CHAPTER_TITLE}
          text={title ?? entry.title}
        />
        {actions ? <div className="max-w-full min-w-0">{actions}</div> : null}
      </div>
      {blurb}
    </div>
  );
}

function ActionsGhost(): JSX.Element {
  return (
    <SkeletonBlock
      className={`h-ui-md ${HOME.watchActionsGhost} rounded-ui-md`}
    />
  );
}

function Poster({
  caption,
  radius = "rounded-ui-md",
}: {
  caption?: ReactNode;
  radius?: string;
}): JSX.Element {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5">
      <SkeletonBlock className={cn("aspect-2/3 w-full", radius)} />
      {caption}
    </div>
  );
}

function FaceStack(): JSX.Element {
  return (
    <span className="flex shrink-0">
      {range(3).map((index) => (
        <span className="not-first:-ml-1" key={index}>
          <Circle size={16} />
        </span>
      ))}
    </span>
  );
}

function Opening({ member }: { member: boolean }): JSX.Element {
  return (
    <div className={cn(HOME.reel, "relative flex flex-col justify-end")}>
      <div aria-hidden="true" className={cn(REEL_BLEED, "-bottom-24")}>
        <SkeletonBlock
          className="absolute inset-0 rounded-none"
          style={REEL_MASK}
        />
      </div>
      <div
        className={`relative z-10 grid w-full grid-cols-1 items-end gap-x-16 ${HOME.reelGrid}`}
      >
        <div className="min-w-0">
          <div className={`flex ${HOME.reelCopy} flex-col`}>
            <div className={HOME.reelMark}>
              <SkeletonText className={LABEL} text="Trending · No. 1" />
              <SkeletonBlock
                className={`mt-5 rounded-ui-md ${HOME.reelLogoGhost}`}
              />
            </div>
            <div className={cn(HOME.reelFacts, HOME.reelGap)}>
              <Bar width="2.5rem" />
              <Bar width="9rem" />
              <Bar width="3.5rem" />
            </div>
            <Lines
              className={HOME.reelLogline}
              phone={["100%", "100%", "70%"]}
              widths={["100%", "78%"]}
            />
            <div
              className={cn(HOME.reelGap, "flex flex-wrap items-center gap-3")}
            >
              <SkeletonButton label="Open film" size="lg" />
              {member ? (
                <SkeletonButton label="Your library" size="lg" />
              ) : (
                <SkeletonButton label="Build your library" size="lg" />
              )}
            </div>
          </div>
          <div className={cn(HOME.reelSegments, HOME.reelGap)}>
            <span className="flex flex-1 gap-1.5">
              {range(FEATURE_LIMIT).map((index) => (
                <span className={HOME.reelSegment} key={index}>
                  <SkeletonBlock className="block h-0.5 w-full rounded-full" />
                </span>
              ))}
            </span>
            <span className="size-11 shrink-0" />
          </div>
        </div>
        <div className={HOME.reelProgramme}>
          <span className="size-ui-md shrink-0" />
          <ol className={HOME.reelPicks}>
            {range(FEATURE_LIMIT).map((index) => (
              <li className="relative min-w-0 flex-1" key={index}>
                <SkeletonBlock className="aspect-2/3 w-full rounded-ui-sm" />
                <SkeletonBlock className="absolute inset-x-0 top-full mt-2.5 h-0.5 rounded-full" />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

function ForYou({ member }: { member: boolean }): JSX.Element {
  return (
    <section className="flex w-full flex-col">
      <Heading
        actions={member ? <ActionsGhost /> : null}
        chapter="live"
        member={member}
        title={member ? "For you" : undefined}
      />
      <RailSkeleton count={5} item="shelf" />
    </section>
  );
}

function Trailers({ member }: { member: boolean }): JSX.Element {
  return (
    <section className="flex w-full flex-col">
      <Heading chapter="watch" member={member} title="Latest trailers" />
      <div className={HOME.trailers}>
        <SkeletonBlock className="aspect-video w-full rounded-ui-md" />
        <ul className="flex flex-col gap-2">
          {range(4).map((index) => (
            <li className="flex min-h-11 items-center gap-4" key={index}>
              <SkeletonBlock className="aspect-video w-28 shrink-0 rounded-ui-sm" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Bar className="text-ui-md" width="9rem" />
                <Bar className="text-ui-sm" width="6rem" />
                <Bar className="text-ui-sm" width="2.5rem" />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Manifesto(): JSX.Element {
  return (
    <section
      className={`grid w-full grid-cols-1 items-center gap-x-16 gap-y-12 ${HOME.manifesto}`}
    >
      <div className="flex min-w-0 flex-col items-start gap-8">
        <SkeletonText
          as="p"
          className={LABEL}
          text="Films and series, together"
        />
        <h2 className={cn(HEADLINE_LINE, "text-balance")}>
          <SkeletonText className="block" text="Everything you’ve watched." />
          <SkeletonText
            className="block"
            text="Everything you’ll watch next."
          />
        </h2>
        <SkeletonText
          as="p"
          className="max-w-measure-narrow text-ui-lg text-pretty sm:text-reading"
          text="Keep the films and series you’ve seen, the ones you want to see and what you thought of them, all on one profile. See what your friends are watching and find your next favourite."
        />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <SkeletonButton label="Build your library · it’s free" size="lg" />
        </div>
        <div className="mt-3 w-full border-t border-ui-border pt-8">
          <div className="flex items-stretch divide-x divide-ui-border">
            {["Members", "Public lists"].map((label) => (
              <div
                className="flex flex-col gap-1 px-5 first:pl-0 sm:px-7"
                key={label}
              >
                <SkeletonText className={MOVIE_HERO.scoreValue} text="1.2K" />
                <SkeletonText className={MOVIE_HERO.scoreLabel} text={label} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div
        className={`${HOME.wall} relative min-w-0 overflow-hidden mask-y-from-80%`}
      >
        <div className="absolute inset-0 grid grid-cols-4 gap-3">
          {range(WALL_COLUMNS).map((column) => (
            <div
              className="flex min-w-0 flex-col gap-3 self-center even:-translate-y-[9%] odd:translate-y-[9%]"
              key={column}
            >
              {range(WALL_LIMIT / WALL_COLUMNS).map((index) => (
                <SkeletonBlock
                  className="aspect-2/3 w-full shrink-0 rounded-ui-md"
                  key={index}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Watch({ member }: { member: boolean }): JSX.Element {
  return (
    <section className="flex w-full flex-col">
      <Heading
        actions={<ActionsGhost />}
        chapter="watch"
        member={member}
        title="What to watch next"
      />
      <ul className="grid grid-cols-3 gap-3 sm:gap-4 lg:grid-cols-6">
        {range(WATCH_LIMIT).map((index) => (
          <li key={index}>
            <Poster
              caption={
                <span className={CAPTION_CLASS}>
                  <FaceStack />
                  <Bar width="1.5rem" />
                  <Bar className="ml-auto shrink-0" width="1.6rem" />
                </span>
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Reviews({ member }: { member: boolean }): JSX.Element {
  return (
    <section className="flex w-full flex-col">
      <Heading chapter="review" member={member} />
      <ul className={HOME.reviews}>
        {range(REVIEW_LIMIT).map((index) => (
          <li
            className={cn(
              HOME.review,
              index >= HOME.reviewsOnPhone && "max-sm:hidden",
            )}
            key={index}
          >
            <div className="flex min-w-0 items-center gap-4">
              <div className="w-12 shrink-0">
                <Poster radius="rounded-ui-xs" />
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Bar className="text-ui-lg" width="9rem" />
                <Bar className="text-ui-sm" width="5rem" />
              </div>
            </div>
            <Lines
              className="text-reading"
              widths={["100%", "100%", "100%", "56%"]}
            />
            <div className="flex min-h-11 items-center gap-2 text-ui-md">
              <Circle size={24} />
              <Bar width="6rem" />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Canon({ member }: { member: boolean }): JSX.Element {
  return (
    <section className="flex w-full flex-col">
      <Heading chapter="rate" member={member} />
      <div
        className={`grid grid-cols-1 items-stretch gap-x-12 gap-y-10 ${HOME.canonGrid}`}
      >
        <div className="flex min-w-0 items-end gap-6 sm:gap-8">
          <div className="w-36 shrink-0 sm:w-56 lg:w-[18.625rem]">
            <Poster />
          </div>
          <div className="flex min-w-0 flex-col items-start gap-3">
            <SkeletonText className={LABEL} text="No. 1 with members" />
            <Bar className="text-figure" width="12rem" />
            <Bar className="text-ui-sm" width="7rem" />
            <SkeletonText
              className="mt-3 font-zuume text-display-md tabular-nums"
              text="4.50"
            />
          </div>
        </div>
        <ol className="grid auto-rows-fr divide-y divide-ui-border border-y border-ui-border">
          {range(CANON_LIMIT - 1).map((index) => (
            <li
              className={`grid ${HOME.rankRow} items-center gap-x-4 py-3.5`}
              key={index}
            >
              <SkeletonText
                className="text-right font-zuume text-figure tabular-nums"
                text={String(index + 2)}
              />
              <Poster radius="rounded-ui-xs" />
              <div className="flex min-w-0 flex-col gap-1">
                <Bar className="text-ui-lg" width="9.5rem" />
                <Bar className="text-ui-sm" width="5rem" />
              </div>
              <span className="flex items-center gap-1.5">
                <SkeletonText
                  className="font-zuume text-figure tabular-nums"
                  text="4.50"
                />
                <Circle size={14} />
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Lists({ member }: { member: boolean }): JSX.Element {
  return (
    <section className="flex w-full flex-col gap-14">
      <div className="flex flex-col">
        <Heading chapter="lists" member={member} />
        <ul className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {range(LIST_LIMIT).map((index) => (
            <li className="flex min-w-0 flex-col gap-4" key={index}>
              <PosterStackSkeleton />
              <div className="flex min-w-0 flex-col gap-1.5">
                <Bar className="text-title" width="70%" />
                <Lines className="text-ui-md" widths={["82%"]} />
              </div>
              <div className="flex min-w-0 items-center gap-x-4 text-ui-md">
                <span className="flex min-w-0 items-center gap-2">
                  <Circle size={20} />
                  <Bar width="5.5rem" />
                </span>
                <Bar className="shrink-0" width="3.25rem" />
                <Bar className="shrink-0" width="1.75rem" />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <Members member={member} />
    </section>
  );
}

function Members({ member }: { member: boolean }): JSX.Element {
  return (
    <div className="flex flex-col gap-8">
      <SkeletonText
        as="h3"
        className="text-title"
        text={member ? "People you may know" : "Reviewers to follow"}
      />
      <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-6">
        {range(MEMBER_LIMIT).map((index) => (
          <li
            className="flex min-w-0 flex-col items-center gap-3 text-center"
            key={index}
          >
            <Circle size={72} />
            <div className="flex w-full min-w-0 flex-col items-center gap-0.5">
              <Bar className="text-ui-lg font-semibold" width="6.5rem" />
              <Bar className="text-ui-sm" width="8rem" />
            </div>
            <div className="mt-auto">
              <SkeletonButton label="Follow" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Join(): JSX.Element {
  return (
    <section className="flex w-full flex-col items-center text-center">
      <div className="mb-22 flex items-start justify-center gap-2 sm:gap-3">
        {range(FAN_LIMIT).map((index) => (
          <div className={HOME.fanPoster} key={index}>
            <span className={cn("block", HOME.fanTilt[index])}>
              <Poster />
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-col items-center gap-8">
        <SkeletonText as="p" className={LABEL} text="Roll credits" />
        <SkeletonText
          as="h2"
          className={HEADLINE_CLASS}
          text="Start your library tonight"
        />
        <SkeletonText
          as="p"
          className="max-w-measure-narrow text-ui-lg text-pretty sm:text-reading"
          text="Join 1,000 members who keep track of what they watch. It’s free, and your first title takes a minute to add."
        />
        <div className="mt-2">
          <SkeletonButton label="Create your account" size="lg" />
        </div>
      </div>
    </section>
  );
}

export function HomeSkeleton(): JSX.Element {
  const auth = useAuth();
  const member = auth.isAuthenticated;

  return (
    <main
      aria-busy="true"
      className={`overflow-x-clip ${PAGE_CLASS}`}
      id="main"
    >
      <DockClear extra="2rem" />
      <span className="sr-only">Loading</span>
      <div className={CONTAINER_CLASS}>
        <Opening member={member} />
        <div className={HOME.chapters}>
          <div className={HOME.act}>
            {member ? null : <Manifesto />}
            <ForYou member={member} />
          </div>
          <div className={HOME.act}>
            <Trailers member={member} />
            <Watch member={member} />
          </div>
          <Canon member={member} />
          <div className={HOME.act}>
            <Reviews member={member} />
            <Lists member={member} />
          </div>
          {member ? null : <Join />}
        </div>
      </div>
    </main>
  );
}
