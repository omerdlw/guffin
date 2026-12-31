import { nameSpan, partName } from "@guffin/shared/features/person/headline";
import { RADIUS, Z_INDEX } from "@/design/tokens/shape";
import { bezier } from "@/motion/core/math";
import { cssCurve, PASSAGES, mirrored } from "@/motion/core/passage";
import { book, light, standing } from "@/motion/webgl/beam";
import { type Box, dusk, IN, OUT, type Phase } from "@/motion/webgl/dusk";
import { PLAIN_HUES } from "@/motion/webgl/hues";
import { hungIn } from "@/motion/webgl/loan";
import { loadProjection } from "@/motion/webgl/projection";
import { LEAST, linkFor, onShow, openCard, pictureOf } from "./berth";
import { DISSOLVE, SCREEN, SCREEN_HOLD_MS } from "./carry";
import {
  hush,
  inView,
  litAtOnce,
  relight,
  sceneIsBack,
  sceneNow,
  sink,
} from "./drop";
import { huesOf } from "./lamp";
import {
  type Homing,
  homing,
  isWhole,
  restoreWords,
  rewindWords,
} from "./rewind";

const PACE = PASSAGES.person;
const CLOSE_MS = PACE.exit;
const TRAVEL_MS = PACE.exit;
const HALO_AT_MS = 440;
const HALO_MS = 680;
const DARK_MS = PACE.exit * 0.92;
const HOLD_MS = 120;
const REOPEN_MS = 1500;
const HAND_OVER_MS = 220;
const HALO_OUT_MS = 1100;
const LEAD_MS = 60;
const DOCK_BACK = 0.6;
const DOCK_AT = 0.45;
const CORRECT_MS = 320;
const OFF_PX = 1;
const CHANGE_MS = 520;
const GIVE_WAY_AT_MS = 500;
const GIVE_WAY_MS = 260;
const FADE_MS = 320;
const CALM_FRAMES = 4;
const CALM_FRAME_MS = 26;
const CALM_WITHIN_MS = 350;
const SCENE_MS = 2000;
const PATIENCE_MS = 9000;
const STILL_FRAMES = 3;
const FIND_MS = 350;
const WIDE_QUERY = "(min-width: 1024px)";
const WIDE = { share: 0.28, under: 10, width: 16 } as const;
const NARROW = { share: 0.22, under: 25.75, width: 11 } as const;
const OVER_PORTRAIT = 6;
const NAME = { gap: [1.25, 0.022, 2.25], side: 2, size: 13 } as const;
const CORNER = RADIUS.md;
const TRAVEL_CURVE = [0.5, 0, 0.12, 1] as const;
const TRAVEL_BACK_CURVE = mirrored(TRAVEL_CURVE);
const travelled = bezier(...TRAVEL_CURVE);
const travelledBack = bezier(...TRAVEL_BACK_CURVE);
const CLOSE_CURVE = [0.4, 0, 0.35, 1] as const;
const OPEN_CURVE = [0.35, 0.1, 0.3, 1] as const;
const CLOSING = bezier(...CLOSE_CURVE);
const OPENING = bezier(...OPEN_CURVE);
const CLOSING_BACK = bezier(...mirrored(OPEN_CURVE));
const OPENING_BACK = bezier(...mirrored(CLOSE_CURVE));
const FALL_LATE_MS = 700;
const TILT = 6;
const LEAN = 3;
const NEARER = 1.05;
const FOUND_WIDTH = 56;
const FOUND_CORNER = RADIUS.xs;
const OWN = { height: 600, width: 400 } as const;
const NOBODY = "solar:user-bold";
const NOBODY_SIZE = 40 * (OWN.width / (WIDE.width * 16));
const LIGHT = "data-hand-light";
const FALLING = "data-falling";
const PORTRAIT = 'main [data-scene-part="portrait"]';
const TIP = '[data-scene-part="tip"]';

export interface Framed extends Homing {
  claim: () => () => void;
  drop: () => void;
  giveUp: () => void;
  hold: () => Held | null;
  path: string;
  ready: Promise<void>;
  whole: boolean;
}

interface Held {
  path: string;
  phase: Phase;
  photo: Source | null;
}

