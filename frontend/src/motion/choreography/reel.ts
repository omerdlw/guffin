import { SIZES } from "@/design/tokens/backdrop";
import { DETAIL, MOVIE_HERO } from "@/design/tokens/pages";
import { Z_INDEX } from "@/design/tokens/shape";
import { tmdbFit, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { type OpeningPicture } from "@/lib/backdrop-store";
import {
  BACK,
  cssCurve,
  PAGE_FADE_MS,
  PASSAGES,
  mirrored,
} from "@/motion/core/passage";
import type { Beam } from "@/motion/webgl/beam";
import { readable } from "@/motion/webgl/gl";
import {
  awaited,
  deliver,
  dispose,
  giveBack,
  hungIn,
  keep,
  type Live,
  offer,
} from "@/motion/webgl/loan";
import { DRAFT_WIDTH } from "@/motion/webgl/projection";
import {
  backdropReady,
  SCREEN,
  SCREEN_HOLD_MS,
  setRest,
  underway,
} from "./carry";
import { hush, wake } from "./drop";
import {
  containedIn,
  headingOf,
  isStill,
  lightEdge,
  otherStep,
  pastEdge,
  peekMask,
  type Step,
} from "./reel.place";
import {
  correct,
  correction,
  lay,
  type Placing,
  placing,
  STILL,
} from "./screening";

const REEL_MS = PASSAGES.reel.enter;
const REEL_BACK_MS = Math.round(REEL_MS * BACK);
const LIGHT_WAIT_MS = 600;
const CURVE = [0.45, 0, 0.15, 1] as const;
const EASE = cssCurve(CURVE);
const EASE_BACK = cssCurve(mirrored(CURVE));
const EASE_ON = "cubic-bezier(0.25, 0.35, 0.15, 1)";
const SOFT = "cubic-bezier(0.4, 0, 0.3, 1)";
const WORDS_OUT_MS = PAGE_FADE_MS;
const WORDS_AT_MS = PASSAGES.reel.exit;
const WORDS_BACK_MS = PASSAGES.reel.airBack - PASSAGES.reel.home;
const PICTURE_MS = 2500;
const UNCLAIMED_MS = 9000;
const LOST_MS = 1200;
const PATIENCE_MS = 6000;
const SIDES_MS = 1500;
const SETTLE_MS = 260;
const SIDE_MS = 700;
const SIDE_PX = 56;
const FADE_MS = 420;
const REELING = "data-reeling";
const PEEK_OPACITY = 0.3;
const PEEK_LEAST = 24;

interface Stack {
  root: HTMLElement;
  lives: Live[];
}

interface Mover {
  base: DOMRect;
  box: HTMLElement;
  faint: HTMLElement | null;
  full: HTMLElement | null;
  move: Placing;
  settles: number;
  target: HTMLElement | null;
  find: (() => { element: HTMLElement; rect: DOMRect } | null) | null;
}

export interface Reeled {
  claim: () => () => void;
  claimed: () => boolean;
  drop: () => void;
  giveUp: () => void;
  path: string;
  queue: (step: Step) => void;
  ready: Promise<void>;
  reels: true;
  yield: () => Left | null;
}

interface Left {
  movers: Mover[];
  stack: Stack;
}

interface Leg {
  focused: boolean;
  before: Reeled | null;
  path: string;
  picture: OpeningPicture;
  reverse: boolean;
  side: HTMLElement;
  step: Step;
}

const urlOf = (path: string) =>
  tmdbImageUrl("backdrop", path, "original") ?? "";

export function sideTo(path: string): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>("main [data-beside]")].find(
      (side) => {
        const link = side.querySelector<HTMLAnchorElement>("a[href]");
        return link && new URL(link.href, location.href).pathname === path;
      },
    ) ?? null
  );
}

export const stepOf = (side: HTMLElement): Step =>
  side.dataset.beside === "next" ? "next" : "previous";

export function reelStands(): boolean {
  const screen = document.querySelector(`main ${SCREEN}`);
  return screen !== null && hungIn(screen)?.projector.alive() === true;
}

const asked = new Map<string, Promise<HTMLImageElement | null>>();
const ASKED_MOST = 6;

