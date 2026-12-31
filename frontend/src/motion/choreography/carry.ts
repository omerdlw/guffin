import { SIZES } from "@/design/tokens/backdrop";
import { FILM_CONTAINER_CLASS, pageBodyClass } from "@/design/tokens/layout";
import { Z_INDEX } from "@/design/tokens/shape";
import { PAGE_FADE_MS, PASSAGES } from "@/motion/core/passage";
import { fadeBlock, PAGE_FADE } from "@/motion/core/parts";
import { awaited } from "@/motion/webgl/loan";
import {
  correct,
  correction,
  placing,
  type Screening,
  screening,
  STILL,
  TRAVEL,
  TRAVEL_BACK,
  TRAVEL_BACK_MS,
  TRAVEL_MS,
} from "./screening";

const LOGO = '[data-scene-part="logo"]';
export const SCREEN = '[data-backdrop] [data-slot="screen"]';
const UNCLAIMED_MS = 7000;
const GRACE_MS = 300;
const PATIENCE_MS = 8000;
const FADE_MS = 320;
const WORDS_MS = PAGE_FADE_MS;
const WORDS_AT_MS = PASSAGES.logo.exit;
const REST_AT_MS = WORDS_AT_MS + 100;
const WORDS_BACK_MS = PASSAGES.logo.airBack - PASSAGES.logo.home;
const LANDING_LEAD_MS = 350;
const WORDS_LEAST_MS = -240;
const WORDS_AFTER_MS = 250;
const NAMES_LEAST_MS = 700;
export const DISSOLVE = "cubic-bezier(0.45, 0, 0.25, 1)";
const CORRECT_MS = 1400;
const TOUCH_MS = 240;
const OFF_PX = 0.5;
const OPEN_MS = 900;
export const SCREEN_HOLD_MS = 2400;
const DEVELOP_FRAMES = 4;
const COPY_FRAMES = 3;
const TALL_HEIGHTS = [
  ["(min-width: 80rem)", 40],
  ["(min-width: 64rem)", 36],
  ["(min-width: 40rem)", 34],
] as const;
const TALL_HEIGHT = 30;
const TALL_REST = 4;
const UNDER_LOGO = 23.5;
const OVER_LOGO = 6;
const CARRYING = "data-carrying";
const PART = "[data-scene-part]";
const INHERITED = [
  "color",
  "font-family",
  "font-size",
  "font-style",
  "font-variant",
  "font-weight",
  "letter-spacing",
  "line-height",
  "text-align",
  "text-transform",
  "text-wrap",
  "white-space",
] as const;