export function fitted(
  own: { height: number; width: number },
  box: Box,
  radius: number,
  [px, py]: readonly [number, number],
  seen: Box = box,
): { clip: string; transform: string } {
  const scale = Math.max(box.width / own.width, box.height / own.height);
  const x = box.left - (own.width * scale - box.width) * px;
  const y = box.top - (own.height * scale - box.height) * py;
  const left = (seen.left - x) / scale;
  const top = (seen.top - y) / scale;
  const right = own.width - left - seen.width / scale;
  const bottom = own.height - top - seen.height / scale;
  return {
    clip: `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius / scale}px)`,
    transform: `translate(${x}px, ${y}px) scale(${scale})`,
  };
}

const FRAMES = 8;

function cornerOf(image: Element): number {
  for (
    let node: Element | null = image, up = 0;
    node && up < FRAMES;
    node = node.parentElement, up++
  ) {
    const radius = parseFloat(getComputedStyle(node).borderRadius);
    if (radius > 0) return radius;
  }
  return 0;
}

const positionOf = (image: Element): [number, number] => {
  const [x, y] = getComputedStyle(image)
    .objectPosition.split(" ")
    .map((part) => (part.endsWith("%") ? parseFloat(part) / 100 : 0.5));
  return [x ?? 0.5, y ?? 0.5];
};

interface Place {
  box: Box;
  corner: number;
  full?: Box;
  position: readonly [number, number];
}

function seenOf(image: Element): Box {
  const full = image.getBoundingClientRect();
  let { bottom, left, right, top } = full;
  for (
    let node = image.parentElement, up = 0;
    node && up < FRAMES;
    node = node.parentElement, up++
  ) {
    if (getComputedStyle(node).overflowX !== "visible") {
      const cut = node.getBoundingClientRect();
      left = Math.max(left, cut.left);
      right = Math.min(right, cut.right);
      top = Math.max(top, cut.top);
      bottom = Math.min(bottom, cut.bottom);
    }
    if (node.matches("a")) break;
  }
  return right > left && bottom > top
    ? { height: bottom - top, left, top, width: right - left }
    : full;
}

const placeOf = (image: Element): Place => ({
  box: seenOf(image),
  full: image.getBoundingClientRect(),
  corner: cornerOf(image),
  position: positionOf(image),
});

const faces = new Map<string, Pick<Source, "own" | "src">>();

interface Seat {
  box: Box;
  window: string;
}

const seats = new Map<string, Seat>();
let known: Seat | null = null;
const windowSize = () => `${innerWidth}x${innerHeight}`;

const nameOn = (link: HTMLElement | null): string =>
  (
    link?.getAttribute("aria-label")?.split(",")[0] ??
    link?.textContent ??
    ""
  ).trim();

export function shiftOf(
  name: string,
  portrait: number,
  page: number,
  rem: number,
): number {
  const sides = partName(name);
  if (!sides) return 0;
  const [before, after] = sides.map(nameSpan) as [number, number];
  const [least, share, most] = NAME.gap;
  const gap = Math.min(most * rem, Math.max(least * rem, share * page));
  const room = page - 2 * NAME.side * rem - portrait - 2 * gap;
  const size = Math.min(NAME.size * rem, room / (before + after));
  return ((before - after) * size) / 2;
}

function foresee(path: string, name: string): Box {
  const own = seats.get(path);
  if (own?.window === windowSize()) return own.box;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const isWide = matchMedia(WIDE_QUERY).matches;
  const middle = (width: number) =>
    (document.documentElement.clientWidth - width) / 2 +
    (isWide ? shiftOf(name, width, innerWidth, rem) : 0);
  if (known?.window === windowSize())
    return { ...known.box, left: middle(known.box.width) };
  const seat = isWide ? WIDE : NARROW;
  const width = Math.min(seat.width * rem, seat.share * innerHeight);
  const height = width * 1.5;
  return {
    height,
    left: middle(width),
    top: Math.max(OVER_PORTRAIT * rem, innerHeight - seat.under * rem - height),
    width,
  };
}

const offBy = (a: Box, b: Box): number =>
  Math.max(
    Math.abs(a.left - b.left),
    Math.abs(a.top - b.top),
    Math.abs(a.width - b.width),
  );

interface Source {
  appears: boolean;
  original: HTMLElement | null;
  own: { height: number; width: number };
  place: Place;
  src: string | null;
}

const sourceOf = (node: HTMLElement): Source => {
  const image =
    node instanceof HTMLImageElement && node.naturalWidth > 0 ? node : null;
  return {
    appears: false,
    original: node,
    own: image
      ? { height: image.naturalHeight, width: image.naturalWidth }
      : OWN,
    place: placeOf(node),
    src: image ? image.currentSrc || image.src : null,
  };
};

