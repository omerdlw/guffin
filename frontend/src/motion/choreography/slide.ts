import { RADIUS, Z_INDEX } from "@/design/tokens/shape";
import { PASSAGES } from "@/motion/core/passage";
import { frontAt } from "@/motion/webgl/beam";
import { DISSOLVE } from "./carry";
import { type Motion, drawn, resting } from "./drawn";

const DRAW = 8;
const TRIP_MS = 1400;
const SEATED_MS = PASSAGES.scene.exit;
const STEP_MS = 1000 / 60;
const ASPECT = 2 / 3;
const TALL = { least: 150, most: 270, share: 0.27 };
const FOOT = { least: 24, share: 0.06 };
const NEARER = 1.07;
const NEARER_MS = 9000;
const SOFT = 0.4;
const SHINES = 0.75;
const LIT_MS = 700;
const FLARE_MS = 420;
const BREATH_MS = 1600;
const DIM = 0.45;
const BRIGHT = 0.7;
const FADE_MS = 420;
const EVEN = "cubic-bezier(0.45, 0, 0.55, 1)";
const SLOWING = "cubic-bezier(0.2, 0.4, 0.4, 1)";
const SHARP_WIDTH = 342;
export const HELD_BY_POSTER = "data-poster-held";

interface Box {
  height: number;
  left: number;
  top: number;
  width: number;
}

export function seatIn(width: number, height: number): Box {
  const tall = Math.min(TALL.most, Math.max(TALL.least, height * TALL.share));
  const wide = tall * ASPECT;
  return {
    height: tall,
    left: (width - wide) / 2,
    top: height - Math.max(FOOT.least, height * FOOT.share) - tall,
    width: wide,
  };
}

export const edgeAt = (
  progress: number,
  scene: number,
  foot: number,
  tall: number,
): number => (frontAt(progress) * scene - foot) / Math.max(1, tall);

export interface Slide {
  leave: (ms?: number) => void;
  glow: () => void;
  go: (to: Box, radius: number) => void;
  pass: (progress: number, scene: number) => void;
  shift: (x: number, y: number) => void;
  remove: () => void;
  whole: () => void;
}

let shown: Slide | null = null;

const FILL = {
  height: "100%",
  inset: "0",
  maxWidth: "none",
  objectFit: "cover",
  position: "absolute",
  width: "100%",
} as const;

function faceOf(src: string, position: string): HTMLImageElement {
  const face = document.createElement("img");
  face.alt = "";
  face.decoding = "sync";
  face.src = src;
  Object.assign(face.style, FILL, { objectPosition: position });
  return face;
}

