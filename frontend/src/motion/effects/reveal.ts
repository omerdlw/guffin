import { useArrival } from "@omerdlw/core/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { refocus } from "@/motion/choreography/focus";
import { PAGE_FADE_ID } from "@/motion/choreography/rewind";
import { REDUCED_MOTION_QUERY } from "@/motion/core/engine";
import { fadeBlock, PAGE_FADE } from "@/motion/core/parts";

const UNLIT =
  '[data-entrance]:not([data-carried], [data-unlit], [data-choreo="account"]) :is([data-backdrop], [data-reel]):not([data-ready])';
const HELD_MOST_MS = 9000;
const COVERED = [
  "data-hand-light",
  "data-veiled",
  "data-poster-held",
  "data-carrying",
  "data-reeling",
];

const HELD = [{ opacity: 0 }, { opacity: 0 }];

const isOpen = (): boolean =>
  !COVERED.some((name) => document.documentElement.hasAttribute(name)) &&
  document.querySelector(UNLIT) === null;

export const KEPT =
  '[data-reveal="off"], .ages, .chorus, [data-loading]:not([data-part]), [data-loading-ghost], [data-scene-part="backdrop"], [data-beside], :is([data-carried], [data-carrying], [data-reeling], [data-falling]) :is([data-scene-part="avatar"], [data-scene-part="portrait"], [data-scene-part="logo"]), [data-framed] [data-scene-part="portrait"], [data-swap], [data-swap-children] > *';

export interface Block<T> {
  childrenOf: (node: T) => readonly T[];
  heightOf: (node: T) => number;
  isKept: (node: T) => boolean;
  holdsKept: (node: T) => boolean;
  hasWords: (node: T) => boolean;
}

export function unitsOf<T>(node: T, block: Block<T>): T[] {
  if (block.isKept(node)) return [];
  const children = block.childrenOf(node);
  const height = block.heightOf(node);
  const splits =
    children.length > 0 &&
    !block.hasWords(node) &&
    (height === 0 || block.holdsKept(node));
  if (splits) return children.flatMap((child) => unitsOf(child, block));
  return height > 0 ? [node] : [];
}

const taken = new WeakSet<Element>();
const parted = new WeakSet<Element>();
let first = true;

const isLayer = (node: Element): boolean =>
  getComputedStyle(node).position === "absolute";

const dom = (): Block<Element> => ({
  childrenOf: (node) => [...node.children],
  heightOf: (node) => node.getBoundingClientRect().height,
  isKept: (node) => taken.has(node) || node.matches(KEPT) || isLayer(node),
  holdsKept: (node) => parted.has(node) || node.querySelector(KEPT) !== null,
  hasWords: (node) =>
    [...node.childNodes].some(
      (child) =>
        child.nodeType === Node.TEXT_NODE && child.textContent?.trim() !== "",
    ),
});

const inView = (node: Element): boolean => {
  const { bottom, top } = node.getBoundingClientRect();
  return bottom > 0 && top < innerHeight;
};

const fadeOf = (node: Element) => ({
  ...PAGE_FADE,
  duration:
    parseFloat(getComputedStyle(node).getPropertyValue("--scene-fade")) *
      1000 || PAGE_FADE.duration,
});

const OPENED = "opened";
async function endFirst(): Promise<void> {
  const fades = document
    .getAnimations()
    .filter(
      (one) =>
        one instanceof CSSAnimation && one.animationName === "page-arrive",
    );
  await Promise.allSettled(fades.map((one) => one.finished));
  document.documentElement.dataset[OPENED] = "";
}

interface Watch {
  renew: () => void;
  stop: () => void;
}

function watchPage(): Watch {
  const waiting = new Map<Element, Animation>();
  let page: Element | null = null;
  let come = false;
  let held = 0;
  let opening = first;
  const start = (anyway = false) => {
    if (opening && page && isOpen()) {
      opening = false;
      requestAnimationFrame(() => void endFirst());
    }
    if (!waiting.size) return;
    if (!anyway && !isOpen()) {
      held ||= window.setTimeout(() => start(true), HELD_MOST_MS);
      return;
    }
    clearTimeout(held);
    held = 0;
    come = true;
    for (const move of waiting.values()) move.cancel();
    for (const unit of waiting.keys())
      if (inView(unit))
        for (const fade of fadeBlock(unit, fadeOf(unit)))
          fade.id = PAGE_FADE_ID;
    waiting.clear();
  };

  const look = () => {
    const main = document.querySelector("main");
    if (!main || main.getAttribute("aria-busy") === "true") return;
    if (main !== page) {
      come = first;
      if (!first) document.documentElement.dataset[OPENED] = "";
      page = main;
      first = false;
    }
    const block = dom();
    for (const child of main.children)
      for (const unit of unitsOf(child, block)) {
        taken.add(unit);
        for (
          let round = unit.parentElement;
          round && round !== main && !parted.has(round);
          round = round.parentElement
        )
          parted.add(round);
        if (come) continue;
        const move = unit.animate(HELD, { duration: 1, fill: "both" });
        move.pause();
        move.id = PAGE_FADE_ID;
        waiting.set(unit, move);
      }
  };

  let asked = 0;
  const changes = new MutationObserver(() => {
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      look();
      start();
    });
  });
  changes.observe(document.body, {
    attributeFilter: [
      "aria-busy",
      "data-carried",
      "data-ready",
      "data-scene-phase",
      "data-unlit",
    ],
    attributes: true,
    childList: true,
    subtree: true,
  });
  const cover = new MutationObserver(() => start());
  cover.observe(document.documentElement, { attributeFilter: COVERED });
  look();
  start();

  return {
    renew: () => {
      come = false;
    },
    stop: () => {
      cancelAnimationFrame(asked);
      clearTimeout(held);
      changes.disconnect();
      cover.disconnect();
      for (const move of waiting.values()) move.cancel();
    },
  };
}

export function useReveal(): void {
  const arrival = useArrival();
  useLayoutEffect(refocus, [arrival]);
  const watch = useRef<Watch | null>(null);
  useEffect(() => {
    if (matchMedia(REDUCED_MOTION_QUERY).matches) return;
    const watching = watchPage();
    watch.current = watching;
    return () => {
      watch.current = null;
      watching.stop();
    };
  }, []);
  useLayoutEffect(() => {
    if (arrival) watch.current?.renew();
  }, [arrival]);
}