const foundAt = (box: Box): Place => ({
  box: {
    height: FOUND_WIDTH * 1.5,
    left: box.left + (box.width - FOUND_WIDTH) / 2,
    top: box.top + box.height / 2 - FOUND_WIDTH * 0.75,
    width: FOUND_WIDTH,
  },
  corner: FOUND_CORNER,
  position: [0.5, 0.5],
});

function photoFor(path: string, link: HTMLElement | null, at: Box): Source {
  const image = pictureOf(path, link);
  if (image) return sourceOf(image);
  const named = link?.dataset.tipImage ?? null;
  const tip = document.querySelector<HTMLElement>(TIP);
  const shown = tip?.querySelector("img");
  if (
    tip &&
    shown &&
    named &&
    shown.src === new URL(named, location.href).href &&
    shown.naturalWidth > 0 &&
    Number(getComputedStyle(tip).opacity) > 0.1
  )
    return { ...sourceOf(shown), original: tip };
  const stand = link?.querySelector("iconify-icon")?.parentElement;
  const box = stand?.getBoundingClientRect();
  if (!named && stand && box && Math.min(box.width, box.height) >= LEAST)
    return { ...sourceOf(stand), original: null };
  return {
    appears: true,
    original: null,
    own: OWN,
    place: foundAt(at),
    src: named,
  };
}

function recalledOf(path: string, portrait: HTMLElement): Source {
  const seat = foresee(path, "");
  const inside = seat.top >= 0 && seat.top + seat.height <= innerHeight;
  return {
    ...sourceOf(portrait),
    appears: true,
    original: null,
    place: {
      box: inside ? seat : { ...seat, top: (innerHeight - seat.height) / 2 },
      corner: CORNER,
      position: [0.5, 0.5],
    },
  };
}

interface Photo {
  fade: (to: 0 | 1, ms: number, delay?: number) => Promise<unknown>;
  yield: (ms: number) => void;
  go: (
    to: Place,
    ms: number,
    how?: { back?: boolean; slides?: boolean },
  ) => void;
  node: HTMLElement;
  held: () => Source;
  now: () => Box;
  src: string | null;
}

