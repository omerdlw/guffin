import { MASK_KEEP, shade } from "@/design/tokens";
export const HOME = {
  reel: "min-h-svh pt-[clamp(4.5rem,12svh,7rem)] pb-[calc(8.625rem+clamp(1rem,3svh,2rem))]",
  reelCopy: "max-w-xl",
  reelMark:
    "flex min-h-[clamp(6.5rem,22svh,15rem)] flex-col items-start justify-end",
  reelLogo:
    "aspect-(--logo-aspect) w-[min(100%,32rem,calc(clamp(4.5rem,15svh,11rem)*var(--logo-aspect)))]",
  reelGap: "mt-[clamp(1rem,3.5svh,2rem)]",
  reelTitleGap: "mt-[clamp(0.75rem,2svh,1.25rem)]",
  reelFacts:
    "flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-ui-md font-medium text-ui-foreground/80 tabular-nums sm:text-ui-lg",
  reelTitle:
    "line-clamp-2 text-display-sm font-semibold text-balance wrap-anywhere text-ui-foreground",
  reelLogline:
    "mt-[clamp(0.75rem,2svh,1.25rem)] line-clamp-3 min-h-[3lh] max-w-measure-narrow font-sans text-ui-lg font-normal text-pretty text-ui-foreground/80 sm:line-clamp-2 sm:min-h-[2lh] sm:text-title",
  reelGrid:
    "lg:grid-cols-[minmax(0,1fr)_25rem] xl:grid-cols-[minmax(0,1fr)_30rem]",
  reelProgramme: "hidden min-w-0 items-center gap-4 lg:flex",
  reelPicks: "flex min-w-0 flex-1 gap-2.5",
  reelPick:
    "relative block aspect-2/3 w-full cursor-pointer overflow-hidden rounded-ui-sm bg-ui-overlay opacity-55 hover:opacity-100 data-active:opacity-100",
  reelPickTrack:
    "absolute inset-x-0 top-full mt-2.5 block h-0.5 overflow-hidden rounded-full bg-ui-foreground/20",
  reelSegments: "flex items-center gap-3 lg:hidden",
  reelSegment:
    "flex min-h-11 flex-1 cursor-pointer items-center justify-center",
  reelSegmentTrack:
    "relative block h-0.5 w-full overflow-hidden rounded-full bg-ui-foreground/20",
  reelLogoGhost: "h-[clamp(4.5rem,15svh,8rem)] w-[calc(100%/1.618)]",
  trailers:
    "grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]",
  trailerEntry:
    "group flex min-h-11 w-full cursor-pointer items-center gap-4 text-left",
  chapters: "mt-16 flex w-full flex-col gap-24 sm:mt-24 sm:gap-32",
  act: "flex w-full flex-col gap-24 empty:hidden sm:gap-32",
  chapterHead: "relative z-10 mb-6 flex flex-col gap-4 sm:mb-8",
  chapterBlurb:
    "max-w-measure-narrow text-ui-lg text-pretty text-ui-foreground-muted",
  manifesto: "lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]",
  wall: "h-96 sm:h-120 lg:h-144",
  diaryRow:
    "grid-cols-[2.75rem_2.5rem_minmax(0,1fr)] sm:grid-cols-[3.25rem_3rem_minmax(0,1fr)]",
  canonGrid: "lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]",
  reviews:
    "grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-12 lg:gap-y-12",
  review:
    "row-span-3 grid min-w-0 grid-rows-subgrid gap-y-4 border-t border-ui-border pt-6",
  reviewsOnPhone: 4,
  rankRow: "grid-cols-[1.75rem_2.5rem_minmax(0,1fr)_auto]",
  fanPoster: "w-18 sm:w-26 lg:w-32",
  fanTilt: [
    "-rotate-6 translate-y-6",
    "-rotate-3 translate-y-1.5",
    "",
    "rotate-3 translate-y-1.5",
    "rotate-6 translate-y-6",
  ],
  watchActionsGhost: "w-72",
} as const;

const REEL_MASK_IMAGE = [
  `linear-gradient(to bottom, ${MASK_KEEP} 0%, ${MASK_KEEP} 58%, ${shade(0.55)} 80%, transparent 100%)`,
  `linear-gradient(to right, ${shade(0.35)} 0%, ${MASK_KEEP} 52%, ${MASK_KEEP} 100%)`,
].join(", ");

export const REEL_MASK = {
  maskComposite: "intersect",
  maskImage: REEL_MASK_IMAGE,
  maskRepeat: "no-repeat",
  WebkitMaskComposite: "source-in",
  WebkitMaskImage: REEL_MASK_IMAGE,
  WebkitMaskRepeat: "no-repeat",
} as const;

export const REEL_BLEED =
  "pointer-events-none absolute top-0 left-1/2 w-screen -translate-x-1/2";

export const POSTER_SIZES =
  "(min-width: 1024px) 18vw, (min-width: 768px) 22vw, 30vw";

export const WIDE_SIZES =
  "(min-width: 1024px) 30vw, (min-width: 768px) 46vw, 80vw";

export const TEXT_LINK_CLASS = "link-draw";

export const CAPTION_CLASS =
  "flex min-h-5 min-w-0 items-center gap-1.5 text-ui-sm font-medium text-ui-foreground-muted tabular-nums";
