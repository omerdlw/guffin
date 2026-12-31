const RHYTHM_GAP = "gap-10 sm:gap-12 lg:gap-16";
const RHYTHM_GAP_Y = "gap-y-10 sm:gap-y-12 lg:gap-y-16";
const STACK_CLASS = `flex w-full flex-col ${RHYTHM_GAP}`;

export const PAGE_CLASS = "min-h-screen pb-32";
const CONTAINER_FRAME =
  "relative z-10 mx-auto flex w-full flex-col px-4 [overflow-anchor:none] sm:px-6 lg:px-8";
export const CONTAINER_CLASS = `${CONTAINER_FRAME} max-w-6xl`;
export const FILM_CONTAINER_CLASS = `${CONTAINER_FRAME} max-w-5xl`;

const OVERLAP = "-mt-32 sm:-mt-48 lg:-mt-64 xl:-mt-72";

const TALL_OVERLAP =
  "-mt-[max(30rem,calc(100svh-4rem))] sm:-mt-[max(34rem,calc(100svh-4rem))] lg:-mt-[max(36rem,calc(100svh-4rem))] xl:-mt-[max(40rem,calc(100svh-4rem))]";

const SHORT_OVERLAP = "-mt-48 lg:-mt-64";

type HeroSize = "default" | "short" | "tall";

const overlapClass = (hasBackdrop: boolean, size: HeroSize) =>
  hasBackdrop
    ? size === "tall"
      ? TALL_OVERLAP
      : size === "short"
        ? SHORT_OVERLAP
        : OVERLAP
    : "pt-6 sm:pt-8 lg:pt-10";

export const COLUMNS_CLASS = `grid w-full grid-cols-1 items-start ${RHYTHM_GAP_Y}`;

export const pageBodyClass = (
  hasBackdrop: boolean,
  tall: boolean | "short" = false,
) =>
  `relative flex w-full flex-col ${RHYTHM_GAP} ${overlapClass(
    hasBackdrop,
    tall === "short" ? "short" : tall ? "tall" : "default",
  )}`;

export const CHAPTERS_GAP = "gap-20 sm:gap-24 lg:gap-32";

export const BLEED_CLASS = "relative left-1/2 w-screen -translate-x-1/2";

export const HEADER_CLASS = "relative flex w-full min-w-0 flex-col";
export const HERO_HEADER_CLASS =
  "relative flex w-full min-w-0 flex-col items-center text-center";
export const MAIN_COLUMN_CLASS = `${STACK_CLASS} min-w-0`;
export const VIEW_CLASS = STACK_CLASS;

const HEADLINE_SIZES = [
  "text-display-xl",
  "text-display-lg",
  "text-display-md",
  "text-display-sm",
] as const;
const HEADLINE_FACE = "font-zuume uppercase";

const HEADLINE_BOX =
  "relative top-[calc(-0.14em-round(-0.14em,1px))] mt-[round(-0.14em,1px)] mb-[round(-0.16em,1px)] max-w-full";

const headline = (size: string) =>
  `${HEADLINE_BOX} ${HEADLINE_FACE} ${size} text-balance wrap-anywhere`;

export const CHAPTER_TITLE = `${headline("text-display-sm")} text-ui-foreground`;

export const BAND_TITLE = `${headline("text-display-md")} text-ui-foreground`;

type Limits = readonly [number, number, number];

export const HEADLINE_CLASS = headline(HEADLINE_SIZES[0]);

export const HEADLINE_LINE = `${HEADLINE_BOX} ${HEADLINE_FACE} block text-display-md`;

export function headlineClass(text: string, limits: Limits): string {
  const length = text.trim().length;
  const step = limits.findIndex((limit) => length <= limit);
  return headline(HEADLINE_SIZES.at(step)!);
}

const MARQUEE_SIZE =
  "text-[clamp(96px,calc((100vw-2rem)/4.236),192px)] leading-none font-bold sm:text-[clamp(96px,calc((100vw-3rem)/4.236),192px)] lg:text-[192px]";

export function marqueeClass(text: string, limits: Limits): string {
  if (text.trim().length > limits[0])
    return headlineClass(text, [limits[1], limits[2], Infinity]);
  return headline(MARQUEE_SIZE);
}

const PERSON_NAME_LIMITS = [0, 26, 37] as const;

export const personNameClass = (name: string): string =>
  headlineClass(name, PERSON_NAME_LIMITS);

export const PROSE_CLASS = "max-w-measure text-left text-reading text-pretty";
