import { Z_INDEX } from "@/design/tokens/shape";
import { cssCurve, mirrored, type Pace, PASSAGES } from "@/motion/core/passage";
import { DISSOLVE } from "./carry";
import { litAtOnce, sceneIsBack } from "./drop";
import { type Homing, homing, restoreWords, rewindWords } from "./rewind";

const VEILED = "data-veiled";
const LIFTED_AT = 0.382;
const GONE_AT = 0.9;
const LIFT = [0.25, 0.4, 0.3, 1] as const;
const LIFTING = cssCurve(LIFT);
const CLOSING_BACK = cssCurve(mirrored(LIFT));
const LIFTING_BACK = cssCurve(mirrored([0.45, 0, 0.25, 1]));
const REOPEN_MS = 950;
const VEIL_DEPTH = 0.92;
const PATIENCE_MS = 6000;
const LOST_MS = 600;

const ACCOUNT_ROUTE = /^\/account\/[^/]+/;

export const memberOf = (path: string): string | null =>
  ACCOUNT_ROUTE.exec(path)?.[0] ?? null;

const ENTRY_ROUTE = /^\/account\/?$/;

export const opensPlainly = (from: string, to: string): boolean =>
  from !== to &&
  !ENTRY_ROUTE.test(to) &&
  (memberOf(to) === null || memberOf(from) !== memberOf(to));

export interface Veiled extends Homing {
  awaitsHead: true;
  claim: () => () => void;
  drop: () => void;
  giveUp: () => void;
  path: string;
  ready: Promise<void>;
  whole: boolean;
}

let shade = { at: 0, opacity: "0" };
const AT_ONCE_MS = 50;

function veilOver({ exit, rewind }: Pace) {
  const node = document.createElement("div");
  node.setAttribute("aria-hidden", "true");
  Object.assign(node.style, {
    background: "var(--color-ui-background)",
    inset: "0",
    opacity: performance.now() - shade.at < AT_ONCE_MS ? shade.opacity : "0",
    pointerEvents: "none",
    position: "fixed",
    zIndex: String(Z_INDEX.DOCK_BACKDROP - 1),
  });
  document.body.append(node);
  const run = (opacity: number, duration: number, easing = DISSOLVE) => {
    const old = node.getAnimations();
    const from = getComputedStyle(node).opacity;
    const move = node.animate([{ opacity: from }, { opacity }], {
      duration,
      easing,
      fill: "both",
    });
    move.finished.catch(() => {});
    for (const one of old) one.cancel();
  };
  return {
    draw: (back: boolean) =>
      back ? run(VEIL_DEPTH, rewind, CLOSING_BACK) : run(VEIL_DEPTH, exit),
    lift: (ms: number, back: boolean) =>
      run(0, ms, back ? LIFTING_BACK : LIFTING),
    remove() {
      shade = {
        at: performance.now(),
        opacity: getComputedStyle(node).opacity,
      };
      node.remove();
    },
  };
}

export function veil(
  { back, path }: { back: boolean; path: string },
  onEnd: () => void,
): Veiled {
  const pace = PASSAGES.plain;
  const old = document.querySelector("main");
  const dark = veilOver(pace);
  const timers = new Set<number>();
  let ended = false;
  let lifting = false;
  let claimed = false;
  let ticking = 0;
  let depart = () => {};
  const ready = new Promise<void>((resolve) => {
    depart = resolve;
  });
  const after = (ms: number, then: () => void) => {
    timers.add(
      window.setTimeout(() => {
        if (!ended) then();
      }, ms),
    );
  };

  const remove = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(ticking);
    for (const timer of timers) clearTimeout(timer);
    depart();
    document.documentElement.removeAttribute(VEILED);
    dark.remove();
    onEnd();
  };
  const lift = (ms = back ? pace.home : pace.enter) => {
    if (lifting) return;
    lifting = true;
    document.documentElement.removeAttribute(VEILED);
    dark.lift(back ? ms : ms * LIFTED_AT, back && ms === pace.home);
    after(ms, remove);
  };
  const giveUp = () => {
    if (ended || lifting) return;
    cancelAnimationFrame(ticking);
    depart();
    if (back) restoreWords();
    lift(REOPEN_MS);
  };

  let since = 0;
  let lostAt = 0;
  const watch = (now: number) => {
    ticking = requestAnimationFrame(watch);
    const main = document.querySelector("main");
    if (!main) {
      lostAt ||= now;
      if (now - lostAt < LOST_MS) return;
      cancelAnimationFrame(ticking);
      return lift();
    }
    lostAt = 0;
    if ((main === old && !claimed) || main.getAttribute("aria-busy") === "true")
      return;
    if (!since) {
      since = now;
      if (back) litAtOnce();
    }
    if (back && !sceneIsBack(now - since)) return;
    cancelAnimationFrame(ticking);
    lift();
  };

  const goneMs = back ? pace.rewind : pace.exit * GONE_AT;
  const way = homing(path, 0, {
    isOver: () => !back || ended || lifting || since > 0,
    stop: giveUp,
  });
  dark.draw(back);
  if (back) rewindWords();
  after(goneMs, () => {
    if (!lifting) document.documentElement.setAttribute(VEILED, "");
    depart();
    ticking = requestAnimationFrame(watch);
  });
  after(goneMs + PATIENCE_MS, giveUp);

  return {
    awaitsHead: true,
    callOff: way.callOff,
    claim() {
      claimed = true;
      return () => {};
    },
    drop: remove,
    giveUp,
    get path() {
      return way.goal.path;
    },
    ready,
    retarget: way.retarget,
    whole: back,
  };
}
