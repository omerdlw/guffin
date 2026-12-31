import { hungIn } from "@/motion/webgl/loan";
import { Z_INDEX } from "@/design/tokens/shape";
import { PASSAGES, SCENE_PAGES } from "@/motion/core/passage";
import {
  BEAM_MS,
  book,
  light,
  footIn,
  passes,
  standing,
} from "@/motion/webgl/beam";
import type { Hues } from "@/motion/webgl/hues";
import { loadProjection } from "@/motion/webgl/projection";
import { cornerOf, dockShows, upright } from "./berth";
import { DISSOLVE, SCREEN, SCREEN_HOLD_MS } from "./carry";
import { lamp } from "./lamp";
import { type Slide, takeSlide } from "./slide";

export const DARK_MS = 460;
const LIFT_VEIL_MS = 200;
export const TINT_MS = 700;
const LEAD_MS = 60;
export const SINK_MS = 600;
const SPARK_MS = 420;
const NAMES_MS = 1900;
const NAMES_AHEAD = 0.05;
export const DOCK_BACK = 0.82;
const SUNK = "data-dock-sunk";
const UNDER = 32;
export const CALM_FRAMES = 4;
export const CALM_FRAME_MS = 26;
export const CALM_WITHIN_MS = 350;
const LATE_MS = 2000;
const PATIENCE_MS = 5000;
export const UNCLAIMED_MS = 7000;
export const GRACE_MS = 300;
export const GIVE_WAY_MS = 220;
const SCENE_SHARE = 0.4;
const LOST_MS = 600;
export const LIGHT = "data-hand-light";
export const FALLING = "data-falling";

type Act = "wait" | "beam" | "late" | "words" | "giveUp";

export interface Standing {
  beam: boolean;
  calm: boolean;
  claimed: boolean;
  landed: boolean;
  screen: boolean;
  shown: boolean;
  since: number;
  waited: number;
}

export function nextAct(at: Standing): Act {
  if (at.claimed && at.landed) {
    if (at.shown && at.beam) return at.calm ? "beam" : "wait";
    if (at.shown || !at.screen) return "words";
    if (at.waited >= LATE_MS) return "late";
  }
  return at.since >= PATIENCE_MS ? "giveUp" : "wait";
}

export const sceneInView = (screen: DOMRect, height: number): boolean =>
  Math.min(screen.bottom, height) - Math.max(screen.top, 0) >=
  height * SCENE_SHARE;

export const sceneNow = () =>
  document.querySelector<HTMLElement>(`main ${SCREEN}`);

export function timeNames(ms: number, lead: number): void {
  const names = document
    .querySelector('main [data-scene-part="masthead"]')
    ?.getBoundingClientRect();
  const screen = sceneNow()?.getBoundingClientRect();
  if (!screen?.height) return;
  const foot = footIn(screen.top, screen.height, innerHeight);
  const middle = names?.height
    ? (names.top + names.height / 2 - screen.top) / screen.height
    : 0.5;
  const span = Math.min(NAMES_MS, ms * 0.3);
  const at = lead + ms * passes(foot - middle) - span * NAMES_AHEAD;
  for (const page of document.querySelectorAll<HTMLElement>(
    "[data-entrance]",
  )) {
    page.dataset.lit = "";
    const starts = page.matches(SCENE_PAGES) ? lead : Math.max(0, at);
    page.style.setProperty("--page-delay", `${Math.round(starts)}ms`);
    page.style.setProperty("--page-names", `${Math.round(span)}ms`);
  }
}

let sunkFor = 0;

export function sink(): (progress: number, back?: number) => void {
  const height =
    document.querySelector<HTMLElement>(".dock-root")?.offsetHeight;
  const under = `${(height ?? 0) + UNDER}px`;
  document
    .querySelector<HTMLElement>(".dock-root")
    ?.style.setProperty("--dock-under", under);
  document.documentElement.setAttribute(SUNK, "");
  const own = ++sunkFor;
  return (progress, back = DOCK_BACK) => {
    if (own !== sunkFor) return;
    if (progress >= back) document.documentElement.removeAttribute(SUNK);
    if (progress >= 1) wake();
  };
}

const QUIET = "data-quiet";
const AWAKE = "data-awake";
const WAKE_MS = 48;
let waking = 0;

export function hush(): void {
  clearTimeout(waking);
  for (const node of document.querySelectorAll(`[${AWAKE}]`))
    node.removeAttribute(AWAKE);
  document.documentElement.setAttribute(QUIET, "");
}

export function wake(): void {
  const root = document.documentElement;
  if (!root.hasAttribute(QUIET)) return;
  clearTimeout(waking);
  const next = document.querySelector(
    `main [data-section]:not([data-hero], [${AWAKE}])`,
  );
  if (!next) return root.removeAttribute(QUIET);
  next.setAttribute(AWAKE, "");
  waking = window.setTimeout(wake, WAKE_MS);
}

