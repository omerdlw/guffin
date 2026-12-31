import { Z_INDEX } from "@/design/tokens/shape";
import { cssCurve, mirrored, PASSAGES } from "@/motion/core/passage";
import { frontAt, score } from "@/motion/webgl/beam";
import { hungIn, type Live } from "@/motion/webgl/loan";
import { cornerOf, dockShows, posterOf } from "./berth";
import { DISSOLVE } from "./carry";
import {
  CALM_FRAME_MS,
  CALM_FRAMES,
  CALM_WITHIN_MS,
  DARK_MS,
  DOCK_BACK,
  FALLING,
  GIVE_WAY_MS,
  GRACE_MS,
  hush,
  inView,
  LIGHT,
  litAtOnce,
  sceneIsBack,
  sceneNow,
  sink,
  SINK_MS,
  timeNames,
  TINT_MS,
  UNCLAIMED_MS,
} from "./drop";
import {
  type Homing,
  homing,
  isWhole,
  restoreWords,
  rewindWords,
} from "./rewind";
import { type Slide, slideOfLight } from "./slide";

const PACE = PASSAGES.scene;
const FALL_MS = PACE.rewind;
const FALL_LATE_MS = 700;
const SOFT = 0.45;
const CLOSE_FROM = 0.3;
const CLOSING = "cubic-bezier(0.7, 0, 0.75, 0.6)";
const LIFTING = cssCurve(mirrored([0.45, 0, 0.25, 1]));
const FIND_MS = 350;
const GROW_MS = 1500;
const STILL_FRAMES = 3;

export interface Receded extends Homing {
  claim: () => () => void;
  drop: () => void;
  giveUp: () => void;
  path: string;
  ready: Promise<void>;
  whole: true;
}

export function duskAt(progress: number, tall: number): number {
  const { lead } = score(progress);
  const up = Math.max(0, frontAt(progress) + lead) * tall;
  const t = Math.min(1, Math.max(0, 1 - progress / CLOSE_FROM));
  return 1 - up - SOFT * (1 - t * t * (3 - 2 * t));
}

interface Poster {
  end: () => void;
}

function sendBack(slide: Slide, image: HTMLImageElement): Poster {
  const rect = image.getBoundingClientRect();
  const hidden = image.animate([{ opacity: 0 }, { opacity: 0 }], {
    duration: UNCLAIMED_MS * 2,
  });
  hidden.finished.catch(() => {});
  slide.go(rect, cornerOf(image, image.closest("a[href]") ?? image));
  let frame = 0;
  const end = () => {
    cancelAnimationFrame(frame);
    hidden.cancel();
    slide.remove();
  };
  const follow = () => {
    frame = requestAnimationFrame(follow);
    if (!image.isConnected) return end();
    const { left, top } = image.getBoundingClientRect();
    slide.shift(left - rect.left, top - rect.top);
  };
  frame = requestAnimationFrame(follow);
  return { end };
}