function fetchWhole(path: string): void {
  const get = () => void fetch(readable(urlOf(path))).catch(() => {});
  if ("requestIdleCallback" in window) requestIdleCallback(get);
  else get();
}

export function foretell(path: string): Promise<HTMLImageElement | null> {
  const known = asked.get(path);
  if (known) return known;
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.decoding = "async";
  image.src = readable(tmdbFit("backdrop", urlOf(path), DRAFT_WIDTH));
  const read = image.decode().then(
    () => image,
    () => {
      asked.delete(path);
      return null;
    },
  );
  asked.set(path, read);
  fetchWhole(path);
  for (const oldest of asked.keys()) {
    if (asked.size <= ASKED_MOST) break;
    asked.delete(oldest);
  }
  return read;
}

const logoIn = (side: Element | null): HTMLImageElement | null =>
  side?.querySelector<HTMLImageElement>("[data-beside-peek] img") ?? null;

const nameIn = (row: Element | null): HTMLImageElement | null =>
  row?.querySelector<HTMLImageElement>('[data-scene-part="logo"] img') ?? null;

const aspectOf = (image: HTMLImageElement) =>
  image.naturalWidth / image.naturalHeight ||
  Number(image.getAttribute("width")) / Number(image.getAttribute("height"));

const placeOf = (image: HTMLImageElement) =>
  containedIn(image.getBoundingClientRect(), aspectOf(image));

const peeks = (image: HTMLImageElement | null): image is HTMLImageElement =>
  (image?.closest("[data-beside-peek]")?.getBoundingClientRect().width ?? 0) >=
  PEEK_LEAST;

const down = (rect: DOMRect, y: number) =>
  new DOMRect(rect.left, rect.top + y, rect.width, rect.height);

const transformOf = ({ scale, x, y }: Placing) =>
  `translate(${x}px, ${y}px) scale(${scale})`;

const layerOf = (zIndex: number): HTMLElement => {
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, {
    pointerEvents: "none",
    position: "fixed",
    zIndex: String(zIndex),
  });
  return layer;
};

const fill = (element: HTMLElement) =>
  Object.assign(element.style, { inset: "0", position: "absolute" });

const lasting = (animation: Animation) => {
  animation.finished.catch(() => {});
  return animation;
};

function faceOf(image: HTMLImageElement, mask?: string): HTMLImageElement {
  const face = image.cloneNode() as HTMLImageElement;
  face.alt = "";
  face.decoding = "sync";
  face.className = image.classList.contains("invert") ? DETAIL.logoMono : "";
  face.removeAttribute("style");
  Object.assign(face.style, {
    height: "100%",
    inset: "0",
    maskImage: mask ?? "none",
    maxWidth: "none",
    position: "absolute",
    width: "100%",
  });
  return face;
}

function foresee(
  row: HTMLElement,
  step: Step,
  coming: HTMLImageElement | null,
  going: HTMLImageElement | null,
): { middle: DOMRect; name: DOMRect | null; past: DOMRect | null } {
  const at = row.getBoundingClientRect();
  const copy = row.cloneNode(false) as HTMLElement;
  copy.removeAttribute("data-beside-row");
  Object.assign(copy.style, {
    left: "0",
    position: "absolute",
    top: "0",
    visibility: "hidden",
    width: `${at.width}px`,
  });
  const middle = document.createElement("div");
  middle.className = `${MOVIE_HERO.masthead} ${MOVIE_HERO.carouselName}`;
  const own = coming?.cloneNode() as HTMLImageElement | undefined;
  if (own) {
    own.className = DETAIL.logoArea;
    middle.append(own);
  }
  const back = otherStep(step) === "previous";
  const side = document.createElement("div");
  side.className = `${MOVIE_HERO.carouselSide} ${back ? MOVIE_HERO.carouselPrevious : MOVIE_HERO.carouselNext}`;
  const arrow = document.createElement("span");
  arrow.className = MOVIE_HERO.carouselStep;
  side.append(arrow);
  const left = going?.cloneNode() as HTMLImageElement | undefined;
  if (left) {
    const peek = document.createElement("div");
    peek.className = `${MOVIE_HERO.carouselPeek} ${back ? MOVIE_HERO.carouselPeekPrevious : MOVIE_HERO.carouselPeekNext}`;
    peek.style.cssText = left.style.cssText;
    peek.dataset.besidePeek = "";
    left.className = MOVIE_HERO.carouselPeekLogo;
    peek.append(left);
    side.append(peek);
  }
  copy.append(...(back ? [side, middle] : [middle, side]));
  const parent = row.parentElement!;
  const stood = parent.style.position;
  if (getComputedStyle(parent).position === "static")
    parent.style.position = "relative";
  parent.append(copy);
  const laid = copy.getBoundingClientRect();
  const x = at.left - laid.left;
  const y = at.bottom - laid.bottom;
  const put = (rect: DOMRect) =>
    new DOMRect(rect.left + x, rect.top + y, rect.width, rect.height);
  const places = {
    middle: put(laid),
    name: own ? put(placeOf(own)) : null,
    past: left && peeks(left) ? put(placeOf(left)) : null,
  };
  copy.remove();
  parent.style.position = stood;
  return places;
}

