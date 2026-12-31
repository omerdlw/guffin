import type { NavigationTrip } from "@omerdlw/core/navigation";
import { REDUCED_MOTION_QUERY } from "@/motion/core/engine";
import { LEAST, posterFor } from "./berth";
import {
  type Carried,
  carry,
  isLogo,
  isReviews,
  isSeason,
  kin,
  logoInView,
  pageLogo,
} from "./carry";
import { arriving, drop, type Dropped, LIGHT, relight } from "./drop";
import { defocus, refocus } from "./focus";
import { frame, type Framed, unlight } from "./frame";
import { opensPlainly, veil, type Veiled } from "./veil";
import { recede, type Receded } from "./recede";
import { reel, type Reeled, reelStands, sideTo, stepOf } from "./reel";
import { goesAlong } from "./reel.place";
import {
  backdropKey,
  carryPicture,
  offeredPicture,
} from "@/lib/backdrop-store";
import { parseReviewHref } from "@guffin/shared/lib/site";
import { PASSAGES } from "@/motion/core/passage";
import { scrollToHead } from "@/motion/core/scroll";
import { warmDusk } from "@/motion/webgl/dusk";
import {
  type Homing,
  homing,
  isRewinding,
  restoreWords,
  rewindWords,
} from "./rewind";

const WARM_MS = 3000;
const HAND_ROUTES = /^\/(movie|series)\/[^/]+\/?$/;
const SCENE_ROUTE = HAND_ROUTES;
const PERSON_ROUTE = /^\/person\/[^/]+\/?$/;

let flight:
  Framed | Veiled | Dropped | Carried | Receded | Reeled | Standing | null =
  null;
let listening = false;
let pressed: {
  byKeys: boolean;
  link: HTMLAnchorElement;
  path: string;
  rect: DOMRect;
} | null = null;

function remember(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element | null)?.closest?.("a[href]");
  if (!(link instanceof HTMLAnchorElement)) return;
  const side = link.closest<HTMLElement>("[data-beside]");
  if (side && flight && "reels" in flight && !flight.claimed()) {
    event.preventDefault();
    event.stopImmediatePropagation();
    flight.queue(stepOf(side));
    return;
  }
  if ((link.target && link.target !== "_self") || link.hasAttribute("download"))
    return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || url.pathname === location.pathname)
    return;
  if (parseReviewHref(url.href)) return;
  pressed = {
    byKeys: link.matches(":focus-visible"),
    link,
    path: url.pathname,
    rect: link.getBoundingClientRect(),
  };
  const image = link.querySelector("img");
  const src = image?.currentSrc || image?.src;
  if (!image?.naturalWidth || !src) return;
  const rect = image.getBoundingClientRect();
  if (rect.width < LEAST || rect.height < LEAST) return;
  if (!HAND_ROUTES.test(url.pathname)) return;
  if (matchMedia(REDUCED_MOTION_QUERY).matches) return;
  if (isLogo(image)) {
    take(image, location.pathname, url.pathname);
    return;
  }
  flight?.drop();
  const own = drop({ path: url.pathname, image }, () => {
    if (flight === own) flight = null;
  });
  flight = own;
}

function take(
  image: HTMLImageElement,
  from: string,
  path: string,
  { back = false, reverse = false } = {},
): void {
  const before =
    flight &&
    "turn" in flight &&
    flight.turns() &&
    kin(from, path) &&
    kin(flight.path, path)
      ? flight
      : null;
  if (!before) flight?.drop();
  const own = carry({
    back,
    before,
    from,
    image,
    onEnd: () => {
      if (flight === own) flight = null;
    },
    path,
    reverse,
  });
  flight = own;
}

function strand(path: string): void {
  if (flight && "giveUp" in flight && flight.path !== path) flight.giveUp();
}

function wordsIn(link: Element): string {
  const words = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const text = words.currentNode.textContent?.trim() ?? "";
    if (text.length > 1) return text;
  }
  return "";
}