export function recede(
  {
    dark,
    from,
    path: to,
    scrolled,
  }: { dark: boolean; from: string; path: string; scrolled: number },
  onEnd: () => void,
): Receded {
  const root = document.documentElement;
  const veil = document.createElement("div");
  let ended = false;
  let claimed = false;
  let gone = false;
  let acted = false;
  let falling: Live | null = null;
  let poster: Poster | null = null;
  let rise: ReturnType<typeof sink> | null = null;
  const picture = dockShows()?.src;
  let slide: Slide | null = null;
  let seat: HTMLImageElement | null = null;
  let claimedAt = 0;
  let scrolledAt = 0;
  let calm = 0;
  let still = 0;
  let stood = "";
  let last = performance.now();
  let frame = 0;
  const timers = new Set<number>();
  const after = (ms: number, then: () => void): number => {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      then();
    }, ms);
    timers.add(timer);
    return timer;
  };
  let depart = () => {};
  const ready = new Promise<void>((resolve) => {
    depart = resolve;
  });

  root.setAttribute(FALLING, "");
  veil.setAttribute("aria-hidden", "true");
  Object.assign(veil.style, {
    background: "var(--color-ui-background)",
    height: `${(1 + SOFT) * 100}%`,
    left: "0",
    pointerEvents: "none",
    position: "fixed",
    right: "0",
    top: "0",
    transition: `background-color ${TINT_MS}ms ${DISSOLVE}`,
    zIndex: String(Z_INDEX.DOCK_BACKDROP - 1),
  });
  document.body.append(veil);

  const goDark = () => {
    if (ended || gone) return;
    gone = true;
    rise ??= sink();
    slide?.whole();
    veil.style.maskImage = "";
    veil.style.transform = "";
    root.setAttribute(LIGHT, "");
    requestAnimationFrame(() => requestAnimationFrame(depart));
  };

  const plainly = (ms: number) => {
    veil.style.maskImage = "";
    veil.style.transform = "";
    void veil
      .animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: ms,
        easing: CLOSING,
      })
      .finished.then(goDark, () => {});
  };

  const close = () => {
    if (dark) return goDark();
    const scene = inView() ? sceneNow() : null;
    const live = scene && hungIn(scene);
    const height = scene?.getBoundingClientRect().height ?? 0;
    const tall = height / innerHeight;
    const place = (progress: number) => {
      if (gone || ended) return;
      const at = duskAt(progress, tall) - 1;
      veil.style.transform = `translateY(${at * innerHeight}px)`;
      slide?.pass(progress, height);
    };
    const falls = live?.projector.fall({
      draw: (progress) => {
        if (ended) return;
        place(progress);
        if (progress <= DOCK_BACK) rise ??= sink();
        if (progress <= 0) goDark();
      },
      length: () => FALL_MS,
    });
    if (!live || !falls) {
      rewindWords();
      after(FALL_MS * (1 - DOCK_BACK), () => {
        rise ??= sink();
      });
      return plainly(FALL_MS);
    }
    falling = live;
    if (isWhole()) timeNames(PACE.enter, 0);
    rewindWords();
    if (picture && /\/w\d+\//.test(picture)) slide = slideOfLight(picture);
    veil.style.maskImage = `linear-gradient(#000 ${100 / (1 + SOFT)}%, rgb(0 0 0 / 0.5) ${(100 * (1 + SOFT / 2)) / (1 + SOFT)}%, transparent)`;
    veil.style.willChange = "transform";
    place(1);
    after(FALL_MS + FALL_LATE_MS, () => {
      if (!gone && !ended) plainly(DARK_MS);
    });
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    for (const timer of timers) clearTimeout(timer);
    depart();
    root.removeAttribute(FALLING);
    root.removeAttribute(LIGHT);
    onEnd();
  };

  const lift = (ms: number, delay = 0) => {
    const { opacity } = getComputedStyle(veil);
    const remove = () => veil.remove();
    void veil
      .animate([{ opacity }, { opacity: 0 }], {
        delay,
        duration: ms,
        easing: LIFTING,
        fill: "both",
      })
      .finished.then(remove, remove);
  };

  const stop = () => {
    if (ended) return;
    finish();
    restoreWords();
    rise?.(1);
    if (poster) poster.end();
    else slide?.leave(GIVE_WAY_MS);
    if (falling?.projector.alive()) {
      falling.projector.rest();
      falling.projector.sharpen();
    }
    lift(GIVE_WAY_MS);
  };
  const way = homing(to, scrolled, {
    isOver: () => claimed || ended,
    stop,
  });

  let patience = 0;
  const wait = (ms: number) => {
    clearTimeout(patience);
    patience = after(ms, stop);
  };

  const goBack = (now: number): boolean => {
    if (scrolledAt) return true;
    const goal = way.goal.scrolled;
    const reach = root.scrollHeight - innerHeight;
    if (reach < goal && now - claimedAt < GROW_MS) return false;
    if (Math.abs(scrollY - goal) > 1)
      scrollTo({ behavior: "instant", top: goal });
    scrolledAt = now;
    return true;
  };

  const seek = (now: number): boolean => {
    if (!slide) return true;
    seat = posterOf(from);
    if (!seat) return now - scrolledAt >= FIND_MS;
    const box = seat.getBoundingClientRect();
    const at = [box.left, box.top, box.width].map(Math.round).join();
    still = at === stood ? still + 1 : 0;
    stood = at;
    return still >= STILL_FRAMES;
  };

  const act = () => {
    if (acted) return;
    acted = true;
    clearTimeout(patience);
    litAtOnce();
    if (slide && seat) poster = sendBack(slide, seat);
    else slide?.leave(DARK_MS);
    root.removeAttribute(LIGHT);
    lift(DARK_MS, PACE.home - DARK_MS);
    after(PACE.home - SINK_MS, () => rise?.(1));
    after(PACE.home, () => {
      poster?.end();
      finish();
    });
  };

  const step = (now: number) => {
    frame = requestAnimationFrame(step);
    calm = now - last < CALM_FRAME_MS ? calm + 1 : 0;
    last = now;
    if (!claimed || acted || !gone) return;
    const main = document.querySelector("main");
    if (!main || main.getAttribute("aria-busy") === "true") return;
    if (!claimedAt) {
      claimedAt = now;
      if (way.goal.scrolled < innerHeight / 2) hush();
    }
    const waited = now - claimedAt;
    if (!goBack(now) || !seek(now) || !sceneIsBack(waited)) return;
    if (calm >= CALM_FRAMES || waited > CALM_WITHIN_MS) act();
  };

  close();
  frame = requestAnimationFrame(step);
  wait(FALL_MS + UNCLAIMED_MS);

  return {
    callOff: way.callOff,
    claim() {
      if (ended) return () => {};
      claimed = true;
      wait(UNCLAIMED_MS);
      return () => {
        if (ended) return;
        claimed = false;
        wait(GRACE_MS);
      };
    },
    drop: stop,
    giveUp: stop,
    get path() {
      return way.goal.path;
    },
    ready,
    retarget: way.retarget,
    whole: true,
  };
}
