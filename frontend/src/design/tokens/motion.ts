import { defineMotion } from "@omerdlw/core/utils";
import type { Bezier } from "@/motion/choreography/choreo";
import {
  EASE_EXIT,
  EASE_LIGHT,
  exit,
  LINEAR,
  type SpringName,
  SPRINGS,
} from "@/motion/choreography/pace";

export { SPRINGS, STAGGER } from "@/motion/choreography/pace";

export const INSTANT = { duration: 0 } as const;

export const moduleMotion = defineMotion({
  reducedMotion: "user",
  still: INSTANT,
});

export const TRAVEL = {
  hair: 3,
  nudge: 5,
  step: 8,
  rise: 13,
  reach: 21,
  stride: 34,
} as const;

export const tween = (duration: number, ease: Bezier, delay = 0) => ({
  duration,
  ease,
  delay,
});

/** `seconds` is when it looks settled, a sixth before the spring ends. */
export const settle = (seconds: number, bounce = 0, delay = 0) => ({
  duration: Math.round(seconds * 1200) / 1000,
  bounce,
  delay,
});

export const spring = (name: SpringName, delay = 0) =>
  settle(SPRINGS[name].duration, SPRINGS[name].bounce, delay);

export const size = (name: SpringName, delay = 0) => ({
  ...spring(name, delay),
  bounce: 0,
});

export const leave = (name: SpringName) =>
  tween(exit(name).duration, EASE_EXIT);

export const cover = (delay = 0) => tween(0.12, LINEAR, delay);

export const light = () => tween(SPRINGS.smooth.duration, EASE_LIGHT);

export { EASE_EXIT };

export const at = (y = 0, scale = 1, x = 0) => ({ x, y, scale });

export const away = (y = 0, scale = 1) => ({ opacity: 0, ...at(y, scale) });
export const here = (opacity = 1) => ({ opacity, ...at() });