export function pressedFace(path: string): { name: string; src: string } {
  const links = [
    ...(pressed?.path === path ? [pressed.link] : []),
    ...document.querySelectorAll<HTMLAnchorElement>("main a[href]"),
  ].filter((link) => new URL(link.href, location.href).pathname === path);
  const image = links[0]?.querySelector("img");
  return {
    name: image?.alt || links.map(wordsIn).find((words) => words !== "") || "",
    src: image?.currentSrc || image?.src || "",
  };
}

export const awaitsHead = (path: string): boolean =>
  flight !== null && "awaitsHead" in flight && flight.path === path;

export const comesWhole = (path: string): boolean =>
  flight !== null && "whole" in flight && flight.path === path && flight.whole;

export const opensDark = (from: string, to: string): boolean =>
  SCENE_ROUTE.test(to) && from !== to && !kin(from, to);

export const opensFramed = (from: string, to: string): boolean =>
  from !== to && PERSON_ROUTE.test(to);

export function undoes(
  from: string,
  to: string,
): "scene" | "photo" | "veil" | null {
  if (opensFramed(to, from)) return "photo";
  if (opensDark(to, from)) return "scene";
  return opensPlainly(to, from) ? "veil" : null;
}

const FILM = /^\/movie\/(\d+)\/?$/;

const filmOf = (path: string): string | null => {
  const id = FILM.exec(path)?.[1];
  return id ? backdropKey("movie", Number(id)) : null;
};

export const standsBeside = (path: string): boolean => {
  const key = filmOf(path);
  return key !== null && offeredPicture(key) !== null;
};

export const reelsTo = (path: string): boolean =>
  flight !== null && "reels" in flight && flight.path === path;

type Leg = Parameters<typeof reel>[0];

function legTo(to: string, way: Way, scrolled: number): Leg | null {
  const side = sideTo(to);
  const key = filmOf(to);
  const picture = key && offeredPicture(key);
  const press = way === "press";
  if (!side || !picture) return null;
  if (press && !(pressed?.path === to && side.contains(pressed.link)))
    return null;
  const { bottom, top } = side.getBoundingClientRect();
  const before =
    flight && "reels" in flight && flight.claimed() ? flight : null;
  const goes = goesAlong({
    inView: bottom > 0 && top < innerHeight,
    pictures: before !== null || reelStands(),
    pressed: press,
    scrolled: scrolled / innerHeight,
  });
  if (!goes) return null;
  return {
    before,
    focused: Boolean(press && pressed?.byKeys),
    path: to,
    picture,
    reverse: way === "back",
    side,
    step: stepOf(side),
  };
}

function goAlong(leg: Leg, signal: AbortSignal): Promise<void> | null {
  if (!leg.before) flight?.drop();
  const own = reel(leg, () => {
    if (flight === own) flight = null;
  });
  if (!own) return null;
  const key = filmOf(leg.path);
  if (key) carryPicture(key, leg.picture);
  pressed = null;
  flight = own;
  signal.addEventListener(
    "abort",
    () => {
      if (own.claimed()) return;
      restoreWords();
      own.giveUp();
    },
    { once: true },
  );
  return own.ready;
}

type Way = "press" | "back" | "forth";

interface Standing extends Homing {
  claim: () => () => void;
  drop: () => void;
  giveUp: () => void;
  path: string;
  ready: Promise<void>;
}

type Onward = (
  goal: { path: string; scrolled: number },
  signal: AbortSignal,
) => Promise<void>;

let latest: AbortSignal | null = null;

function stand(
  to: string,
  scrolled: number,
  begin: (then: () => void) => void,
  on: Onward,
): Homing & { ready: Promise<void> } {
  let over = false;
  let depart = () => {};
  const ready = new Promise<void>((resolve) => {
    depart = resolve;
  });
  const end = () => {
    over = true;
    if (flight === own) flight = null;
  };
  const stop = () => {
    if (over) return;
    end();
    restoreWords();
    relight();
    depart();
  };
  const way = homing(to, scrolled, { isOver: () => over, stop });
  const own: Standing = {
    callOff: way.callOff,
    claim: () => () => {},
    drop: stop,
    giveUp: stop,
    get path() {
      return way.goal.path;
    },
    ready,
    retarget: way.retarget,
  };
  flight = own;
  begin(() => {
    if (over) return;
    if (latest?.aborted) return stop();
    end();
    void on(way.goal, latest ?? new AbortController().signal).then(
      depart,
      depart,
    );
  });
  return own;
}

