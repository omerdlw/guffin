export const BACK = 0.618;
const GOLDEN = 0.618;

export interface Pace {
  exit: number;
  enter: number;
  land: number;
  air: number;
  rewind: number;
  home: number;
  standBack: number;
  airBack: number;
}

function pace(exit: number, enter: number): Pace {
  const land = enter / 2;
  const back = Math.round((exit + enter) * BACK);
  const rewind = Math.round(back * GOLDEN);
  return {
    exit,
    enter,
    land,
    air: exit + land,
    rewind,
    home: back - rewind,
    standBack: (enter - land) * BACK,
    airBack: (exit + land) * BACK,
  };
}

export const PASSAGES = {
  swap: pace(382, 1000),
  plain: pace(1000, 2618),
  logo: pace(1000, 3236),
  reel: pace(1000, 2618),
  person: pace(1000, 4236),
  scene: pace(1000, 4600),
} as const;

type Bezier = readonly [number, number, number, number];

export const PAGE_FADE_MS = 1000;
export const PAGE_EASE = "cubic-bezier(0.4, 0, 0.6, 1)";
export const SCENE_PAGES = ["feature", "serial", "detail", "person"]
  .map((scope) => `[data-choreo="${scope}"]`)
  .join(", ");

export const mirrored = ([x1, y1, x2, y2]: Bezier) =>
  [1 - x2, 1 - y2, 1 - x1, 1 - y1] as const;

export const cssCurve = (curve: Bezier): string =>
  `cubic-bezier(${curve.map((at) => Math.round(at * 1000) / 1000).join(", ")})`;