export function litAtOnce(): void {
  void sceneNow()
    ?.animate([{ opacity: 1 }, { opacity: 1 }], { duration: SCREEN_HOLD_MS })
    .finished.catch(() => {});
}

export function relight(): void {
  const scene = sceneNow();
  const live = scene && hungIn(scene);
  if (live?.projector.alive()) {
    live.projector.rest();
    live.projector.sharpen();
  }
  if (document.documentElement.hasAttribute(SUNK)) sink()(1);
}

export const inView = (): boolean => {
  const scene = sceneNow();
  return (
    scene !== null && sceneInView(scene.getBoundingClientRect(), innerHeight)
  );
};

const UNLIT = "main :is([data-backdrop], [data-reel]):not([data-ready])";
const SCENE_LATE_MS = 1200;

export const sceneIsBack = (waited: number): boolean =>
  waited >= SCENE_LATE_MS ||
  !inView() ||
  document.querySelector(UNLIT) === null;

interface Opening {
  length: () => number;
  off: () => void;
  ready: () => void;
  rise: (progress: number) => void;
}

function alone(ms: number, named: boolean): Opening {
  let dark: Animation | undefined;
  let rise = (_progress: number) => {};
  let timer = 0;
  const off = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    dark?.cancel();
    rise(1);
  };
  return {
    length() {
      const lit = dark !== undefined && inView();
      dark?.cancel();
      if (!lit) {
        rise(1);
        return 0;
      }
      litAtOnce();
      return ms;
    },
    off,
    ready() {
      const shown = document.querySelector("main [data-backdrop][data-ready]");
      if (shown || !inView()) {
        light();
        return;
      }
      rise = sink();
      dark = sceneNow()?.animate([{ opacity: 0 }, { opacity: 0 }], {
        duration: SINK_MS * 2,
      });
      dark?.finished.catch(() => {});
      if (named) timeNames(ms, SINK_MS);
      timer = window.setTimeout(() => {
        if (light()) timer = 0;
        else off();
      }, SINK_MS);
    },
    rise: (progress) => rise(progress),
  };
}

export function arriving(named: boolean): () => void {
  const opening = alone(BEAM_MS, named);
  const unbook = book({
    draw: opening.rise,
    length: opening.length,
    ready: opening.ready,
  });
  return () => {
    opening.off();
    unbook();
  };
}

interface Pickup {
  image: HTMLImageElement;
  path: string;
}

export interface Dropped {
  claim: () => () => void;
  dims: true;
  drop: () => void;
  giveUp: () => void;
  path: string;
  ready: Promise<void>;
}

function lift(image: HTMLImageElement): Slide | null {
  const { height, width } = image.getBoundingClientRect();
  if (!upright(width, height)) return null;
  const slide = takeSlide(
    image,
    cornerOf(image, image.closest("a[href]") ?? image),
  );
  const hidden = image.animate([{ opacity: 0 }, { opacity: 0 }], {
    duration: UNCLAIMED_MS * 2,
  });
  hidden.finished.catch(() => {});
  const back = () => hidden.cancel();
  return {
    ...slide,
    leave(ms) {
      back();
      slide.leave(ms);
    },
    remove() {
      back();
      slide.remove();
    },
  };
}

