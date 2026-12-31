import Lenis, { type VirtualScrollData } from "lenis";
import { type Frame, sharedEngine } from "./engine";

interface Scroller {
  chains: boolean;
  height: number;
  scrolled: number;
  whole: number;
}

const GLIDE_LERP = 0.06;
const FOLLOW_LERP = 0.14;
const MOVED_PX = 2;
const EDGE_PX = 1;

const TRIP_LEAST_S = 0.9;
const TRIP_MOST_S = 2;
const TRIP_PX_PER_S = 2200;
const TRIP_GRACE_MS = 400;

const GLIDES =
  "(any-pointer: fine) and (prefers-reduced-motion: no-preference)";

const SCROLLS = new Set(["auto", "scroll", "overlay"]);

let lenis: Lenis | null = null;
let leaveClock: (() => void) | null = null;

export const keepsWheel = (box: Scroller, delta: number): boolean => {
  const room = box.whole - box.height;
  if (room <= EDGE_PX) return false;
  if (!box.chains) return true;
  return delta < 0 ? box.scrolled > EDGE_PX : box.scrolled < room - EDGE_PX;
};

export const tripSeconds = (distance: number): number =>
  Math.min(TRIP_MOST_S, TRIP_LEAST_S + Math.abs(distance) / TRIP_PX_PER_S);

const easeInOut = (t: number): number =>
  t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

function locked(): boolean {
  return document.documentElement.style.overflow === "hidden";
}

function keptInside(event: Event, delta: number): boolean {
  for (const node of event.composedPath()) {
    if (node === document.body) return false;
    if (!(node instanceof HTMLElement)) continue;
    if (node.scrollHeight <= node.clientHeight + EDGE_PX) continue;
    const { overflowY, overscrollBehaviorY } = getComputedStyle(node);
    if (!SCROLLS.has(overflowY)) continue;
    const box = {
      chains: overscrollBehaviorY === "auto",
      height: node.clientHeight,
      scrolled: node.scrollTop,
      whole: node.scrollHeight,
    };
    if (keepsWheel(box, delta)) return true;
  }
  return false;
}

function giveWay(page: Lenis): void {
  if (Math.abs(window.scrollY - page.animatedScroll) > MOVED_PX) page.reset();
}

function step({ time }: Frame): void {
  if (!lenis) return rest();
  if (locked()) lenis.reset();
  else giveWay(lenis);
  lenis.raf(time * 1000);
  sharedEngine().scroll.publish(window.scrollY);
  if (lenis.isScrolling !== "smooth") rest();
}

function rest(): void {
  leaveClock?.();
  leaveClock = null;
}

function wake(page: Lenis): void {
  if (leaveClock) return;
  const { clock } = sharedEngine();
  page.time = clock.time * 1000;
  leaveClock = clock.add("read", step);
}

function takes({ deltaX, deltaY, event }: VirtualScrollData): boolean {
  if (!lenis || event.defaultPrevented || locked()) return false;
  if (event instanceof WheelEvent) {
    if (event.ctrlKey || Math.abs(deltaX) > Math.abs(deltaY)) return false;
    if (keptInside(event, deltaY)) return false;
  }
  giveWay(lenis);
  wake(lenis);
  return true;
}

export function glidePage(): () => void {
  const media = matchMedia(GLIDES);
  const sync = () => {
    if (media.matches === Boolean(lenis)) return;
    if (!media.matches) return stop();
    lenis = new Lenis({
      lerp: GLIDE_LERP,
      naiveDimensions: true,
      smoothKeyboard: true,
      virtualScroll: takes,
    });
  };
  const stop = () => {
    rest();
    lenis?.destroy();
    lenis = null;
  };
  sync();
  media.addEventListener("change", sync);
  return () => {
    media.removeEventListener("change", sync);
    stop();
  };
}

export function haltPage(): void {
  lenis?.reset();
}

const GROW_MS = 3000;
const BY_HAND = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

export function returnTo(top: number): () => void {
  const root = document.documentElement;
  const began = performance.now();
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const type of BY_HAND) window.removeEventListener(type, stop);
  };
  const step = () => {
    if (root.scrollHeight - window.innerHeight >= top) {
      if (Math.abs(window.scrollY - top) > 1)
        window.scrollTo({ behavior: "instant", top });
      return stop();
    }
    if (performance.now() - began > GROW_MS) return stop();
    frame = requestAnimationFrame(step);
  };
  for (const type of BY_HAND)
    window.addEventListener(type, stop, { passive: true });
  step();
  return stop;
}

export function scrollPage(top: number): void {
  if (!lenis || locked()) {
    const still = sharedEngine().reduced.getSnapshot();
    window.scrollTo({ behavior: still ? "instant" : "smooth", top });
    return;
  }
  giveWay(lenis);
  wake(lenis);
  lenis.scrollTo(top, {
    duration: tripSeconds(top - window.scrollY),
    easing: easeInOut,
  });
}

export function scrollToHead(signal: AbortSignal): Promise<void> {
  if (window.scrollY <= EDGE_PX || signal.aborted) return Promise.resolve();
  const patience = tripSeconds(window.scrollY) * 1000 + TRIP_GRACE_MS;
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(limit);
      window.removeEventListener("scroll", check);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const check = () => {
      if (window.scrollY <= EDGE_PX) done();
    };
    const limit = setTimeout(() => {
      window.scrollTo({ behavior: "instant", top: 0 });
      done();
    }, patience);
    window.addEventListener("scroll", check, { passive: true });
    signal.addEventListener("abort", done);
    scrollPage(0);
  });
}

export function followPage(top: number): void {
  if (!lenis || locked()) {
    window.scrollTo({ behavior: "instant", top });
    return;
  }
  giveWay(lenis);
  wake(lenis);
  lenis.scrollTo(top, { lerp: FOLLOW_LERP });
}