function photoOf({ appears, own, place, src }: Source, over: boolean): Photo {
  const air = document.createElement("div");
  const card = document.createElement("div");
  const lay = ({ box, corner, full = box, position }: Place) =>
    fitted(own, full, corner, position, box);
  const start = lay(place);
  let trip = {
    began: 0,
    ease: travelled,
    from: place.box,
    ms: 1,
    to: place.box,
  };
  let moving: Animation | null = null;

  air.setAttribute("aria-hidden", "true");
  Object.assign(air.style, {
    inset: "0",
    pointerEvents: "none",
    position: "fixed",
    willChange: "transform",
    zIndex: String(over ? Z_INDEX.TOOLTIP + 1 : Z_INDEX.DOCK_BACKDROP - 1),
  });
  Object.assign(card.style, {
    background:
      "linear-gradient(var(--color-ui-control), var(--color-ui-control)), var(--color-ui-background)",
    clipPath: start.clip,
    color: "var(--color-ui-foreground-muted)",
    display: "grid",
    height: `${own.height}px`,
    left: "0px",
    placeItems: "center",
    position: "absolute",
    top: "0px",
    transform: start.transform,
    transformOrigin: "0 0",
    width: `${own.width}px`,
    willChange: "transform, clip-path, opacity",
  });
  if (src) {
    const face = document.createElement("img");
    face.alt = "";
    face.decoding = "sync";
    face.src = src;
    Object.assign(face.style, {
      display: "block",
      height: "100%",
      maxWidth: "none",
      objectFit: "cover",
      width: "100%",
    });
    card.append(face);
  } else {
    const icon = document.createElement("iconify-icon");
    icon.setAttribute("icon", NOBODY);
    icon.setAttribute("noobserver", "");
    icon.style.fontSize = `${NOBODY_SIZE}px`;
    icon.style.opacity = "0.6";
    card.append(icon);
  }
  air.append(card);
  document.body.append(air);

  const quiet = (animation: Animation) => {
    animation.finished.catch(() => {});
  };
  const fade: Photo["fade"] = (to, ms, delay = 0) =>
    card.animate(
      to ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }],
      {
        delay,
        duration: ms,
        easing: DISSOLVE,
        fill: to ? "backwards" : "both",
      },
    ).finished;
  if (appears) void fade(1, FADE_MS).catch(() => {});

  const now = () => {
    const t = trip.ease((performance.now() - trip.began) / trip.ms);
    const between = (side: keyof Box) =>
      trip.from[side] + (trip.to[side] - trip.from[side]) * t;
    return {
      height: between("height"),
      left: between("left"),
      top: between("top"),
      width: between("width"),
    };
  };

  return {
    fade,
    held: () => ({
      appears: false,
      original: null,
      own,
      place: { box: now(), corner: CORNER, position: [0.5, 0.5] },
      src,
    }),
    go(to, ms, { back = false, slides = false } = {}) {
      const old = now();
      const { clipPath, transform } =
        moving?.playState === "running" ? getComputedStyle(card) : card.style;
      const from = { clipPath, transform };
      moving?.cancel();
      const end = lay(to);
      trip = {
        began: performance.now(),
        ease: back ? travelledBack : travelled,
        from: old,
        ms,
        to: to.box,
      };
      card.style.clipPath = end.clip;
      card.style.transform = end.transform;
      moving = card.animate(
        [from, { clipPath: end.clip, transform: end.transform }],
        {
          duration: ms,
          easing: cssCurve(back ? TRAVEL_BACK_CURVE : TRAVEL_CURVE),
        },
      );
      quiet(moving);
      if (slides) return;
      const { height, left, top, width } = to.box;
      air.style.transformOrigin = `${left + width / 2}px ${top + height / 2}px`;
      const side = Math.max(
        -1,
        Math.min(1, (left - old.left) / (innerWidth / 3)),
      );
      const up = top > old.top ? -1 : 1;
      const flat =
        "perspective(1400px) rotateX(0deg) rotateY(0deg) rotateZ(0deg) scale(1)";
      quiet(
        air.animate(
          [
            { easing: "cubic-bezier(0.35, 0, 0.35, 1)", transform: flat },
            {
              easing: "cubic-bezier(0.35, 0, 0.2, 1)",
              offset: 0.4,
              transform: `perspective(1400px) rotateX(${TILT * up}deg) rotateY(${side * TILT}deg) rotateZ(${side * LEAN}deg) scale(${NEARER})`,
            },
            { transform: flat },
          ],
          { duration: ms },
        ),
      );
    },
    node: air,
    now,
    src,
    yield: (ms) =>
      quiet(
        card.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: ms,
          easing: DISSOLVE,
          fill: "both",
        }),
      ),
  };
}

function hide(image: HTMLElement | null): () => void {
  const hidden = image?.animate([{ opacity: 0 }, { opacity: 0 }], {
    duration: PATIENCE_MS * 2,
  });
  hidden?.finished.catch(() => {});
  return () => hidden?.cancel();
}

const portraitNow = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(`${PORTRAIT} img`) ??
  document.querySelector<HTMLElement>(PORTRAIT);

const inWindow = (node: HTMLElement): boolean => {
  if (node instanceof HTMLImageElement) return onShow(node);
  const { bottom, top, width } = node.getBoundingClientRect();
  return width > 0 && bottom > 0 && top < innerHeight;
};

function timeWords(): void {
  for (const page of document.querySelectorAll<HTMLElement>("[data-entrance]"))
    page.style.setProperty("--page-delay", `${LEAD_MS}ms`);
}

const HALO_BACK_MS = (HALO_OUT_MS * PACE.rewind) / PACE.enter;

export function unlight(near: () => void): boolean {
  const portrait = portraitNow();
  const scene = inView() ? sceneNow() : null;
  if (!portrait || !scene || !inWindow(portrait)) return false;
  let rise: ReturnType<typeof sink> | null = null;
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    near();
  };
  const falls = hungIn(scene)?.projector.fall({
    around: () => portrait.getBoundingClientRect(),
    draw(progress) {
      if (progress <= DOCK_BACK) rise ??= sink();
      if (progress * PACE.rewind <= HALO_BACK_MS) end();
    },
    length: () => PACE.rewind,
  });
  if (!falls) return false;
  if (isWhole()) {
    const page = document.querySelector<HTMLElement>("[data-entrance]");
    if (page) page.dataset.framed = "";
    timeWords();
  }
  rewindWords();
  setTimeout(end, PACE.rewind + FALL_LATE_MS);
  return true;
}

