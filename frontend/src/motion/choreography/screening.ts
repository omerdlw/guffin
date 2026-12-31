import {
  PREMIERE_SCRIM,
  RAISED_EDGE_FADE,
  SIZES,
  TALL_FOOT,
} from "@/design/tokens/backdrop";
import { MASK_KEEP } from "@/design/tokens/colour";
import { bezier } from "@/motion/core/math";
import { cssCurve, mirrored, PASSAGES } from "@/motion/core/passage";
import { awaited, deliver, lend, type Live } from "@/motion/webgl/loan";

export interface Placing {
  scale: number;
  x: number;
  y: number;
}

export const TRAVEL_MS = PASSAGES.logo.air;
export const TRAVEL_BACK_MS = PASSAGES.logo.airBack;
const TRAVEL_CURVE = [0.5, 0, 0.15, 1] as const;
export const TRAVEL = `cubic-bezier(${TRAVEL_CURVE.join(", ")})`;
const CORRECT = "cubic-bezier(0.45, 0, 0.2, 1)";
const VEIL = "cubic-bezier(0.4, 0, 0.4, 1)";
const FOOT_SHARE = 0.45;
const FOOT_HIDES = 0.9;
const SHARE_STEP = 0.01;
const OFF_PX = 0.5;
const RETURN_MS = 900;
const FRAME_MS = 100;
const OVERSCAN = 1.05;
const FOCUS = [0.5, 0.2] as const;
const BLEED = 2;
const GROUND = "var(--color-ui-background)";

const ORIGIN = () => new DOMRect(0, 0, 0, 0);

export function placing(at: DOMRect, from: DOMRect, to: DOMRect): Placing {
  const scale = to.width / from.width;
  return {
    scale,
    x: to.left - at.left - (from.left - at.left) * scale,
    y: to.top - at.top - (from.top - at.top) * scale,
  };
}

export function correction(move: Placing, to: Placing): Placing {
  const scale = to.scale / move.scale;
  return { scale, x: to.x - move.x * scale, y: to.y - move.y * scale };
}

export const STILL: Placing = { scale: 1, x: 0, y: 0 };

export function pictureFrame(box: DOMRect, aspect: number): DOMRect {
  const width = Math.max(box.width, box.height * aspect) * OVERSCAN;
  const height = width / aspect;
  return new DOMRect(
    box.left + (box.width - width) * FOCUS[0],
    box.top + (box.height - height) * FOCUS[1],
    width,
    height,
  );
}

export const before = (box: DOMRect, { scale, x, y }: Placing): DOMRect =>
  new DOMRect(
    (box.left - x) / scale,
    (box.top - y) / scale,
    box.width / scale,
    box.height / scale,
  );

export const shareOf = (inner: DOMRect, outer: DOMRect) =>
  [
    (inner.left - outer.left) / outer.width,
    (inner.top - outer.top) / outer.height,
    inner.width / outer.width,
    inner.height / outer.height,
  ] as const;

const right = (box: DOMRect) => box.left + box.width;
const bottom = (box: DOMRect) => box.top + box.height;

const bled = (box: DOMRect) =>
  new DOMRect(
    box.left - BLEED,
    box.top - BLEED,
    box.width + BLEED * 2,
    box.height + BLEED * 2,
  );

export function sheetOf(tall: DOMRect, move: Placing, frame: DOMRect): DOMRect {
  const far = before(tall, move);
  const left = Math.max(frame.left, Math.min(tall.left, far.left));
  const top = Math.max(frame.top, Math.min(tall.top, far.top));
  return new DOMRect(
    left,
    top,
    Math.min(right(frame), Math.max(right(tall), right(far))) - left,
    Math.min(bottom(frame), Math.max(bottom(tall), bottom(far))) - top,
  );
}

const between = (a: DOMRect, b: DOMRect, t: number) => {
  const mix = (from: number, to: number) => from + (to - from) * t;
  return new DOMRect(
    mix(a.left, b.left),
    mix(a.top, b.top),
    mix(a.width, b.width),
    mix(a.height, b.height),
  );
};

export function clearsAt(sheet: DOMRect, move: Placing, tall: DOMRect): number {
  const small = new DOMRect(
    move.x + sheet.left * move.scale,
    move.y + sheet.top * move.scale,
    sheet.width * move.scale,
    sheet.height * move.scale,
  );
  for (let share = 0; share < 1; share += SHARE_STEP) {
    const now = between(small, sheet, share);
    if (
      now.left <= tall.left &&
      now.top <= tall.top &&
      right(now) >= right(tall) &&
      bottom(now) >= tall.top + tall.height * FOOT_HIDES
    )
      return share;
  }
  return 1;
}