function stackOf(screen: HTMLElement, live: Live): Stack {
  const root = layerOf(Z_INDEX.BACKGROUND);
  const from = screen.getBoundingClientRect();
  const holder = screen.closest("[data-backdrop]")!.getBoundingClientRect();
  const at = new DOMRect(
    0,
    holder.top + scrollY,
    document.documentElement.clientWidth,
    screen.offsetHeight,
  );
  Object.assign(root.style, SIZES.tall.mask, {
    height: `${at.height}px`,
    left: `${at.left}px`,
    overflow: "hidden",
    top: `${at.top}px`,
    transformOrigin: "0 0",
    width: `${at.width}px`,
  });
  const start = placing(at, at, from);
  if (!isStill(start))
    lasting(
      root.animate([{ transform: transformOf(start) }, { transform: "none" }], {
        duration: REEL_MS,
        easing: EASE,
        fill: "backwards",
      }),
    );
  const view = document.createElement("div");
  fill(view);
  view.append(live.canvas);
  root.append(view);
  document.body.append(root);
  live.projector.hold(true);
  live.projector.pose(null);
  return { lives: [live], root };
}

function sheetFor(stack: Stack): HTMLElement {
  const sheet = document.createElement("div");
  fill(sheet);
  sheet.style.visibility = "hidden";
  stack.root.append(sheet);
  return sheet;
}