function comeBack(
  from: string,
  to: string,
  signal: AbortSignal,
  scrolled: number,
): Promise<void> {
  latest = signal;
  pressed = null;
  const under = flight && "retarget" in flight ? flight : null;
  if (under?.retarget(to, scrolled)) return follow(under, to, signal);

  const leg = legTo(to, "back", scrolled);
  if (leg?.before) {
    const along = goAlong(leg, signal);
    if (along) return along;
  }
  const logo = kin(from, to) ? logoFor(to) : null;
  if (logo && flight && "turn" in flight && flight.turns()) {
    take(logo, from, to, { back: true });
    return awaitCarried(signal);
  }
  if (leg || logo) {
    flight?.drop();
    const standing = stand(
      to,
      scrolled,
      (then) => {
        const { standBack } = PASSAGES[leg ? "reel" : "logo"];
        rewindWords();
        setTimeout(then, standBack);
      },
      (goal, now) => {
        if (goal.path !== to) return undo(from, goal, now);
        const again = leg && legTo(to, "back", goal.scrolled);
        const along = again && goAlong(again, now);
        if (along) return along;
        const image = logo && logoFor(to);
        if (!image) return undo(from, goal, now);
        take(image, from, to, { back: true, reverse: true });
        return awaitCarried(now);
      },
    );
    return follow(standing, to, signal);
  }
  return undo(from, { path: to, scrolled }, signal);
}

function follow(
  own: Homing & { ready: Promise<void> },
  to: string,
  signal: AbortSignal,
): Promise<void> {
  signal.addEventListener("abort", () => own.callOff(to), { once: true });
  return own.ready;
}

function undo(
  from: string,
  { path, scrolled }: { path: string; scrolled: number },
  signal: AbortSignal,
): Promise<void> {
  const what = undoes(from, path);
  if (!what) return Promise.resolve();
  const dark = document.documentElement.hasAttribute(LIGHT);
  flight?.drop();
  const over = (own: typeof flight) => {
    if (flight === own) flight = null;
  };
  if (what === "scene") {
    const own = recede({ dark, from, path, scrolled }, () => over(own));
    flight = own;
    return follow(own, path, signal);
  }
  if (what === "veil") {
    const own = veil({ back: true, path }, () => over(own));
    flight = own;
    return follow(own, path, signal);
  }
  const home = (to: string, now: AbortSignal, isDark: boolean) => {
    const own = frame(
      {
        back: true,
        before: null,
        dark: isDark,
        from,
        link: null,
        path: to,
      },
      () => over(own),
    );
    flight = own;
    return follow(own, to, now);
  };
  let begun = () => {};
  if (!unlight(() => begun())) return home(path, signal, false);
  const standing = stand(
    path,
    scrolled,
    (then) => {
      begun = then;
    },
    (goal, now) => home(goal.path, now, true),
  );
  return follow(standing, path, signal);
}

function awaitCarried(signal: AbortSignal): Promise<void> {
  const own = flight;
  signal.addEventListener(
    "abort",
    () => {
      restoreWords();
      own?.drop();
    },
    { once: true },
  );
  return own?.ready ?? Promise.resolve();
}

function goDark(to: string, signal: AbortSignal): Promise<void> {
  flight?.drop();
  pressed = null;
  const own = veil({ back: false, path: to }, () => {
    if (flight === own) flight = null;
  });
  flight = own;
  signal.addEventListener("abort", () => own.giveUp(), { once: true });
  return own.ready;
}

const logoFor = (path: string) =>
  logoInView() ?? (isSeason(path) ? pageLogo() : null);

const leaves = (from: string, to: string): boolean =>
  sideTo(to) !== null ||
  opensFramed(from, to) ||
  opensDark(from, to) ||
  opensPlainly(from, to) ||
  (kin(from, to) && logoFor(to) !== null);