export function frame(
  {
    back,
    before,
    dark = false,
    from,
    link,
    path,
    pressed,
  }: {
    back: boolean;
    before: Held | null;
    dark?: boolean;
    from: string;
    link: HTMLElement | null;
    path: string;
    pressed?: DOMRect;
  },
  onEnd: () => void,
): Framed {
  const root = document.documentElement;
  const toPerson = !back;
  const old = document.querySelector("main");
  const began = performance.now();
  const portrait = portraitNow();
  const leaving = portrait && inWindow(portrait) ? portrait : null;
  const middle = new DOMRect(innerWidth / 2, innerHeight / 2, 0, 0);
  const way =
    link ??
    (toPerson ? (linkFor(path)?.closest<HTMLElement>("a") ?? null) : null);
  const focus: Box = leaving
    ? leaving.getBoundingClientRect()
    : toPerson
      ? foresee(path, nameOn(way))
      : middle;
  const face = faces.get(path);
  let coming: Source | null = null;
  if (toPerson && way)
    coming = photoFor(path, way, pressed ?? way.getBoundingClientRect());
  else if (toPerson && face)
    coming = {
      ...face,
      appears: true,
      original: null,
      place: { box: focus, corner: CORNER, position: [0.5, 0.5] },
    };
  const same = before?.path === path;
  if (toPerson && same && before.photo)
    coming = { ...before.photo, original: coming?.original ?? null };
  const came = link !== null;
  const over = Boolean(link && !link.closest("main"));

  const recalled =
    !toPerson && !before && !leaving && portrait
      ? recalledOf(from, portrait)
      : null;
  const origin =
    (same ? null : before?.photo) ?? (leaving ? sourceOf(leaving) : recalled);
  const last = origin && photoOf(origin, over);
  let photo = coming && photoOf(coming, over);
  const lead = photo ?? last;
  const night = dusk(
    lead ? lead.now : () => focus,
    dark
      ? {
          hues: PLAIN_HUES.flat(),
          values: { clear: 0, edge: 0, fade: 0, halo: 0, reach: IN },
        }
      : before?.phase,
  );
  night.node.style.zIndex = String(
    over ? Z_INDEX.TOOLTIP + 1 : Z_INDEX.DOCK_BACKDROP - 1,
  );
  (last ?? photo)?.node.before(night.node);
  if (!night.node.isConnected) document.body.append(night.node);
  const shown = [hide(leaving), hide(coming?.original ?? null)];
  let dyed = false;
  const dye = (src: string | null | undefined) => {
    if (src) void huesOf(src).then((hues) => hues && !dyed && night.dye(hues));
  };
  dye(lead?.src);

  let seat: HTMLElement | null = null;
  let unhide = () => {};
  let ended = false;
  let ticking = 0;
  let depart = () => {};
  const ready = new Promise<void>((resolve) => {
    depart = resolve;
  });
  const timers = new Set<number>();
  const after = (ms: number, then: () => void) => {
    timers.add(
      window.setTimeout(() => {
        if (!ended) then();
      }, ms),
    );
  };

  const lightFrom = () =>
    (seat ?? photo?.node)?.isConnected && seat
      ? seat.getBoundingClientRect()
      : focus;
  let lit = false;
  const unbook = toPerson
    ? book({
        around: lightFrom,
        draw: (progress) => {
          if (ended) return;
          rise(progress, DOCK_BACK);
        },
        length: () => (lit ? PACE.enter : 0),
        ready: (hues) => {
          dyed = hues !== null;
          if (hues) night.dye(hues);
        },
      })
    : () => {};
  if (toPerson) void loadProjection().catch(() => {});

  root.setAttribute(FALLING, "");
  let rise = back && !dark ? () => {} : sink();

  const free = () => {
    root.removeAttribute(FALLING);
    root.removeAttribute(LIGHT);
  };
  let carrying = lead;
  const remove = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(ticking);
    for (const timer of timers) clearTimeout(timer);
    depart();
    if (!lit) unbook();
    rise(1);
    free();
    unhide();
    for (const show of shown) show();
    for (const node of [last?.node, photo?.node]) node?.remove();
    night.remove();
    onEnd();
  };
  const open = (ms: number, ease = OPENING) => {
    free();
    if (back) {
      night.to({ fade: 0 }, { ease, ms });
      night.to({ edge: 0, halo: 0 }, { ms: ms * 0.4 });
    } else {
      night.to({ reach: OUT() }, { ease, ms });
      night.to({ edge: 1 }, { ms: ms * 0.3 });
      night.to({ halo: 0 }, { ms: ms * 0.7 });
      after(ms * 0.6, () => night.to({ edge: 0 }, { ms: ms * 0.4 }));
    }
    after(ms * DOCK_AT, () => rise(1));
    after(ms, remove);
  };
  const giveUp = () => {
    if (ended) return;
    cancelAnimationFrame(ticking);
    for (const timer of timers) clearTimeout(timer);
    depart();
    if (back) {
      restoreWords();
      relight();
    }
    for (const one of [last, photo]) void one?.fade(0, FADE_MS).catch(() => {});
    after(FADE_MS, () => {
      carrying = null;
      unhide();
      for (const show of shown) show();
    });
    open(REOPEN_MS);
  };

  const giveWay = (carried: Photo | null, gone = false) => {
    carrying = null;
    if (!gone) unhide();
    unhide = () => {};
    carried?.yield(GIVE_WAY_MS);
  };

  const unveil = (carried: Photo | null, paints: boolean) => {
    const page = document.querySelector<HTMLElement>("[data-entrance]");
    if (page && toPerson) {
      page.dataset.framed = "";
      if (!document.querySelector("main [data-backdrop][data-ready]"))
        page.dataset.unlit = "";
    }
    void document
      .querySelector(`main ${SCREEN}`)
      ?.animate([{ opacity: 1 }, { opacity: 1 }], { duration: SCREEN_HOLD_MS })
      .finished.catch(() => {});
    if (carried) night.to({ clear: 1 }, { ms: GIVE_WAY_AT_MS / 2 });
    after(GIVE_WAY_AT_MS, () => giveWay(carried));
    if (!paints) {
      unbook();
      return open(PACE.enter);
    }
    timeWords();
    lit = true;
    free();
    night.to({ fade: 0 }, { ms: HAND_OVER_MS });
    night.to({ halo: 0 }, { delay: HAND_OVER_MS, ms: HALO_OUT_MS });
    after(LEAD_MS, () => {
      if (!light()) rise(1);
    });
    after(PACE.enter, remove);
  };
  let calm = 0;
  let stoodAt = 0;
  let seenAt = began;
  const whenLit = (carried: Photo | null) => {
    const asked = performance.now();
    const look = (now: number) => {
      const waited = performance.now() - asked;
      calm = now - seenAt < CALM_FRAME_MS ? calm + 1 : 0;
      seenAt = now;
      if (standing()) stoodAt ||= now;
      const scene = document.querySelector("main [data-backdrop]");
      const isReady = scene?.matches("[data-ready]") ?? false;
      if (toPerson && scene && !isReady && waited < SCENE_MS) {
        ticking = requestAnimationFrame(look);
        return;
      }
      if (
        toPerson &&
        calm < CALM_FRAMES &&
        (!stoodAt || now - stoodAt < CALM_WITHIN_MS) &&
        waited < SCENE_MS
      ) {
        ticking = requestAnimationFrame(look);
        return;
      }
      unveil(carried, toPerson && isReady && standing());
    };
    ticking = requestAnimationFrame(look);
  };

  const comeHome = (node: HTMLElement | null) => {
    litAtOnce();
    const isPicture = node instanceof HTMLImageElement;
    if (node) {
      const place = placeOf(node);
      last?.go(isPicture ? place : foundAt(place.box), PACE.home, {
        back: true,
      });
    }
    if (!isPicture)
      void last
        ?.fade(0, PACE.home / 2, node ? PACE.home / 2 : 0)
        .catch(() => {});
    open(PACE.home, OPENING_BACK);
  };

  const settle = (node: HTMLElement | null) => {
    if (back) return comeHome(node);
    if (!node) {
      carrying = null;
      void last?.fade(0, CHANGE_MS).catch(() => {});
      return whenLit(null);
    }
    const place = placeOf(node);
    known = { box: place.box, window: windowSize() };
    seats.set(path, known);
    const own = sourceOf(node);
    faces.set(path, { own: own.own, src: own.src });
    if (!photo || (own.src && !photo.src)) {
      const late = photo ?? last;
      photo = photoOf(own, over);
      void photo.fade(1, CHANGE_MS, CHANGE_MS / 3).catch(() => {});
      void late?.fade(0, CHANGE_MS).catch(() => {});
      unhide();
      unhide = hide(node);
      dye(own.src);
    } else if (offBy(place.box, focus) > OFF_PX)
      photo.go(place, CORRECT_MS, { slides: true });
    carrying = photo;
    night.follow(photo.now);
    return whenLit(photo);
  };

  let since = 0;
  let still = 0;
  let stood = "";
  let opened = false;
  let claimed = false;
  const watch = (now: number) => {
    ticking = requestAnimationFrame(watch);
    const main = document.querySelector("main");
    if (
      !main ||
      (main === old && !claimed) ||
      main.getAttribute("aria-busy") === "true"
    )
      return;
    if (!since) {
      since = now;
      if (!came && scrollY < innerHeight / 2) hush();
    }
    if (!toPerson && !opened) {
      opened = true;
      openCard(from);
    }
    const waited = now - since;
    if (back && !sceneIsBack(waited)) return;
    if (!seat?.isConnected) {
      unhide();
      seat = toPerson ? portraitNow() : linkFor(from);
      if (seat && (toPerson ? photo : seat instanceof HTMLImageElement))
        unhide = hide(seat);
      still = 0;
    }
    if (!seat) {
      if (waited < FIND_MS) return;
      cancelAnimationFrame(ticking);
      return settle(null);
    }
    const { left, top, width } = seat.getBoundingClientRect();
    const at = [left, top, width].map(Math.round).join();
    still = at === stood ? still + 1 : 0;
    stood = at;
    if (still < STILL_FRAMES) return;
    const loaded =
      !(seat instanceof HTMLImageElement) ||
      (seat.complete && seat.naturalWidth > 0);
    if (!loaded && waited < SCENE_MS) return;
    cancelAnimationFrame(ticking);
    settle(seat);
  };

  photo?.go({ box: focus, corner: CORNER, position: [0.5, 0.5] }, TRAVEL_MS);
  if (photo) void last?.fade(0, CHANGE_MS, TRAVEL_MS * 0.3).catch(() => {});
  const home = homing(path, 0, {
    isOver: () => ended || !back || since > 0,
    stop: giveUp,
  });
  const lightLeft = before
    ? Math.max(0, (before.phase.values.reach - IN) / (OUT() - IN))
    : 1;
  const closeMs = back ? PACE.rewind : Math.max(HOLD_MS, CLOSE_MS * lightLeft);
  const goneMs = dark
    ? HALO_BACK_MS
    : back
      ? PACE.rewind
      : Math.max(HOLD_MS, DARK_MS * lightLeft);
  if (dark) {
    night.to({ halo: 1 }, { ms: HALO_BACK_MS - HAND_OVER_MS });
    night.to(
      { fade: 1 },
      { delay: HALO_BACK_MS - HAND_OVER_MS, ms: HAND_OVER_MS },
    );
  } else {
    night.to({ clear: 0 }, { ms: HOLD_MS });
    night.to(
      { reach: IN },
      { ease: back ? CLOSING_BACK : CLOSING, ms: closeMs },
    );
    night.to({ edge: lightLeft }, { ms: closeMs * 0.4 });
    if (lead)
      night.to(
        { halo: 1 },
        back
          ? { delay: closeMs * 0.3, ms: closeMs * 0.7 }
          : { delay: HALO_AT_MS * lightLeft, ms: HALO_MS },
      );
    after(closeMs * 0.6, () => night.to({ edge: 0 }, { ms: closeMs * 0.4 }));
    if (back) {
      rewindWords();
      after(PACE.rewind * (1 - DOCK_AT), () => {
        rise = sink();
      });
    }
  }
  after(goneMs, () => {
    root.setAttribute(LIGHT, "");
    requestAnimationFrame(() => {
      if (!ended && toPerson && came) hush();
      depart();
      if (!ended) ticking = requestAnimationFrame(watch);
    });
  });
  after(goneMs + PATIENCE_MS, () => {
    if (!since) giveUp();
  });

  return {
    callOff: home.callOff,
    claim() {
      claimed = true;
      return () => {};
    },
    drop: remove,
    giveUp,
    hold() {
      if (ended || lit) return null;
      const held = {
        path: home.goal.path,
        phase: night.at(),
        photo: carrying?.held() ?? null,
      };
      remove();
      return held;
    },
    get path() {
      return home.goal.path;
    },
    ready,
    retarget: home.retarget,
    whole: back,
  };
}
