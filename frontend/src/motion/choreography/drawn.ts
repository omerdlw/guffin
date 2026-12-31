export interface Motion {
  at: number;
  pull: number;
  speed: number;
}

export const resting = (at: number): Motion => ({ at, pull: 0, speed: 0 });

export function drawn(
  from: Motion,
  to: number,
  ms: number,
  draw: number,
): Motion {
  const t = ms / 1000;
  const a = from.at - to;
  const b = from.speed + draw * a;
  const c = (from.pull + 2 * draw * b - draw * draw * a) / 2;
  const left = Math.exp(-draw * t);
  const way = a + b * t + c * t * t;
  const turn = b + 2 * c * t;
  return {
    at: to + way * left,
    pull: (2 * c - 2 * draw * turn + draw * draw * way) * left,
    speed: (turn - draw * way) * left,
  };
}
