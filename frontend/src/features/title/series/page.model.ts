export const RAIL_LIMIT = 24;

export interface SeasonFrames {
  aired: Readonly<Record<number, number>>;
  stills: Readonly<Record<number, string | null>>;
}

export function shiftFor({
  last,
  start,
  view,
  width,
}: {
  last: number;
  start: number;
  view: number;
  width: number;
}): number {
  return Math.min(Math.max(last, start + width - view), start);
}