const transformOf = ({ scale, x, y }: Placing) =>
  `translate(${x}px, ${y}px) scale(${scale})`;

export function lay(element: HTMLElement, rect: DOMRect): void {
  Object.assign(element.style, {
    height: `${rect.height}px`,
    left: `${rect.left}px`,
    maxWidth: "none",
    position: "absolute",
    top: `${rect.top}px`,
    width: `${rect.width}px`,
  });
}

export function correct(
  element: HTMLElement,
  { scale, x, y }: Placing,
  duration: number,
): void {
  const now = getComputedStyle(element);
  element.animate(
    [
      {
        scale: now.scale === "none" ? "1" : now.scale,
        translate: now.translate === "none" ? "0px 0px" : now.translate,
      },
      { scale: String(scale), translate: `${x}px ${y}px` },
    ],
    { duration, easing: CORRECT, fill: "forwards" },
  );
}

function veilOf(at: DOMRect, fade: string, raised: boolean): HTMLElement {
  const veil = document.createElement("div");
  lay(veil, at);
  veil.style.willChange = "transform, opacity";
  const round = document.createElement("div");
  Object.assign(round.style, {
    boxShadow: `0 0 0 200vmax ${GROUND}`,
    inset: raised ? "-100% 1px 1px" : "-4px 1px 1px",
    position: "absolute",
  });
  const edge = document.createElement("div");
  Object.assign(edge.style, {
    background: GROUND,
    inset: raised ? "-100% 0 0" : "0",
    maskComposite: "exclude, intersect",
    maskImage: `linear-gradient(${MASK_KEEP}, ${MASK_KEEP}), ${fade}`,
    position: "absolute",
  });
  veil.append(round, edge);
  return veil;
}

function shift(
  element: HTMLElement,
  start: Keyframe | null,
  rest: Keyframe[],
  easing: string,
  ms: number,
): void {
  const { opacity, transform } = getComputedStyle(element);
  const first = start ?? { opacity, transform };
  for (const running of element.getAnimations()) running.cancel();
  const { opacity: shown, transform: placed } = first;
  if (shown !== undefined) element.style.opacity = String(shown);
  if (placed !== undefined) element.style.transform = String(placed);
  element.animate([first, ...rest], {
    duration: ms,
    easing,
    fill: "both",
  });
}

const BACK_CURVE = mirrored(TRAVEL_CURVE);
export const TRAVEL_BACK = cssCurve(BACK_CURVE);

function timeOf(ease: (t: number) => number, share: number): number {
  let time = 0;
  while (time < 1 && ease(time) < share) time += SHARE_STEP;
  return Math.min(1, time);
}

export interface Screening {
  go: (opening: boolean, to: DOMRect) => void;
  meet: (box: DOMRect, duration: number) => void;
  step: (now: number) => boolean;
  land: () => void;
  fade: (duration: number, delay: number, easing: string) => void;
}