export function reel(
  { before, focused, path, picture, reverse, side, step }: Leg,
  onEnd: () => void,
): Reeled | null {
  const screen = document.querySelector<HTMLElement>(`main ${SCREEN}`);
  const row = side.closest<HTMLElement>("[data-beside-row]");
  const main = side.closest<HTMLElement>("main");
  if (!screen || !row || !main) return null;

  const root = document.documentElement;
  const began = performance.now();
  const reelMs = reverse ? REEL_BACK_MS : REEL_MS;
  const outMs = WORDS_OUT_MS;
  const heading = headingOf(step);
  const back = otherStep(step);
  const src = urlOf(picture.path);
  const coming = logoIn(side);
  const going = nameIn(row);
  const far = row.querySelector<HTMLElement>(`[data-beside="${back}"]`);
  const gone = logoIn(far);
  const places = foresee(row, step, coming, going);

  const left = before?.yield() ?? null;
  const from = (element: HTMLElement | null) =>
    left?.movers.find(({ target }) => target && target === element) ?? null;
  const easing = left ? EASE_ON : reverse ? EASE_BACK : EASE;
  const wordsAt = began + (reverse && !left ? WORDS_BACK_MS : WORDS_AT_MS);
  let base: Live | null = null;
  let stack: Stack;
  if (left) stack = left.stack;
  else {
    base = keep(screen);
    if (!base) return null;
    stack = stackOf(screen, base);
  }
  const top = stack.lives.at(-1)!;

  const arrive = underway();
  const stage = layerOf(Z_INDEX.DOCK_BACKDROP - 1);
  fill(stage);
  stage.style.position = "fixed";
  document.body.append(stage);
  root.setAttribute(REELING, "");

  const movers: Mover[] = [];
  const runs: Animation[] = [];
  const undone: (() => void)[] = [];
  let ended = false;
  let claimed = false;
  let rewinding = false;
  let queued: Step | null = null;
  let live: Live | null = null;
  let fresh: Live | null = null;
  let failed = false;
  let held: Animation | null = null;
  let hung = false;
  let atHead = false;
  let claimedAt = 0;
  let dressed = false;
  let setOffAt: number | null = null;
  let starting = 0;
  let painted = false;
  let lostAt = 0;
  let frame = 0;
  let timer = 0;

  const conceal = (element: HTMLElement) => {
    const worn = from(element) ? "" : element.style.opacity;
    element.style.opacity = "0";
    undone.push(() => {
      element.style.opacity = worn;
    });
  };

  const send = ({
    faint = null,
    full = null,
    find = null,
    fades,
    laid,
    start,
    to,
  }: {
    faint?: HTMLElement | null;
    full?: HTMLElement | null;
    find?: Mover["find"];
    fades: { faint?: [number, number]; full?: [number, number] };
    laid: DOMRect;
    start: DOMRect;
    to: DOMRect;
  }): Mover => {
    const box = document.createElement("div");
    lay(box, laid);
    box.style.transformOrigin = "0 0";
    for (const [face, fade] of [
      [faint, fades.faint],
      [full, fades.full],
    ] as const) {
      if (!face || !fade) continue;
      box.append(face);
      runs.push(
        lasting(
          face.animate([{ opacity: fade[0] }, { opacity: fade[1] }], {
            duration: reelMs * 0.8,
            easing: SOFT,
            fill: "both",
          }),
        ),
      );
    }
    const move = placing(laid, laid, to);
    stage.append(box);
    runs.push(
      lasting(
        box.animate(
          [
            { transform: transformOf(placing(laid, laid, start)) },
            { transform: transformOf(move) },
          ],
          { duration: reelMs, easing, fill: "both" },
        ),
      ),
    );
    const mover: Mover = {
      base: laid,
      box,
      faint,
      find,
      full,
      move,
      settles: began + reelMs,
      target: null,
    };
    movers.push(mover);
    return mover;
  };

  const seen = (
    image: HTMLImageElement,
    own: { faint: number; full: number },
  ) => {
    const mover = from(image) ?? from(image.closest("[data-beside-peek]"));
    if (!mover) {
      const part = image.closest<HTMLElement>("[data-scene-part='control']");
      const shown = part ? Number(getComputedStyle(part).opacity) : 1;
      return {
        faint: own.faint * shown,
        full: own.full * shown,
        rect: placeOf(image),
      };
    }
    const shown = (face: HTMLElement | null) =>
      face ? Number(getComputedStyle(face).opacity) : 0;
    return {
      faint: shown(mover.faint),
      full: shown(mover.full),
      rect: mover.box.getBoundingClientRect(),
    };
  };

  const rowNow = () => document.querySelector("main [data-beside-row]");
  const findName = () => {
    const image = nameIn(rowNow());
    return image && image !== going
      ? { element: image, rect: placeOf(image) }
      : null;
  };
  const findPast = () => {
    const image = logoIn(
      document.querySelector(`main [data-beside="${back}"]`),
    );
    if (!image || image === gone || !peeks(image)) return null;
    return {
      element: image.closest<HTMLElement>("[data-beside-peek]")!,
      rect: placeOf(image),
    };
  };

  if (coming && places.name) {
    const at = peeks(coming)
      ? seen(coming, { faint: PEEK_OPACITY, full: 0 })
      : null;
    send({
      faint: faceOf(coming, peekMask(step)),
      fades: { faint: [at?.faint ?? 0, 0], full: [at?.full ?? 0, 1] },
      find: findName,
      full: faceOf(coming),
      laid: places.name,
      start:
        at?.rect ?? pastEdge(places.name, heading === 1 ? -1 : 1, innerWidth),
      to: places.name,
    });
  }
  if (going) {
    const at = seen(going, { faint: 0, full: 1 });
    const to = places.past;
    send({
      faint: faceOf(going, peekMask(back)),
      fades: { faint: [at.faint, to ? PEEK_OPACITY : 0], full: [at.full, 0] },
      find: to ? findPast : null,
      full: faceOf(going),
      laid: at.rect,
      start: at.rect,
      to: to ?? pastEdge(at.rect, heading, innerWidth),
    });
  }
  if (gone && peeks(gone)) {
    const at = seen(gone, { faint: PEEK_OPACITY, full: 0 });
    send({
      faint: faceOf(gone, peekMask(back)),
      fades: { faint: [at.faint, 0], full: [at.full, 0] },
      full: faceOf(gone),
      laid: at.rect,
      start: at.rect,
      to: new DOMRect(
        at.rect.left + heading * at.rect.width * 0.5,
        at.rect.top +
          (places.middle.top + places.middle.height / 2) -
          (row.getBoundingClientRect().top + row.offsetHeight / 2),
        at.rect.width,
        at.rect.height,
      ),
    });
  }
  const arrows = new Map<Step, Mover>();
  for (const at of [side, far]) {
    const link = at?.querySelector<HTMLElement>("a[href]");
    if (!at || !link) continue;
    const mover = from(link);
    const rect =
      mover?.box.getBoundingClientRect() ?? link.getBoundingClientRect();
    const face = link.cloneNode(true) as HTMLElement;
    face.removeAttribute("href");
    face.style.color = getComputedStyle(link).color;
    face.style.opacity = "";
    const which = stepOf(at);
    const middle = places.middle.top + places.middle.height / 2;
    const arrow = send({
      fades: { full: [1, 1] },
      find: () => {
        const found = document.querySelector<HTMLElement>(
          `main [data-beside="${which}"] a[href]`,
        );
        return found && found !== link
          ? { element: found, rect: found.getBoundingClientRect() }
          : null;
      },
      full: face,
      laid: rect,
      start: rect,
      to: new DOMRect(
        rect.left,
        middle - rect.height / 2,
        rect.width,
        rect.height,
      ),
    });
    arrows.set(which, arrow);
    conceal(link);
  }
  for (const image of [
    going,
    ...[coming, gone].map((at) =>
      at?.closest<HTMLElement>("[data-beside-peek]"),
    ),
  ])
    if (image) conceal(image);
  for (const mover of left?.movers ?? []) mover.box.parentElement?.remove();

  const words = lasting(
    main.animate(
      [{ opacity: getComputedStyle(main).opacity }, { opacity: 0 }],
      {
        duration: outMs,
        easing: SOFT,
        fill: "forwards",
      },
    ),
  );
  const moves = [...runs];
  for (const run of moves) run.pause();
  runs.push(words);
  const setOff = () => {
    if (setOffAt !== null || ended) return;
    clearTimeout(starting);
    setOffAt = performance.now();
    for (const mover of movers) mover.settles = setOffAt + reelMs;
    for (const run of moves) if (run.playState === "paused") run.play();
  };
  starting = window.setTimeout(setOff, LIGHT_WAIT_MS);
  const rest = (now: number) =>
    setOffAt === null ? reelMs : setOffAt + reelMs - now;

  const falls = reverse;
  const sheet = sheetFor(stack);
  const lightUp = (made: Live): boolean => {
    const beam: Beam = {
      around: () => lightEdge(step, falls, innerWidth, innerHeight),
      draw: (progress) => {
        if (painted || (falls ? progress > 0 : progress < 1)) return;
        painted = true;
        made.projector.hold(true);
      },
      length: () => reelMs,
    };
    if (falls) stack.root.insertBefore(sheet, top.canvas.parentElement);
    if (!(falls ? top : made).projector[falls ? "unpaint" : "paint"](beam))
      return false;
    sheet.style.visibility = "";
    return true;
  };
  const drawnUp = foretell(picture.path).then(
    (image) =>
      new Promise<void>((resolve) => {
        if (!image || ended || rewinding) {
          failed = !image;
          return resolve();
        }
        const canvas = document.createElement("canvas");
        sheet.append(canvas);
        const made = top.again({
          canvas,
          focus: picture.focus,
          image,
          onFail: () => {
            failed = true;
            resolve();
          },
          onLive: () => {
            if (!live) {
              if (ended || rewinding || hung) return resolve();
              if (lightUp(made)) {
                live = made;
                stack.lives.push(made);
                setOff();
              } else failed = true;
            }
            resolve();
          },
          src,
          stance: top.projector.stance(),
        });
        made.projector.hold(true);
        made.host = sheet;
        if (!failed) fresh = made;
      }),
  );

  const pause = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));
  const ready = Promise.all([
    pause(outMs),
    Promise.race([drawnUp, pause(PICTURE_MS)]),
  ]).then(() => {
    if (!live) failed = true;
    if (!ended && !rewinding) hush();
  });

  const clear = () => {
    clearTimeout(starting);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    setRest(null);
    arrive();
    wake();
    root.removeAttribute(REELING);
    stage.remove();
  };

  const strike = (but: Live | null) => {
    for (const each of new Set([...stack.lives, ...(fresh ? [fresh] : [])]))
      if (each !== but) dispose(each);
  };

  const unveil = () => {
    for (const { target } of movers) if (target) target.style.opacity = "";
  };

  const hang = () => {
    if (hung) return;
    hung = true;
    const lit = document
      .querySelector(`main ${SCREEN}`)
      ?.animate([{ opacity: 1 }, { opacity: 1 }], { duration: SCREEN_HOLD_MS });
    if (lit) lasting(lit);
    held?.cancel();
    live?.projector.rest();
    if (live && awaited()) {
      const own = live;
      deliver();
      own.projector.hold(false);
      strike(own);
      stack.root.remove();
      return;
    }
    const remove = () => {
      strike(null);
      stack.root.remove();
    };
    void stack.root
      .animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: FADE_MS,
        easing: SOFT,
        fill: "both",
      })
      .finished.then(remove, remove);
  };

  const end = () => {
    if (ended) return;
    ended = true;
    clear();
    unveil();
    onEnd();
  };

  const restore = () => {
    if (ended) return;
    end();
    for (const undo of undone) undo();
    for (const run of runs) run.cancel();
    if (hung) return;
    hung = true;
    if (base) {
      if (giveBack(base)) {
        base.projector.hold(false);
        strike(base);
      } else strike(null);
      stack.root.remove();
      return;
    }
    if (awaited()) {
      deliver();
      top.projector.hold(false);
      strike(top);
    } else strike(null);
    stack.root.remove();
  };

  const giveUp = () => {
    if (ended || rewinding) return;
    if (claimed || !main.isConnected) {
      hang();
      return end();
    }
    rewinding = true;
    clearTimeout(timer);
    clearTimeout(starting);
    const back =
      setOffAt === null
        ? runs.filter((run) => !moves.includes(run))
        : [...runs];
    for (const run of back) run.reverse();
    if (live && falls) top.projector.rest();
    else if (live) {
      const gone = lasting(
        sheet.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: FADE_MS,
          easing: SOFT,
          fill: "forwards",
        }),
      );
      runs.push(gone);
      back.push(gone);
    }
    void Promise.allSettled(back.map((run) => run.finished)).then(restore);
  };

  const wait = (ms: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(giveUp, ms);
  };

  const placed = new Map<Mover, Placing>();
  const seek = (now: number) => {
    for (const mover of movers) {
      if (!mover.find) continue;
      if (mover.target && !mover.target.isConnected) mover.target = null;
      const found = mover.find();
      if (!found) continue;
      if (!mover.target) {
        mover.target = found.element;
        found.element.style.opacity = "0";
      }
      const to = placing(mover.base, mover.base, down(found.rect, scrollY));
      const off = correction(mover.move, to);
      const last = placed.get(mover) ?? STILL;
      if (
        Math.abs(off.scale - last.scale) < 0.001 &&
        Math.hypot(off.x - last.x, off.y - last.y) < 0.5
      )
        continue;
      placed.set(mover, off);
      const ms = Math.max(SETTLE_MS, mover.settles - now);
      mover.settles = now + ms;
      correct(mover.box, off, ms);
    }
  };

  const enter = (element: HTMLElement, px: number, delay: number) =>
    lasting(
      element.animate(
        [
          { opacity: 0, transform: `translateX(${px}px)` },
          { opacity: getComputedStyle(element).opacity, transform: "none" },
        ],
        {
          delay,
          duration: Math.max(SIDE_MS, rest(performance.now())),
          easing: EASE_ON,
          fill: "backwards",
        },
      ),
    );

  const dress = (now: number) => {
    const row = rowNow();
    if (!row?.querySelector("[data-beside]") && now - claimedAt < SIDES_MS)
      return;
    dressed = true;
    row?.setAttribute("data-dressed", "");
    const linkOf = (which: Step) =>
      row?.querySelector<HTMLElement>(`[data-beside="${which}"] a`);
    const late = Math.max(0, wordsAt - now);
    const peek = row?.querySelector<HTMLElement>(
      `[data-beside="${step}"] [data-beside-peek]`,
    );
    if (peek) enter(peek, -heading * SIDE_PX, late * 0.5);
    for (const which of [step, back]) {
      const link = linkOf(which);
      const arrow = arrows.get(which);
      if (link && !arrow) enter(link, 0, late);
      if (!link && arrow)
        lasting(
          arrow.box.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: FADE_MS,
            easing: SOFT,
            fill: "forwards",
          }),
        );
    }
    if (focused) (linkOf(step) ?? linkOf(back))?.focus({ preventScroll: true });
  };

  const press = () => {
    if (!queued || !claimed) return;
    const link = document.querySelector<HTMLElement>(
      `main [data-beside="${queued}"] a[href]`,
    );
    queued = null;
    link?.click();
  };

  const tick = (now: number) => {
    if (ended) return;
    frame = requestAnimationFrame(tick);
    if (!claimed) {
      if (main.isConnected || document.querySelector("[data-loading]"))
        lostAt = 0;
      else if (!lostAt) lostAt = now;
      else if (now - lostAt > LOST_MS) giveUp();
      return;
    }
    if (scrollY <= 1) atHead = true;
    if (!dressed) dress(now);
    seek(now);
    if (atHead) {
      const y = `0px ${-scrollY}px`;
      stage.style.translate = y;
      stack.root.style.translate = y;
    }
    if (queued && dressed) return press();
    if (!hung) {
      if (live) {
        if (painted && (awaited() || backdropReady())) hang();
      } else if (backdropReady()) hang();
    }
    if (
      hung &&
      dressed &&
      setOffAt !== null &&
      movers.every(({ settles }) => now >= settles)
    )
      end();
  };
  frame = requestAnimationFrame(tick);
  wait(UNCLAIMED_MS);

  return {
    claim() {
      if (ended) return () => {};
      claimed = true;
      const now = performance.now();
      if (live) offer(live);
      held =
        document
          .querySelector(`main ${SCREEN}`)
          ?.animate([{ opacity: 0 }, { opacity: 0 }], {
            duration: 1,
            fill: "both",
          }) ?? null;
      const late = Math.max(0, wordsAt - now);
      setRest(now + late);
      for (const page of document.querySelectorAll<HTMLElement>(
        "[data-entrance]",
      )) {
        page.dataset.carried = "reel";
        if (reverse && !left) page.dataset.rewound = "";
        else delete page.dataset.rewound;
        page.style.setProperty("--page-delay", `${Math.round(late)}ms`);
      }
      const rowIn = rowNow();
      const name = rowIn?.querySelector<HTMLElement>(
        '[data-scene-part="masthead"]',
      );
      if (name) {
        name.style.animation = "none";
        if (!nameIn(rowIn)) enter(name, -heading * SIDE_PX * 2, 0);
      }
      claimedAt = now;
      dress(now);
      seek(now);
      wait(PATIENCE_MS);
      return () => {
        if (ended) return;
        claimed = false;
        wait(LOST_MS);
      };
    },
    claimed: () => claimed,
    drop() {
      if (ended) return;
      if (!claimed) return restore();
      hang();
      end();
    },
    giveUp,
    path,
    queue(next) {
      queued = queued === otherStep(next) ? null : next;
    },
    ready,
    reels: true,
    yield() {
      if (ended || hung || !claimed || !live) return null;
      hung = true;
      ended = true;
      cancelAnimationFrame(frame);
      clearTimeout(starting);
      clearTimeout(timer);
      setRest(null);
      arrive();
      onEnd();
      return { movers, stack };
    },
  };
}
