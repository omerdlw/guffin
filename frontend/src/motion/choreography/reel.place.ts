import type { Around } from "@/motion/webgl/beam";
import type { Placing } from "./screening";

export type Step = "next" | "previous";

export const otherStep = (step: Step): Step =>
  step === "next" ? "previous" : "next";

export const headingOf = (step: Step): 1 | -1 => (step === "next" ? -1 : 1);

export function lightEdge(
  step: Step,
  reverse: boolean,
  width: number,
  height: number,
): Around {
  const side = reverse ? otherStep(step) : step;
  return { height, left: side === "next" ? width : 0, top: 0, width: 0 };
}

export const peekMask = (step: Step): string =>
  `linear-gradient(to ${step === "next" ? "right" : "left"}, #000 20%, transparent 40%)`;

export function containedIn(box: DOMRect, aspect: number): DOMRect {
  if (!(aspect > 0) || !box.height) return box;
  const width = Math.min(box.width, box.height * aspect);
  const height = width / aspect;
  return new DOMRect(
    box.left + (box.width - width) / 2,
    box.top + (box.height - height) / 2,
    width,
    height,
  );
}

export const pastEdge = (
  rect: DOMRect,
  heading: 1 | -1,
  width: number,
): DOMRect =>
  new DOMRect(
    heading > 0 ? width : -rect.width,
    rect.top,
    rect.width,
    rect.height,
  );

export const isStill = ({ scale, x, y }: Placing): boolean =>
  Math.abs(scale - 1) < 0.001 && Math.hypot(x, y) < 0.5;

interface Way {
  inView: boolean;
  pictures: boolean;
  pressed: boolean;
  scrolled: number;
}

const AT_HERO = 0.5;

export const goesAlong = ({
  inView,
  pictures,
  pressed,
  scrolled,
}: Way): boolean => inView && pictures && (pressed || scrolled <= AT_HERO);