export function screening(
  screen: HTMLElement,
  picture: HTMLImageElement,
  opening: boolean,
  zIndex: number,
  reverse = false,
): Screening {
  const travelMs = reverse ? TRAVEL_BACK_MS : TRAVEL_MS;
  const ease = bezier(...(reverse ? BACK_CURVE : TRAVEL_CURVE));
  const at = screen.getBoundingClientRect();
  const aspect = picture.naturalWidth / picture.naturalHeight;
  const root = document.createElement("div");
  const reel = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  Object.assign(root.style, {
    inset: "0",
    overflow: "hidden",
    pointerEvents: "none",
    position: "fixed",
    zIndex: String(zIndex),
  });
  Object.assign(reel.style, {
    left: "0",
    position: "absolute",
    top: "0",
    transformOrigin: "0 0",
    willChange: "transform, translate, scale",
  });
  root.append(reel);

  const live: Live | null = lend(screen);
  let view: HTMLElement;
  if (live) view = live.canvas;
  else {
    view = picture.cloneNode() as HTMLImageElement;
    view.removeAttribute("style");
    (view as HTMLImageElement).decoding = "sync";
    view.className = "";
  }

  let short = opening ? at : null;
  let tall = opening ? null : at;
  let near: HTMLElement | null = null;
  let far: HTMLElement | null = null;
  let sheet = bled(at);
  let toShort = STILL;
  let clear = 0;
  let end = STILL;
  let from = opening ? 0 : 1;
  let goal = from;
  let share = from;
  let clock = travelMs;
  let began = 0;
  let arrives = Number.POSITIVE_INFINITY;
  let gone = false;

  const veil = (box: DOMRect, small: boolean) => {
    const made = veilOf(
      box,
      small ? RAISED_EDGE_FADE : String(SIZES.tall.mask.maskImage),
      small,
    );
    (small ? reel : root).append(made);
    return made;
  };
  const light = () => {
    if (!live || !short || !tall) return;
    const whole = bled(tall);
    const shown = between(before(bled(short), toShort), whole, share);
    live.projector.pose({
      aspect: whole.width / whole.height,
      box: shareOf(sheet, shown),
      foot: [TALL_FOOT[0], TALL_FOOT[1] * share],
      land: shareOf(shown, whole),
      scrim: [PREMIERE_SCRIM[0], PREMIERE_SCRIM[1] * share],
    });
  };

  view.style.inset = "auto";
  lay(view, live ? sheet : pictureFrame(sheet, aspect));
  reel.append(view);
  if (opening) near = veil(at, true);
  else far = veil(at, false);
  document.body.append(root);
  live?.projector.pose(null);

  return {
    go(open, to) {
      const fresh = !short || !tall;
      if (open) tall = to;
      else short = to;
      if (!short || !tall) return;
      if (fresh) {
        const frame = pictureFrame(bled(tall), aspect);
        toShort = placing(ORIGIN(), frame, pictureFrame(bled(short), aspect));
        sheet = sheetOf(bled(tall), toShort, frame);
        lay(view, live ? sheet : frame);
        clear = clearsAt(sheet, toShort, tall);
        const lies = before(short, toShort);
        if (near) lay(near, lies);
        else near = veil(lies, true);
        far ??= veil(tall, false);
      }
      end = open ? STILL : toShort;
      shift(
        reel,
        fresh ? { transform: transformOf(open ? toShort : STILL) } : null,
        [{ transform: transformOf(end) }],
        reverse ? TRAVEL_BACK : TRAVEL,
        travelMs,
      );
      const now = performance.now();
      const way = fresh
        ? from
        : from + (goal - from) * ease(Math.min(1, (now - began) / travelMs));
      if (near) {
        const dark = fresh ? (open ? 1 : 0) : getComputedStyle(near).opacity;
        const turn = open
          ? timeOf(ease, (clear - way) / Math.max(SHARE_STEP, 1 - way))
          : timeOf(ease, 1 - clear / Math.max(SHARE_STEP, way));
        shift(
          near,
          { easing: open ? "linear" : VEIL, opacity: dark },
          open
            ? [
                { easing: VEIL, offset: Math.min(turn, 0.9), opacity: dark },
                { opacity: 0 },
              ]
            : [{ offset: Math.max(turn, 0.05), opacity: 1 }, { opacity: 1 }],
          "linear",
          travelMs,
        );
      }
      if (far) {
        const foot = fresh ? (open ? 0 : 1) : getComputedStyle(far).opacity;
        shift(
          far,
          { opacity: foot },
          open
            ? [{ offset: FOOT_SHARE, opacity: 1 }, { opacity: 1 }]
            : [{ offset: 1 - FOOT_SHARE, opacity: foot }, { opacity: 0 }],
          VEIL,
          travelMs,
        );
      }
      from = way;
      goal = open ? 1 : 0;
      clock = 0;
      began = now;
      arrives = now + travelMs;
      light();
    },
    meet(box, duration) {
      if (!short || !tall) return;
      const whole = pictureFrame(bled(tall), aspect);
      const there = placing(ORIGIN(), whole, pictureFrame(bled(box), aspect));
      const off = correction(end, there);
      const seen = goal ? tall : short;
      if (
        Math.hypot(box.left - seen.left, box.top - seen.top) <= OFF_PX &&
        Math.abs(box.width - seen.width) <= OFF_PX &&
        Math.abs(box.height - seen.height) <= OFF_PX
      )
        return;
      correct(reel, off, duration);
      if (goal && far) lay(far, box);
      if (!goal && near) lay(near, before(box, there));
      arrives = Math.max(arrives, performance.now() + duration);
    },
    step(now) {
      if (clock < travelMs) {
        const passed = Math.max(clock, now - began);
        clock = Math.min(travelMs, passed, clock + FRAME_MS);
        share = from + (goal - from) * ease(clock / travelMs);
        light();
      }
      return clock >= travelMs && now >= arrives;
    },
    land() {
      if (gone) return;
      gone = true;
      deliver();
      root.remove();
    },
    fade(duration, delay, easing) {
      if (gone) return;
      gone = true;
      const out = root.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay,
        duration,
        easing,
        fill: "both",
      });
      const remove = () => {
        const asked = awaited();
        if (live) deliver();
        root.remove();
        if (live && asked)
          live.canvas.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: RETURN_MS,
            easing,
          });
      };
      void out.finished.then(remove, remove);
    },
  };
}
