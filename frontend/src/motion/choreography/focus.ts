import { REDUCED_MOTION_QUERY } from "@/motion/core/engine";
import { fadeBlock, PAGE_FADE } from "@/motion/core/parts";

const PARTS =
  'main [data-section]:not([data-hero]), main [data-scene-part]:not([data-scene-part="backdrop"]), main ul, main ol, main h1, main h2, main p, main article, main form, main nav, main [class*="border-t"], main [class*="border-b"]';
const KEPT =
  '[data-backdrop], [data-reel], [data-beside], [data-scene-part="logo"], [data-scene-part="masthead"], [data-scene-part="avatar"], [data-scene-part="portrait"]';
const LOST_MS = 9000;

let gone: Animation[] = [];
let lost = 0;

export function refocus(): void {
  clearTimeout(lost);
  for (const one of gone) one.cancel();
  gone = [];
}

function blocksIn(part: Element, kept: string): Element[] {
  if (part.matches(kept)) return [];
  if (!part.querySelector(kept)) return [part];
  return [...part.children].flatMap((child) => blocksIn(child, kept));
}

export function defocus(signal: AbortSignal): void {
  if (matchMedia(REDUCED_MOTION_QUERY).matches) return;
  refocus();
  const parts = [...document.querySelectorAll(PARTS)];
  const outer = parts.filter(
    (part) => !parts.some((other) => other !== part && other.contains(part)),
  );
  const blocks = outer.flatMap((part) => blocksIn(part, KEPT));
  gone = blocks.flatMap((block) =>
    fadeBlock(block, { ...PAGE_FADE, away: true }),
  );
  lost = window.setTimeout(refocus, LOST_MS);
  signal.addEventListener("abort", refocus, { once: true });
}