export async function darken(
  from: string,
  to: string,
  signal: AbortSignal,
  way: Way,
  scrolled = 0,
): Promise<void> {
  if (matchMedia(REDUCED_MOTION_QUERY).matches) return;
  if (way === "back") {
    if (from !== to) defocus(signal);
    return comeBack(from, to, signal, scrolled);
  }
  if (isRewinding()) {
    restoreWords();
    relight();
  }
  if (way === "forth") pressed = null;
  if (leaves(from, to)) defocus(signal);
  const leg = legTo(to, way, scrolled);
  const along = leg && goAlong(leg, signal);
  if (along) return along;
  if (opensFramed(from, to)) {
    const before = flight && "hold" in flight ? flight.hold() : null;
    flight?.drop();
    const press = pressed?.path === to ? pressed : null;
    pressed = null;
    const own = frame(
      {
        back: false,
        before,
        link: press?.link ?? null,
        from,
        path: to,
        pressed: press?.rect,
      },
      () => {
        if (flight === own) flight = null;
      },
    );
    flight = own;
    signal.addEventListener("abort", () => own.giveUp(), { once: true });
    return own.ready;
  }
  if (!opensDark(from, to)) {
    if (kin(from, to)) {
      const logo = logoFor(to);
      if (way === "forth" && logo) {
        take(logo, from, to, { back: true });
        return awaitCarried(signal);
      }
      if (logo || flight?.path === to) return;
    }
    if (opensPlainly(from, to)) return goDark(to, signal);
    return;
  }
  if (flight?.path !== to) {
    const recalled =
      way === "forth"
        ? { dark: document.documentElement.hasAttribute(LIGHT) }
        : null;
    flight?.drop();
    const press = pressed?.path === to ? pressed : null;
    const image = posterFor(to, press?.link ?? null);
    const own = drop(
      image ? { path: to, image } : { path: to },
      () => {
        if (flight === own) flight = null;
      },
      recalled,
    );
    flight = own;
  }
  pressed = null;
  if (!("dims" in flight)) return;
  const own = flight;
  signal.addEventListener("abort", () => own.giveUp(), { once: true });
  await own.ready;
}

export async function holdForCarry(trip: NavigationTrip): Promise<void> {
  const [from = "", path = ""] = [trip.from, trip.to].map(
    (key) => key.split(/[?#]/)[0],
  );
  if (trip.source === "history" || !kin(from, path)) return;
  if (matchMedia(REDUCED_MOTION_QUERY).matches) return;
  if (flight?.path !== path) {
    if (isReviews(path) && !logoInView()) {
      await scrollToHead(trip.signal);
      if (trip.signal.aborted) return;
    }
    const image = logoFor(path);
    if (!image) return strand(path);
    take(image, from, path);
    defocus(trip.signal);
  }
  const own = flight;
  trip.signal.addEventListener("abort", () => own?.drop(), { once: true });
  if (own && "ready" in own) await own.ready;
}

export function listenForHand() {
  if (listening || typeof document === "undefined") return;
  listening = true;
  document.addEventListener("click", remember, { capture: true });
  if (!matchMedia(REDUCED_MOTION_QUERY).matches) setTimeout(warmDusk, WARM_MS);
}

if (!import.meta.env.SSR)
  import.meta.hot?.accept(() => {
    location.reload();
  });

export function landHand(
  path: string,
  move?: "projector",
  from: string | null = null,
  back = false,
): () => void {
  restoreWords();
  refocus();
  strand(path);
  const dims = flight !== null && "dims" in flight;
  const reels = flight !== null && "reels" in flight;
  const throws =
    move === "projector" &&
    !reels &&
    !matchMedia(REDUCED_MOTION_QUERY).matches &&
    (back ? !flight : !dims && from !== null && opensDark(from, path));
  const unbook = throws ? arriving(!flight) : () => {};
  if (!flight || flight.path !== path) return unbook;
  const leave = flight.claim();
  return () => {
    unbook();
    leave();
  };
}