export function drop(
  from: Pickup | { path: string },
  onEnd: () => void,
  recalled: { dark: boolean } | null = null,
): Dropped {
  const picked = "image" in from ? from : null;
  const began = performance.now();
  const before = dockShows()?.file ?? "";
  const root = document.documentElement;
  const veil = document.createElement("div");
  let glow = picked && lamp(picked.image);
  const slide = picked && lift(picked.image);

  let ended = false;
  let claimed = false;
  const clearAt = began + PASSAGES.scene.exit;
  const opening = alone(BEAM_MS, false);
  let coming: Hues | null = null;
  let acted = 0;
  let calm = 0;
  let thereAt = 0;
  let stoodAt = 0;
  let last = began;
  let frame = 0;
  let timer = 0;
  let depart = () => {};
  const ready = new Promise<void>((resolve) => {
    depart = resolve;
  });
  let late = false;
  let tall = innerHeight;
  let watching = 0;
  const watch = () => {
    clearTimeout(watching);
    watching = window.setTimeout(() => slide?.leave(), LOST_MS);
  };
  const unbook = book({
    draw: (progress) => {
      (late ? opening.rise : rise)(progress);
      if (late || !slide) return;
      slide.pass(progress, tall);
      watch();
    },
    length: () => (late ? opening.length() : BEAM_MS),
    ready: (hues) => {
      if (late) return opening.ready();
      coming = hues;
      if (hues) glow?.dye(hues);
    },
  });
  root.setAttribute(FALLING, "");
  void loadProjection().catch(() => {});

  const layer = (element: HTMLElement, zIndex: number, opacity: string) => {
    element.setAttribute("aria-hidden", "true");
    element.style.opacity = opacity;
    element.style.zIndex = String(zIndex);
    document.body.append(element);
  };
  Object.assign(veil.style, {
    background: "var(--color-ui-background)",
    inset: "0",
    pointerEvents: "none",
    position: "fixed",
    transition: `background-color ${TINT_MS}ms ${DISSOLVE}`,
  });
  layer(veil, Z_INDEX.DOCK_BACKDROP - 1, "0");
  const darkMs = recalled?.dark ? 0 : DARK_MS;
  veil.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: darkMs,
    easing: DISSOLVE,
    fill: "forwards",
  });

  const fade = (element: HTMLElement | null, ms: number) => {
    if (!element?.isConnected) return;
    const { opacity } = getComputedStyle(element);
    const remove = () => element.remove();
    void element
      .animate([{ opacity }, { opacity: 0 }], {
        duration: ms,
        easing: DISSOLVE,
        fill: "both",
      })
      .finished.then(remove, remove);
  };

  const rise = sink();

  const goDark = () => {
    if (ended) return;
    root.setAttribute(LIGHT, "");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!ended && !recalled) hush();
        depart();
      }),
    );
  };

  const findGlow = () => {
    if (glow || !claimed) return;
    const shown = dockShows();
    if (!shown || shown.file === before) return;
    const poster = new Image();
    poster.src = shown.src;
    glow = lamp(poster);
    if (coming) glow.dye(coming);
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    depart();
    root.removeAttribute(FALLING);
    root.removeAttribute(LIGHT);
    onEnd();
  };

  const giveUp = () => {
    if (ended) return;
    finish();
    opening.off();
    unbook();
    rise(1);
    glow?.out();
    slide?.leave(GIVE_WAY_MS);
    fade(veil, GIVE_WAY_MS);
  };

  const wait = (ms: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(giveUp, ms);
  };

  const act = (what: Act) => {
    if (what === "wait" || acted) return;
    if (what === "giveUp") return giveUp();
    acted = performance.now();
    glow?.out();
    fade(veil, LIFT_VEIL_MS);
    if (what === "beam") {
      timeNames(BEAM_MS, LEAD_MS);
      litAtOnce();
      tall = sceneNow()?.getBoundingClientRect().height || innerHeight;
      window.setTimeout(() => {
        if (light()) return;
        rise(1);
        slide?.leave();
      }, LEAD_MS);
      watch();
    } else if (what === "late") {
      slide?.leave();
      late = true;
      rise(1);
      for (const page of document.querySelectorAll("[data-entrance]"))
        page.setAttribute("data-unlit", "");
    } else {
      slide?.leave();
      unbook();
      rise(1);
    }
    root.removeAttribute(LIGHT);
  };

  const step = (now: number) => {
    frame = requestAnimationFrame(step);
    calm = now - last < CALM_FRAME_MS ? calm + 1 : 0;
    last = now;
    if (standing()) stoodAt ||= now;
    findGlow();
    const clear = now >= clearAt;
    if (claimed && clear) thereAt ||= now;
    if (now >= began + SPARK_MS && !acted) {
      glow?.on(innerWidth / 2);
      slide?.glow();
    }
    act(
      nextAct({
        beam: standing(),
        calm:
          calm >= CALM_FRAMES ||
          (stoodAt > 0 && now - stoodAt > CALM_WITHIN_MS),
        claimed,
        landed: clear,
        screen:
          document.querySelector("main [data-backdrop]") !== null &&
          (!recalled || inView()),
        shown:
          document.querySelector("main [data-backdrop][data-ready]") !== null &&
          (!recalled || inView()),
        since: performance.now() - began,
        waited: thereAt ? now - thereAt : 0,
      }),
    );
    if (acted) finish();
  };
  frame = requestAnimationFrame(step);
  wait(UNCLAIMED_MS);
  window.setTimeout(goDark, darkMs);

  return {
    dims: true,
    giveUp,
    path: from.path,
    ready,
    claim() {
      if (ended) return () => {};
      claimed = true;
      wait(UNCLAIMED_MS);
      return () => {
        if (ended) {
          opening.off();
          return unbook();
        }
        claimed = false;
        wait(GRACE_MS);
      };
    },
    drop() {
      if (ended) return;
      finish();
      opening.off();
      unbook();
      rise(1);
      glow?.remove();
      slide?.remove();
      veil.remove();
    },
  };
}