function sharpen(faces: readonly HTMLImageElement[], src: string): void {
  const width = Number(/\/w(\d+)\//.exec(src)?.[1] ?? SHARP_WIDTH);
  if (width >= SHARP_WIDTH) return;
  const larger = new Image();
  larger.src = src.replace(/\/w\d+\//, `/w${SHARP_WIDTH}/`);
  larger.decode().then(
    () => {
      for (const face of faces) face.src = larger.src;
    },
    () => {},
  );
}

function make(
  src: string,
  position: string,
  start: { box: Box; radius: number } | null,
  zIndex: number,
): Slide {
  shown?.remove();
  const seat = seatIn(innerWidth, innerHeight);
  const outer = document.createElement("div");
  const card = document.createElement("div");
  const near = document.createElement("div");
  const base = faceOf(src, position);
  const hot = faceOf(src, position);
  outer.setAttribute("aria-hidden", "true");
  Object.assign(outer.style, {
    left: "0",
    pointerEvents: "none",
    position: "fixed",
    top: "0",
    zIndex: String(zIndex),
  });
  Object.assign(card.style, {
    height: `${seat.height}px`,
    left: "0",
    position: "absolute",
    top: "0",
    transformOrigin: "0 0",
    width: `${seat.width}px`,
    willChange: "transform",
  });
  Object.assign(near.style, {
    inset: "0",
    overflow: "hidden",
    position: "absolute",
    transformOrigin: "50% 100%",
  });
  Object.assign(hot.style, {
    filter: "brightness(1.9) saturate(1.15)",
    opacity: "0",
  });
  near.append(base, hot);
  card.append(near);
  outer.append(card);
  document.body.append(outer);
  sharpen([base, hot], src);

  const placed = (x: number, y: number, width: number) =>
    `translate3d(${x}px, ${y}px, 0) scale(${width / seat.width})`;
  let from = {
    width: resting(start?.box.width ?? seat.width),
    x: resting(start?.box.left ?? seat.left),
    y: resting(start?.box.top ?? seat.top),
  };
  let to = { width: seat.width, x: seat.left, y: seat.top };
  let trip: Animation | null = null;
  let nearing: Animation | null = null;
  let lit: Animation[] = [];
  let flared = false;
  let gone = false;

  const after = (ms: number) => {
    const side = (motion: Motion, goal: number) =>
      drawn(motion, goal, ms, DRAW);
    return {
      width: side(from.width, to.width),
      x: side(from.x, to.x),
      y: side(from.y, to.y),
    };
  };

  const round = (radius: number, width: number) =>
    `${(radius * seat.width) / Math.max(1, width)}px`;

  const send = (box: Box, radius: number) => {
    if (trip) from = after(Number(trip.currentTime ?? 0));
    to = { width: box.width, x: box.left, y: box.top };
    const frames: Keyframe[] = [];
    for (let ms = 0; ms < TRIP_MS; ms += STEP_MS) {
      const { width, x, y } = after(ms);
      frames.push({
        offset: ms / TRIP_MS,
        transform: placed(x.at, y.at, width.at),
      });
    }
    frames.push({ offset: 1, transform: placed(to.x, to.y, to.width) });
    const before = trip;
    trip = card.animate(frames, { duration: TRIP_MS, fill: "forwards" });
    trip.startTime = document.timeline.currentTime;
    trip.finished.catch(() => {});
    before?.cancel();
    const { borderRadius } = getComputedStyle(near);
    near.style.borderRadius = round(radius, box.width);
    near
      .animate([{ borderRadius }, { borderRadius: near.style.borderRadius }], {
        duration: SEATED_MS,
        easing: DISSOLVE,
      })
      .finished.catch(() => {});
  };

  const cut = (edge: number) => {
    const at = (share: number) => `${(share * 100).toFixed(2)}%`;
    const low = Math.max(0, edge);
    near.style.maskImage =
      edge <= 0
        ? ""
        : `linear-gradient(to top, transparent ${at(edge - SOFT)}, #000 ${at(edge)})`;
    hot.style.maskImage = `linear-gradient(to top, #000 ${at(low)}, transparent ${at(low + SHINES)})`;
  };

  const shine = (opacity: number, ms: number) => {
    const { opacity: now } = getComputedStyle(hot);
    for (const running of lit) running.cancel();
    lit = [
      hot.animate([{ opacity: now }, { opacity }], {
        duration: ms,
        easing: DISSOLVE,
        fill: "forwards",
      }),
    ];
    lit[0]!.finished.catch(() => {});
  };

  const release = () => {
    if (shown === own) document.documentElement.removeAttribute(HELD_BY_POSTER);
  };

  const remove = () => {
    gone = true;
    release();
    outer.remove();
    if (shown === own) shown = null;
  };

  const own: Slide = {
    glow() {
      if (lit.length || gone) return;
      shine(DIM, LIT_MS);
      const breath = hot.animate([{ opacity: DIM }, { opacity: BRIGHT }], {
        delay: LIT_MS,
        direction: "alternate",
        duration: BREATH_MS,
        easing: EVEN,
        iterations: Number.POSITIVE_INFINITY,
      });
      breath.finished.catch(() => {});
      lit.push(breath);
    },
    go(box, radius) {
      const { transform } = getComputedStyle(near);
      nearing?.cancel();
      nearing = near.animate([{ transform }, { transform: "none" }], {
        duration: SEATED_MS,
        easing: DISSOLVE,
      });
      nearing.finished.catch(() => {});
      send(box, radius);
    },
    leave(ms = FADE_MS) {
      if (gone) return;
      void outer
        .animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: ms,
          easing: DISSOLVE,
          fill: "forwards",
        })
        .finished.then(remove, remove);
    },
    pass(progress, scene) {
      if (gone) return;
      if (!flared) {
        flared = true;
        shine(1, FLARE_MS);
      }
      const { bottom, height } = near.getBoundingClientRect();
      const edge = edgeAt(progress, scene, innerHeight - bottom, height);
      cut(edge);
      outer.style.visibility = edge - SOFT >= 1 ? "hidden" : "";
      if (edge - SOFT >= 1) release();
    },
    remove,
    shift(x, y) {
      outer.style.transform = `translate(${x}px, ${y}px)`;
    },
    whole() {
      if (gone) return;
      outer.style.visibility = "";
      cut(0);
      shine(0, LIT_MS);
    },
  };
  shown = own;
  cut(0);
  near.style.borderRadius = round(
    start?.radius ?? RADIUS.sm,
    start?.box.width ?? seat.width,
  );
  send(seat, RADIUS.sm);
  if (start) {
    nearing = near.animate(
      [{ transform: "none" }, { transform: `scale(${NEARER})` }],
      { duration: NEARER_MS, easing: SLOWING, fill: "forwards" },
    );
    nearing.finished.catch(() => {});
  }
  return own;
}

export function takeSlide(image: HTMLImageElement, radius: number): Slide {
  const slide = make(
    image.currentSrc || image.src,
    getComputedStyle(image).objectPosition,
    { box: image.getBoundingClientRect(), radius },
    Z_INDEX.DOCK,
  );
  document.documentElement.setAttribute(HELD_BY_POSTER, "");
  return slide;
}

export function slideOfLight(src: string): Slide {
  const slide = make(src, "50% 50%", null, Z_INDEX.DOCK_BACKDROP - 1);
  slide.pass(1, innerHeight * 2);
  return slide;
}
