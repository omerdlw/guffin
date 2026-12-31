import { refocus } from "./focus";

export const PAGE_FADE_ID = "page-fade";
export const REVEAL: ReadonlySet<string> = new Set([
  "page-arrive",
  PAGE_FADE_ID,
]);
const TURN_MS = 80;

let leaving = false;

export const isRewinding = (): boolean => leaving;

export function rewindWords(): void {
  leaving = true;
}

export function restoreWords(): void {
  if (!leaving) return;
  leaving = false;
  refocus();
}

export const isWhole = (): boolean =>
  document.querySelector<HTMLElement>("[data-entrance]")?.dataset.scenePhase ===
  "entered";

export const overlapOf = (root: Element): number =>
  parseFloat(getComputedStyle(root).getPropertyValue("--page-overlap") || "0") *
  1000;

export interface Homing {
  callOff: (path: string) => void;
  retarget: (path: string, scrolled: number) => boolean;
}

export function homing(
  path: string,
  scrolled: number,
  { isOver, stop }: { isOver: () => boolean; stop: () => void },
): Homing & { goal: { path: string; scrolled: number } } {
  const goal = { path, scrolled };
  let trips = 0;
  return {
    callOff(off) {
      const own = trips;
      setTimeout(() => {
        if (own === trips && goal.path === off && !isOver()) stop();
      }, TURN_MS);
    },
    goal,
    retarget(next, down) {
      if (isOver()) return false;
      trips += 1;
      goal.path = next;
      goal.scrolled = down;
      return true;
    },
  };
}