export const fileOf = (src: string) => {
  const clean = src.replace(/^url\(["']?/, "").replace(/["']?\)$/, "");
  try {
    const url = new URL(clean, location.href);
    const inner = url.searchParams.get("url");
    const path = inner ? new URL(inner, location.href).pathname : url.pathname;
    return path.split("/").at(-1) ?? "";
  } catch {
    return "";
  }
};

export const backdropReady = () =>
  document.querySelector('[data-ready] > [data-scene-part="backdrop"]') !==
  null;

export const isLogo = (image: Element) => image.closest(LOGO) !== null;

export function pageLogo(): HTMLImageElement | null {
  const image = document.querySelector<HTMLImageElement>(`main ${LOGO} img`);
  return image?.getBoundingClientRect().width ? image : null;
}

export function logoInView(): HTMLImageElement | null {
  const image = pageLogo();
  const rect = image?.getBoundingClientRect();
  if (!rect) return null;
  return rect.top + rect.height / 2 > 0 && rect.top < innerHeight
    ? image
    : null;
}

let active = 0;
let landsAt = 0;
let restAt: number | null = null;

const landsIn = () => Math.max(0, landsAt - performance.now());

export const restIn = (): number =>
  restAt === null
    ? landsIn() - LANDING_LEAD_MS
    : Math.max(0, restAt - performance.now());

export const setRest = (at: number | null): void => {
  restAt = at;
};

export function underway(): () => void {
  active += 1;
  let over = false;
  return () => {
    if (over) return;
    over = true;
    active -= 1;
  };
}

export const carrying = () => active > 0;

const seen = (element: Element) =>
  element.isConnected && element.getBoundingClientRect().width > 0;

function pin(element: HTMLElement, rect: DOMRect): void {
  Object.assign(element.style, {
    height: `${rect.height}px`,
    left: `${rect.left}px`,
    margin: "0",
    maxHeight: "none",
    maxWidth: "none",
    pointerEvents: "none",
    position: "fixed",
    top: `${rect.top}px`,
    translate: "none",
    width: `${rect.width}px`,
  });
}

function tallBox(top: number): DOMRect {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const least =
    TALL_HEIGHTS.find(([query]) => matchMedia(query).matches)?.[1] ??
    TALL_HEIGHT;
  const height = Math.max(least * rem, innerHeight - TALL_REST * rem);
  return new DOMRect(0, top, document.documentElement.clientWidth, height);
}

function develop(canvas: HTMLCanvasElement): HTMLCanvasElement | null {
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const dot = probe.getContext("2d");
  dot?.drawImage(canvas, 0, 0, 1, 1);
  if (!dot || dot.getImageData(0, 0, 1, 1).data[3] < 128) return null;
  const still = document.createElement("canvas");
  still.width = canvas.width;
  still.height = canvas.height;
  still.getContext("2d")?.drawImage(canvas, 0, 0);
  still.className = canvas.className;
  return still;
}

function copyScreen(screen: HTMLElement): HTMLElement {
  const copy = screen.cloneNode(true) as HTMLElement;
  copy.querySelector("canvas")?.remove();
  const picture = copy.querySelector("img");
  if (picture) {
    picture.decoding = "sync";
    picture.style.visibility = "visible";
  }
  copy.removeAttribute("data-slot");
  return copy;
}

function copyWords(image: Element): HTMLElement {
  const words = document.createElement("div");
  Object.assign(words.style, {
    inset: "0",
    listStyle: "none",
    overflow: "hidden",
    pointerEvents: "none",
    position: "fixed",
  });
  for (const part of document.querySelectorAll<HTMLElement>(`main ${PART}`)) {
    if (part.parentElement?.closest(PART) || part.contains(image)) continue;
    if (part.matches('[data-scene-part="backdrop"]')) continue;
    if (part.querySelector("canvas, video, iframe")) continue;
    const rect = part.getBoundingClientRect();
    if (!rect.width || rect.bottom < 0 || rect.top > innerHeight) continue;
    const copy = part.cloneNode(true) as HTMLElement;
    for (const named of [copy, ...copy.querySelectorAll("[id]")])
      named.removeAttribute("id");
    pin(copy, rect);
    copy.style.position = "absolute";
    const worn = getComputedStyle(part);
    for (const name of INHERITED)
      copy.style.setProperty(name, worn.getPropertyValue(name));
    copy.style.opacity = worn.opacity;
    copy.style.animation = "none";
    for (const picture of copy.querySelectorAll("img"))
      picture.decoding = "sync";
    copy.style.width = `${Math.ceil(rect.width) + 1}px`;
    const slot = document.createElement("div");
    if (part.previousElementSibling) slot.append(document.createElement("i"));
    slot.append(copy);
    words.append(slot);
  }
  return words;
}

function scatter(words: HTMLElement): () => void {
  return () => {
    for (const slot of words.children)
      if (slot.lastElementChild)
        fadeBlock(slot.lastElementChild, { ...PAGE_FADE, away: true });
    setTimeout(() => words.remove(), PAGE_FADE_MS);
  };
}

const SEASON = /\/season\/\d+\/?$/;
const REVIEWS = /\/reviews\/?$/;
const BOARD = /\/(reviews|season\/\d+)\/?$/;

export const isSeason = (path: string) => SEASON.test(path);
export const isReviews = (path: string) => REVIEWS.test(path);

export const kin = (from: string, to: string) =>
  from.replace(BOARD, "") === to.replace(BOARD, "") &&
  BOARD.test(from) !== BOARD.test(to);

interface Place {
  logo: DOMRect;
  screen: DOMRect;
  scroll: number;
  window: string;
}

const places = new Map<string, Place>();
const windowSize = () => `${innerWidth}x${innerHeight}`;

const shifted = (rect: DOMRect, x: number, y: number) =>
  new DOMRect(rect.left + x, rect.top + y, rect.width, rect.height);

function foresee(
  screen: HTMLElement,
  logo: DOMRect,
  opening: boolean,
): Pick<Place, "logo" | "screen"> | null {
  const top = screen.getBoundingClientRect().top + scrollY;
  const put = (y: number) => new DOMRect(logo.left, y, logo.width, logo.height);
  if (opening) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const y = innerHeight - UNDER_LOGO * rem - logo.height;
    return { logo: put(Math.max(OVER_LOGO * rem, y)), screen: tallBox(top) };
  }
  const backdrop = screen.closest("[data-backdrop]");
  const body = backdrop?.nextElementSibling;
  const container = backdrop?.parentElement;
  if (!body || !container) return null;
  const worn = [container.className, screen.className, body.className] as const;
  container.className = FILM_CONTAINER_CLASS;
  screen.className = SIZES.short.className;
  body.className = pageBodyClass(true, "short");
  const box = screen.getBoundingClientRect();
  const y = body.getBoundingClientRect().top + scrollY;
  [container.className, screen.className, body.className] = worn;
  return { logo: put(y), screen: shifted(box, 0, scrollY) };
}

interface Turned {
  logo: DOMRect;
  shown: Screening;
}

export interface Carried {
  claim: () => () => void;
  drop: () => void;
  giveUp: () => void;
  path: string;
  pause: () => void;
  ready: Promise<void>;
  turns: () => boolean;
  turn: () => Turned | null;
}

export function carry({
  back = false,
  before = null,
  from,
  image,
  onEnd,
  path,
  reverse = false,
}: {
  back?: boolean;
  before?: Carried | null;
  from: string;
  image: HTMLImageElement;
  onEnd: () => void;
  path: string;
  reverse?: boolean;
}): Carried {
  const travelMs = reverse ? TRAVEL_BACK_MS : TRAVEL_MS;
  const began = performance.now();
  const file = fileOf(image.currentSrc || image.src);
  const main = image.closest<HTMLElement>("main");
  const screen = document.querySelector<HTMLElement>(SCREEN);
  const canvas = screen?.querySelector("canvas") ?? null;
  const picture = screen?.querySelector("img") ?? null;
  const film = picture ? fileOf(picture.currentSrc || picture.src) : "";
  const opening = !BOARD.test(path);
  const worn = image.style.opacity;
  const logo = image.cloneNode() as HTMLImageElement;
  const words = copyWords(image);
  let logoAt = image.getBoundingClientRect();
  const screenAt = screen?.getBoundingClientRect() ?? null;
  const openMs = () => (same ? PASSAGES.logo.land : OPEN_MS);
  const same = kin(from, path) && Boolean(screenAt && picture?.naturalWidth);
  const known = same ? places.get(path) : undefined;
  const seenPlace = known?.window === windowSize() ? known : undefined;
  const scrolled = back && seenPlace ? seenPlace.scroll : 0;
  const place =
    seenPlace ?? (same && screen ? foresee(screen, logoAt, opening) : null);
  if (same && screenAt)
    places.set(from, {
      logo: shifted(logoAt, 0, scrollY),
      screen: shifted(screenAt, 0, scrollY),
      scroll: scrollY,
      window: windowSize(),
    });

  const light = same ? null : screen && copyScreen(screen);
  let shown: Screening | null = null;
  let going = false;
  let held: Animation | null = null;
  let logoMove = STILL;
  let tries = 0;
  let left = false;
  let off = false;
  let claimed = false;
  let opened = false;
  let target: HTMLImageElement | null = null;
  let landed: DOMRect | null = null;
  let hidden = "";
  let settled = Number.POSITIVE_INFINITY;
  let ended = false;
  let frame = 0;
  let timer = 0;
  let depart = () => {};
  const ready = new Promise<void>((resolve) => {
    depart = resolve;
  });
  active += 1;
  document.documentElement.setAttribute(CARRYING, "");

  const show = () => {
    if (target) target.style.opacity = hidden;
    target = null;
  };

  const vanish = (element: HTMLElement | null, duration: number, delay = 0) => {
    if (!element?.isConnected) return;
    const at = getComputedStyle(element).opacity;
    const out = element.animate([{ opacity: at }, { opacity: 0 }], {
      delay,
      duration,
      easing: DISSOLVE,
      fill: "both",
    });
    const remove = () => element.remove();
    void out.finished.then(remove, remove);
  };

  const end = () => {
    if (ended) return;
    ended = true;
    landsAt = 0;
    restAt = null;
    active -= 1;
    if (!active) document.documentElement.removeAttribute(CARRYING);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    depart();
    show();
    if (off) image.style.opacity = worn;
    onEnd();
  };

  const hold = () => {
    if (held || opened || !same) return;
    held =
      document
        .querySelector(`main ${SCREEN}`)
        ?.animate([{ opacity: 0 }, { opacity: 0 }], {
          duration: 1,
          fill: "both",
        }) ?? null;
  };

  const hang = () => {
    opened = true;
    const lit = document
      .querySelector(`main ${SCREEN}`)
      ?.animate([{ opacity: 1 }, { opacity: 1 }], {
        duration: SCREEN_HOLD_MS,
      });
    if (lit) void lit.finished.catch(() => {});
    held?.cancel();
    shown?.land();
  };

  const giveUp = () => {
    end();
    main?.style.removeProperty("opacity");
    vanish(logo, FADE_MS);
    vanish(words, FADE_MS);
    if (opened) return;
    vanish(light, FADE_MS);
    if (!shown) return;
    if (awaited() || main?.isConnected) return hang();
    held?.cancel();
    shown.fade(FADE_MS, 0, DISSOLVE);
  };

  const wait = (ms: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(giveUp, ms);
  };

  const layer = (element: HTMLElement, zIndex: number) => {
    element.setAttribute("aria-hidden", "true");
    element.style.opacity = "0.001";
    element.style.zIndex = String(zIndex);
    document.body.append(element);
  };

  const setOff = () => {
    off = true;
    logo.style.opacity = "1";
    image.style.opacity = "0";
    if (shown && place) {
      going = true;
      shown.go(opening, shifted(place.screen, 0, -scrolled));
    }
    if (place) {
      logoMove = placing(logoAt, logoAt, shifted(place.logo, 0, -scrolled));
      const { scale, x, y } = logoMove;
      logo.animate(
        [
          { transform: "translate(0px, 0px) scale(1)" },
          { transform: `translate(${x}px, ${y}px) scale(${scale})` },
        ],
        {
          duration: travelMs,
          easing: reverse ? TRAVEL_BACK : TRAVEL,
          fill: "forwards",
        },
      );
      settled = performance.now() + travelMs;
    }
  };

  const leave = () => {
    if (left) return;
    left = true;
    const clearWords = same ? scatter(words) : null;
    const turned = before?.turn() ?? null;
    if (turned) {
      logoAt = turned.logo;
      pin(logo, logoAt);
      shown = turned.shown;
    }
    if (!off) setOff();
    if (main?.isConnected) main.style.opacity = "0";
    words.style.opacity = "1";
    if (light) light.style.opacity = "1";
    if (clearWords) clearWords();
    else vanish(words, WORDS_MS);
    depart();
  };

  const land = (to: DOMRect, duration: number) => {
    const next = correction(logoMove, placing(logoAt, logoAt, to));
    const now = performance.now();
    const running = place ? settled : now;
    const before = landed;
    landed = to;
    const near =
      !before &&
      Math.abs(next.scale - 1) < 0.001 &&
      Math.hypot(next.x, next.y) < OFF_PX;
    settled = near ? running : Math.max(running, now + duration);
    landsAt = settled;
    if (!near) correct(logo, next, duration);
  };

  const register = () => {
    const next = document.querySelector<HTMLElement>(`main ${SCREEN}`);
    const own = next?.querySelector("img");
    if (!shown || !next || !own) return;
    if (fileOf(own.currentSrc || own.src) !== film) return;
    const box = next.getBoundingClientRect();
    if (going) return shown.meet(box, CORRECT_MS);
    going = true;
    shown.go(opening, box);
  };

  const open = (now: number) => {
    if (opened) return;
    const there = shown?.step(now) ?? true;
    hold();
    if (shown && awaited()) {
      if (there && target && landed && now >= settled) hang();
      return;
    }
    if (!there || !backdropReady()) return;
    opened = true;
    const lit = document
      .querySelector(`main ${SCREEN}`)
      ?.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: openMs(),
        easing: DISSOLVE,
        fill: "both",
      });
    held?.cancel();
    setTimeout(() => lit?.cancel(), SCREEN_HOLD_MS);
    vanish(light, FADE_MS, openMs());
    shown?.fade(FADE_MS, openMs(), DISSOLVE);
  };

  const seek = () => {
    const found = [
      ...document.querySelectorAll<HTMLImageElement>(`main ${LOGO} img`),
    ].find((node) => fileOf(node.currentSrc || node.src) === file);
    if (!found || !seen(found)) return;
    target = found;
    hidden = found.style.opacity;
    found.style.opacity = "0";
    for (
      let part = found.closest<HTMLElement>(PART);
      part;
      part = part.parentElement?.closest<HTMLElement>(PART) ?? null
    )
      part.style.animation = "none";
    land(
      found.getBoundingClientRect(),
      place ? CORRECT_MS : PASSAGES.logo.land,
    );
    register();
  };

  const step = (now: number) => {
    frame = requestAnimationFrame(step);
    if (!left) {
      tries += 1;
      if (same) {
        if (tries >= COPY_FRAMES) leave();
        return;
      }
      const still = canvas && seen(image) ? develop(canvas) : null;
      if (still) light?.querySelector("img")?.replaceWith(still);
      if (still || !canvas || !seen(image) || tries >= DEVELOP_FRAMES) leave();
      return;
    }
    if (!claimed) {
      shown?.step(now);
      return;
    }
    if (target && !target.isConnected) target = null;
    if (!target) seek();
    open(now);
    if (!target || !landed || now < settled) return;
    if (!target.complete || !opened) return;
    const at = target.getBoundingClientRect();
    if (Math.hypot(at.left - landed.left, at.top - landed.top) > OFF_PX) {
      land(at, TOUCH_MS);
      return;
    }
    end();
    logo.remove();
  };
  logo.alt = "";
  logo.decoding = "sync";
  logo.style.transformOrigin = "0 0";
  logo.style.willChange = "transform, translate, scale";
  pin(logo, logoAt);
  if (light && screenAt) {
    pin(light, screenAt);
    layer(light, Z_INDEX.BACKGROUND);
  }
  layer(words, Z_INDEX.UI_ELEMENT);
  layer(logo, Z_INDEX.DOCK_BACKDROP - 1);
  if (before) before.pause();
  else if (same && screen && picture) {
    shown = screening(screen, picture, opening, Z_INDEX.BACKGROUND, reverse);
    setOff();
  }
  frame = requestAnimationFrame(step);
  wait(UNCLAIMED_MS);

  return {
    giveUp,
    path,
    ready,
    claim() {
      if (ended) return () => {};
      claimed = true;
      leave();
      hold();
      if (!target) seek();
      const wordsAt = reverse ? WORDS_BACK_MS : WORDS_AT_MS;
      restAt = same ? began + (reverse ? WORDS_BACK_MS : REST_AT_MS) : null;
      for (const root of document.querySelectorAll<HTMLElement>(
        "[data-entrance]",
      )) {
        if (!root.querySelector(LOGO)) continue;
        root.dataset.carried = same
          ? reverse
            ? "back"
            : opening
              ? "open"
              : "close"
          : "";
        const wait = Math.max(
          same ? WORDS_LEAST_MS : WORDS_AFTER_MS,
          wordsAt - (performance.now() - began),
        );
        root.style.setProperty("--page-delay", `${Math.round(wait)}ms`);
        if (target)
          root.style.setProperty(
            "--page-names",
            `${Math.round(Math.max(NAMES_LEAST_MS, landsIn() - wait))}ms`,
          );
      }
      wait(PATIENCE_MS);
      return () => {
        if (ended) return;
        claimed = false;
        show();
        wait(GRACE_MS);
      };
    },
    drop() {
      end();
      main?.style.removeProperty("opacity");
      for (const copy of [logo, words, light]) copy?.remove();
      if (!opened) hang();
    },
    pause() {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    },
    turns: () => !ended && !opened && shown !== null,
    turn() {
      if (ended || opened || !shown) return null;
      const at = logo.getBoundingClientRect();
      opened = true;
      end();
      for (const copy of [logo, words]) copy.remove();
      return { logo: at, shown };
    },
  };
}
