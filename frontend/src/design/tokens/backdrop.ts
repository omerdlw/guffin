import type { CSSProperties } from "react";
import { MASK_KEEP, shade } from "@/design/tokens/colour";
import { cn } from "@/design/tokens/recipe";

export type BackdropSize = "default" | "short" | "tall" | "wide" | "fill";

const FRAME =
  "relative isolate h-80 w-[calc(100%+2rem)] -translate-x-4 overflow-hidden sm:h-96 sm:w-[calc(100%+3rem)] sm:-translate-x-6 lg:h-[clamp(36rem,52vw,44rem)] lg:w-[calc(100%+16rem)] lg:-translate-x-32 xl:h-[clamp(40rem,56vw,48rem)] xl:w-[calc(100%+24rem)] xl:-translate-x-48";

const SIDE_COVER: readonly [number, number][] = [
  [0, 100],
  [1.5, 96],
  [3.5, 87],
  [5.5, 75],
  [8, 59],
  [11, 41],
  [14, 25],
  [17, 11],
  [19, 3],
  [20, 0],
];

const BOTTOM_COVER: readonly [number, number][] = [
  [0, 0],
  [28, 0],
  [38, 3],
  [48, 10],
  [58, 22],
  [68, 42],
  [78, 68],
  [88, 88],
  [95, 98],
  [100, 100],
];

const mirror = (stops: readonly [number, number][]) =>
  stops.map(([at, cover]) => [100 - at, cover] as const).reverse();

const coverStops = (list: readonly (readonly [number, number])[]) =>
  list
    .map(([position, cover]) => `${shade((100 - cover) / 100)} ${position}%`)
    .join(", ");

const SIDES_FADE = `linear-gradient(to right, ${coverStops([...SIDE_COVER, ...mirror(SIDE_COVER.slice(0, -1))])})`;

const EDGE_FADE = [
  SIDES_FADE,
  `linear-gradient(to bottom, ${coverStops(BOTTOM_COVER)})`,
].join(", ");

export const RAISED_EDGE_FADE = [
  SIDES_FADE,
  `linear-gradient(to bottom, ${coverStops(BOTTOM_COVER.map(([at, cover]) => [50 + at / 2, cover] as const))})`,
].join(", ");

const EDGE_MASK: CSSProperties = {
  maskComposite: "intersect",
  maskImage: EDGE_FADE,
  maskRepeat: "no-repeat",
  WebkitMaskComposite: "source-in",
  WebkitMaskImage: EDGE_FADE,
  WebkitMaskRepeat: "no-repeat",
};

const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export const TALL_FADE_FROM = 0.46;

const TALL_FADE_STOPS = 32;

export const tallFade = (y: number): number =>
  1 -
  smootherstep(
    Math.min(1, Math.max(0, (y - TALL_FADE_FROM) / (1 - TALL_FADE_FROM))),
  );

const TALL_FADE = Array.from({ length: TALL_FADE_STOPS + 1 }, (_, index) => {
  const at = TALL_FADE_FROM + ((1 - TALL_FADE_FROM) * index) / TALL_FADE_STOPS;
  return `${shade(Number(tallFade(at).toFixed(3)))} ${(at * 100).toFixed(2)}%`;
}).join(", ");

const TALL_FADE_IMAGE = `linear-gradient(to bottom, ${MASK_KEEP} 0%, ${TALL_FADE})`;

const TALL_MASK: CSSProperties = {
  maskImage: TALL_FADE_IMAGE,
  maskRepeat: "no-repeat",
  WebkitMaskImage: TALL_FADE_IMAGE,
  WebkitMaskRepeat: "no-repeat",
};

export const SIZES: Record<
  BackdropSize,
  { className: string; mask: CSSProperties }
> = {
  default: { className: FRAME, mask: EDGE_MASK },
  fill: {
    className: cn(
      FRAME,
      "absolute inset-0 h-full w-full translate-x-0 sm:h-full sm:w-full sm:translate-x-0 lg:h-full lg:w-full lg:translate-x-0 xl:h-full xl:w-full xl:translate-x-0",
    ),
    mask: EDGE_MASK,
  },
  short: {
    className: cn(FRAME, "h-64 sm:h-72 lg:h-96 xl:h-128"),
    mask: EDGE_MASK,
  },
  tall: {
    className: cn(
      FRAME,
      "left-1/2 h-[max(30rem,calc(100svh-4rem))] w-screen -translate-x-1/2 sm:h-[max(34rem,calc(100svh-4rem))] sm:w-screen sm:-translate-x-1/2 lg:h-[max(36rem,calc(100svh-4rem))] lg:w-screen lg:-translate-x-1/2 xl:h-[max(40rem,calc(100svh-4rem))] xl:w-screen xl:-translate-x-1/2",
    ),
    mask: TALL_MASK,
  },
  wide: {
    className: cn(
      FRAME,
      "left-1/2 h-[max(26rem,66svh)] w-screen -translate-x-1/2 sm:h-[max(26rem,66svh)] sm:w-screen sm:-translate-x-1/2 lg:h-[max(26rem,66svh)] lg:w-screen lg:-translate-x-1/2 xl:h-[max(26rem,66svh)] xl:w-screen xl:-translate-x-1/2",
    ),
    mask: TALL_MASK,
  },
};

export const TALL_FOOT = [0.4, 0.6] as const;

export const TALL_SCRIM = [0.7, 0.24] as const;

export const PREMIERE_SCRIM = [0.7, 0.46] as const;
