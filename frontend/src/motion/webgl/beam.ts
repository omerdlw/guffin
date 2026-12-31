import { PASSAGES } from "@/motion/core/passage";
import type { Hues } from "./hues";

export const BEAM_MS = PASSAGES.scene.enter;
const FRAME_MS = 34;

export interface Around {
  height: number;
  left: number;
  top: number;
  width: number;
}

export interface Beam {
  length: () => number;
  around?: () => Around;
  ready?: (hues: Hues | null) => void;
  draw?: (progress: number) => void;
}

let waiting: Beam | null = null;
let ready: { beam: Beam; start: () => void } | null = null;

export function book(beam: Beam): () => void {
  waiting = beam;
  return () => {
    if (waiting === beam) waiting = null;
    if (ready?.beam === beam) light();
  };
}

export const booked = (): Beam | null => waiting;

export function stand(
  beam: Beam,
  start: () => void,
  hues: Hues | null = null,
): (() => void) | null {
  if (waiting !== beam) return null;
  waiting = null;
  const own = { beam, start };
  ready = own;
  beam.ready?.(hues);
  return () => {
    if (ready === own) ready = null;
  };
}

export const standing = (): boolean => ready !== null;

export function light(): boolean {
  const own = ready;
  if (!own) return false;
  ready = null;
  own.start();
  return true;
}

export const advance = (progress: number, dt: number, ms: number): number =>
  Math.min(1, progress + Math.min(dt, FRAME_MS) / ms);

export const retreat = (progress: number, dt: number, ms: number): number =>
  1 - advance(1 - progress, dt, ms);

export const footIn = (top: number, height: number, window: number): number =>
  height > 0 ? (window - top) / height : 1;

interface Score {
  air: number;
  climb: number;
  lead: number;
  glow: number;
  leave: number;
  open: number;
}

const ramp = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const even = (t: number, off: number): number =>
  (t < off ? (t * t) / (2 * off) : t - off / 2) / (1 - off / 2);

export function score(progress: number): Score {
  const p = Math.min(1, Math.max(0, progress));
  return {
    air: ramp(0, 0.12, p) * (1 - ramp(0.64, 0.94, p)),
    climb: even(p, 0.24) * 0.86 + ramp(0.45, 1, p) * 0.14,
    glow: ramp(0, 0.1, p) * (1 - ramp(0.18, 0.52, p)),
    lead: ramp(0, 0.2, p) * 0.26,
    leave: ramp(0.06, 0.24, p),
    open: ramp(-0.06, 0.34, p),
  };
}

const SOFT_MOST = 0.8;

export const softAt = (progress: number): number =>
  SOFT_MOST * (1 - ramp(0.4, 0.96, progress));

export const FRONT_FROM = -0.02;
export const FRONT_RUN = 2.22;

export const frontAt = (progress: number): number =>
  FRONT_FROM + FRONT_RUN * score(progress).climb;

export function passes(height: number): number {
  for (let p = 0; p < 1; p += 0.005) if (frontAt(p) >= height) return p;
  return 1;
}

const SPREAD = 1.15;

export function spreadOf(box: Around, width: number, height: number): number {
  const x = Math.max(box.left, width - box.left - box.width, 0);
  const y = Math.max(box.top, height - box.top - box.height, 0);
  return (SPREAD * height) / Math.max(1, Math.hypot(x, y));
}
