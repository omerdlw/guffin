import type { CSSProperties, JSX } from "react";
import {
  CHAPTERS_GAP,
  cn,
  CONTAINER_CLASS,
  MOVIE_HERO,
  PAGE_CLASS,
  pageBodyClass,
  PERSON_HERO,
} from "@/design/tokens";
import { DockClear } from "@/design/dock/control";
import { BackdropSkeleton } from "@/design/primitives/backdrop";
import {
  range,
  SkeletonBlock,
  SkeletonText,
} from "@/design/primitives/skeleton";

const SIDES = ["Firstname", "Surname"];

const SPAN = 3.2;
const WHOLE = 5.7;

const CREDITS = ["Born", "From", "Career"];

const LINES = 5;

export function PersonSkeleton(): JSX.Element {
  return (
    <main
      aria-busy="true"
      className={`overflow-x-clip ${PAGE_CLASS}`}
      id="main"
    >
      <DockClear extra="2rem" />
      <span className="sr-only">Loading</span>
      <div className={CONTAINER_CLASS}>
        <BackdropSkeleton size="tall" />
        <div
          aria-hidden="true"
          className={cn(pageBodyClass(true, true), CHAPTERS_GAP)}
        >
          <div className={cn(PERSON_HERO.head, "invisible")}>
            <div
              className="person-marquee"
              data-parted=""
              style={{ "--span": SPAN, "--whole": WHOLE } as CSSProperties}
            >
              <div className="person-portrait">
                <SkeletonBlock className="size-full rounded-[inherit]" />
              </div>
              <div className="person-title">
                <div className="person-name">
                  {SIDES.map((side) => (
                    <span key={side}>{side}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div
            className={cn(
              "grid w-full gap-x-20 gap-y-12",
              MOVIE_HERO.leadSplit,
            )}
          >
            <div className="flex flex-col gap-3">
              {range(LINES).map((index) => (
                <SkeletonBlock
                  className={cn(
                    "h-6 rounded-ui-sm",
                    index === LINES - 1 ? "w-1/2" : "w-full",
                  )}
                  key={index}
                />
              ))}
            </div>
            <div className={MOVIE_HERO.credits}>
              {CREDITS.map((label) => (
                <div className={MOVIE_HERO.credit} key={label}>
                  <SkeletonText
                    className={MOVIE_HERO.creditLabel}
                    text={label}
                  />
                  <SkeletonBlock className="h-4 w-32 justify-self-end rounded-ui-sm" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
