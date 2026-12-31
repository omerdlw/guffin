import { RADIUS, Z_INDEX } from "@/design/tokens/shape";
import { type Box, contains, grown } from "./physics";
import type { CursorMode } from "./props";

export type HandMode = "carry" | "drop" | "grab" | "refuse";
export type Mode = Exclude<CursorMode, "none"> | HandMode;

export interface Target {
  corner: number;
  element: HTMLElement | null;
  hidden: boolean;
  label: string;
  link: boolean;
  measure: (() => Box) | null;
  mode: Mode;
  pad: number;
}

const TEXT_INPUT =
  "input:not([type=button],[type=checkbox],[type=file],[type=image],[type=radio],[type=range],[type=reset],[type=submit]), textarea, [contenteditable=''], [contenteditable='true']";

const OWNER = [
  "[data-cursor]",
  "[data-dragging]",
  TEXT_INPUT,
  "button",
  "a[href]",
  "summary",
  "label",
  "select",
  ...[
    "button",
    "link",
    "tab",
    "option",
    "menuitem",
    "menuitemradio",
    "menuitemcheckbox",
    "switch",
    "checkbox",
    "radio",
    "combobox",
    "slider",
  ].map((role) => `[role="${role}"]`),
  "[aria-haspopup]:not([aria-haspopup='false'])",
].join(", ");

const THUMBED =
  "[role='radiogroup'] [role='radio'], [role='switch'], [role='slider']";

const TOP_LAYER = ":popover-open, :modal";

const LINK = "a[href], [role='link']";
const THUMB_TRACK = "[role='radiogroup'], [role='switch'], [role='slider']";

const FRAME = "[data-cursor-frame]";

const MODES = new Set<string>([
  "action",
  "blocked",
  "card",
  "drag",
  "idle",
  "inside",
  "point",
  "text",
]);

const LABELS: Partial<Record<Mode, string>> = { card: "View", drag: "Drag" };

const SNAP_MAX = [560, 280] as const;
const ROW_MAX = [960, 120] as const;

const PAD = { action: 7, card: 4, snug: 4 } as const;

const FREE = (mode: Mode, element: HTMLElement | null = null): Target => ({
  corner: 0,
  element,
  hidden: false,
  label: LABELS[mode] ?? "",
  link: false,
  measure: null,
  mode,
  pad: 0,
});

const HIDDEN = (element: HTMLElement | null): Target => ({
  ...FREE("idle", element),
  hidden: true,
});

function layerOf(from: Element): HTMLElement | null {
  for (let node: Element | null = from; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (
      node.matches(TOP_LAYER) ||
      (style.position !== "static" &&
        Number.parseInt(style.zIndex, 10) >= Z_INDEX.DOCK_BACKDROP)
    )
      return node instanceof HTMLElement ? node : null;
  }
  return null;
}

function clippersOf(element: HTMLElement): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (
    let node = element.parentElement;
    node && node !== document.body && node !== document.documentElement;
    node = node.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(node);
    if (overflowX !== "visible" || overflowY !== "visible") found.push(node);
  }
  return found;
}

function seen(element: Element, clippers: readonly HTMLElement[]): Box {
  const box = element.getBoundingClientRect();
  let { bottom, left, right, top } = box;
  for (const clip of clippers) {
    const edge = clip.getBoundingClientRect();
    left = Math.max(left, edge.left);
    top = Math.max(top, edge.top);
    right = Math.min(right, edge.right);
    bottom = Math.min(bottom, edge.bottom);
  }
  return right > left && bottom > top
    ? { bottom, left, right, top }
    : { bottom: box.bottom, left: box.left, right: box.right, top: box.top };
}

interface Ink {
  above: number;
  below: number;
  lead: number;
  tail: number;
}

let ruler: CanvasRenderingContext2D | null = null;

function inkOf(element: HTMLElement): Ink | null {
  const style = getComputedStyle(element);
  const raw = (element.textContent ?? "").trim();
  if (!raw) return null;
  const text =
    style.textTransform === "uppercase"
      ? raw.toUpperCase()
      : style.textTransform === "lowercase"
        ? raw.toLowerCase()
        : raw;
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return null;
  ruler.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const m = ruler.measureText(text);
  return {
    above: m.fontBoundingBoxAscent - m.actualBoundingBoxAscent,
    below: m.fontBoundingBoxAscent + m.actualBoundingBoxDescent,
    lead: -m.actualBoundingBoxLeft,
    tail: m.width - m.actualBoundingBoxRight,
  };
}

function inkBox(target: HTMLElement, ink: Ink, fallback: () => Box): Box {
  const box = {
    bottom: -Infinity,
    left: Infinity,
    right: -Infinity,
    top: Infinity,
  };
  const walk = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    for (const line of range.getClientRects()) {
      if (!line.width) continue;
      box.left = Math.min(box.left, line.left);
      box.right = Math.max(box.right, line.right);
      box.top = Math.min(box.top, line.top + ink.above);
      box.bottom = Math.max(box.bottom, line.top + ink.below);
    }
  }
  if (!Number.isFinite(box.left)) return fallback();
  box.left += ink.lead;
  box.right -= ink.tail;
  return box;
}

export interface ShapeProbe<T> {
  children(node: T): readonly T[];
  painted(node: T): boolean;
  radius(node: T): string;
  rect(node: T): Box;
}

interface Shape<T> {
  node: T;
  radius: number;
}

const FILLS = 0.85;
const OVERFLOWS = 1.2;
const DEPTH = 3;

const area = (box: Box) =>
  Math.max(box.right - box.left, 0) * Math.max(box.bottom - box.top, 0);

export function radiusPx(value: string, width: number, height: number) {
  const first = value.trim().split(/\s+/)[0] ?? "";
  const n = Number.parseFloat(first);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const px = first.endsWith("%") ? (n / 100) * Math.min(width, height) : n;
  return Math.min(px, Math.max(Math.min(width, height), 0) / 2);
}

export function findShape<T>(target: T, probe: ShapeProbe<T>): Shape<T> {
  let node = target;
  for (let depth = 0; depth <= DEPTH; depth++) {
    const box = probe.rect(node);
    const radius = radiusPx(
      probe.radius(node),
      box.right - box.left,
      box.bottom - box.top,
    );
    if (radius > 0 || probe.painted(node) || depth === DEPTH)
      return { node, radius };
    const own = area(box);
    let best: T | null = null;
    let bestArea = 0;
    for (const child of probe.children(node)) {
      const size = area(probe.rect(child));
      if (size > bestArea) {
        best = child;
        bestArea = size;
      }
    }
    const stands =
      best !== null &&
      own > 0 &&
      bestArea >= own * FILLS &&
      bestArea <= own * OVERFLOWS;
    if (!stands) return { node, radius };
    node = best!;
  }
  return { node, radius: 0 };
}

interface Piece {
  box: Box;
  radius: number;
}

interface Hug {
  corner: number;
  x: number;
  y: number;
}

const NEAR = 12;

export function hug(own: Box, pieces: readonly Piece[]): Hug {
  if (pieces.length === 0) return { corner: 0, x: 0, y: 0 };
  const spare = (from: "left" | "top", to: "bottom" | "right") =>
    Math.max(
      0,
      Math.min(
        Math.min(...pieces.map(({ box }) => box[from])) - own[from],
        own[to] - Math.max(...pieces.map(({ box }) => box[to])),
      ),
    );
  const x = spare("left", "right");
  const y = spare("top", "bottom");
  let corner = 0;
  for (const { box, radius } of pieces) {
    if (radius <= 0) continue;
    const across = [box.left - own.left - x, own.right - x - box.right];
    const down = [box.top - own.top - y, own.bottom - y - box.bottom];
    const gap = (Math.min(...across) + Math.min(...down)) / 2;
    if (Math.max(Math.min(...across), Math.min(...down)) <= NEAR)
      corner = Math.max(corner, radius + Math.max(gap, 0));
  }
  return { corner, x, y };
}

const PICTURES = new Set(["CANVAS", "IMG", "PICTURE", "SVG", "VIDEO"]);

const clear = (colour: string) =>
  colour === "transparent" || /rgba?\(.*,\s*0\)$|\/\s*0\)$/.test(colour);

const DOM_PROBE: ShapeProbe<Element> = {
  children: (node) => Array.from(node.children),
  painted: (node) => {
    if (PICTURES.has(node.tagName.toUpperCase())) return true;
    const style = getComputedStyle(node);
    return (
      !clear(style.backgroundColor) ||
      style.backgroundImage !== "none" ||
      style.boxShadow !== "none" ||
      Number.parseFloat(style.borderTopWidth) > 0
    );
  },
  radius: (node) => getComputedStyle(node).borderTopLeftRadius,
  rect: (node) => node.getBoundingClientRect(),
};

const ICON = "iconify-icon";

const MOST_PIECES = 60;

function piecesOf(own: Element): Piece[] {
  const pieces: Piece[] = [];
  const outer = own.getBoundingClientRect();
  const add = (box: DOMRect, radius: number) => {
    if (box.width <= 1 || box.height <= 1) return;
    pieces.push({
      box: {
        bottom: Math.min(box.bottom, outer.bottom),
        left: Math.max(box.left, outer.left),
        right: Math.min(box.right, outer.right),
        top: Math.max(box.top, outer.top),
      },
      radius,
    });
  };
  const walk = document.createTreeWalker(
    own,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
  );
  const range = document.createRange();
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (pieces.length > MOST_PIECES) return [];
    if (node instanceof Element) {
      const box = node.getBoundingClientRect();
      const radius = radiusPx(DOM_PROBE.radius(node), box.width, box.height);
      if (radius > 0 || DOM_PROBE.painted(node) || node.matches(ICON))
        add(box, radius);
    } else if (node.textContent?.trim()) {
      range.selectNodeContents(node);
      for (const line of range.getClientRects()) add(line, 0);
    }
  }
  const [only] = pieces;
  if (only && pieces.length === 1 && own.querySelector(ICON))
    only.radius = (only.box.bottom - only.box.top) / 2;
  return pieces;
}

const inset = (box: Box, x: number, y: number): Box => ({
  bottom: box.bottom - y,
  left: box.left + x,
  right: box.right - x,
  top: box.top + y,
});

function owner(own: HTMLElement): Target {
  if (own.matches(TEXT_INPUT)) return FREE("text", own);
  if (own.matches(":disabled, [aria-disabled='true']")) return FREE("blocked");
  const link = own.matches(LINK);
  const box = own.getBoundingClientRect();
  const fits = (limit: readonly [number, number]) =>
    box.width <= limit[0] && box.height <= limit[1];
  if (!fits(SNAP_MAX) && !fits(ROW_MAX))
    return { ...FREE("inside", own), link };

  const fit = own.dataset.cursorFit;
  const shape = findShape<Element>(own, DOM_PROBE);
  const clippers = clippersOf(own);
  const pad = fit === "snug" ? PAD.snug : PAD.action;
  const bare = shape.radius === 0 && !PICTURES.has(shape.node.tagName);
  const held = bare
    ? hug(shape.node.getBoundingClientRect(), piecesOf(shape.node))
    : { corner: 0, x: 0, y: 0 };
  const plain = () => inset(seen(shape.node, clippers), held.x, held.y);
  const ink = fit === "ink" ? inkOf(own) : null;
  return {
    corner: bare ? Math.max(held.corner, RADIUS.xs - pad) : shape.radius,
    element: own,
    hidden: false,
    label: "",
    link,
    measure: ink ? () => inkBox(own, ink, plain) : plain,
    mode: "action",
    pad,
  };
}

function card(own: HTMLElement): Target {
  const frame = own.querySelector<HTMLElement>(FRAME) ?? own;
  const clippers = clippersOf(frame);
  const box = frame.getBoundingClientRect();
  return {
    corner: radiusPx(
      getComputedStyle(frame).borderTopLeftRadius,
      box.width,
      box.height,
    ),
    element: own,
    hidden: false,
    label: own.dataset.cursorLabel ?? LABELS.card!,
    link: own.matches(LINK),
    measure: () => seen(frame, clippers),
    mode: "card",
    pad: PAD.card,
  };
}

const CARRYING = "data-dock-carrying";
const AIMED = "[data-dock-hold] [data-aimed], [data-dock-hold] ~ [data-aimed]";
const REFUSED = "[data-dock-hold-target]:has([data-refused])";
const HELD = "[data-dock-held]";
const AIM_REACH = 30;

export function handMode(hand: {
  aimed: boolean;
  gripped: boolean;
  refused: boolean;
}): HandMode {
  if (!hand.gripped) return "grab";
  if (hand.aimed) return "drop";
  return hand.refused ? "refuse" : "carry";
}

export const isCarrying = () => document.documentElement.hasAttribute(CARRYING);

export function resolveCarry(x: number, y: number, gripped: boolean): Target {
  return FREE(
    handMode({
      aimed: document.querySelector(AIMED) !== null,
      gripped,
      refused: Array.from(document.querySelectorAll(REFUSED)).some((target) =>
        contains(grown(target.getBoundingClientRect(), AIM_REACH), x, y),
      ),
    }),
  );
}

export function resolve(x: number, y: number): Target {
  const hit = document.elementFromPoint(x, y);
  if (!hit || hit.tagName === "IFRAME") return HIDDEN(null);
  if (hit.closest(HELD)) return FREE("grab");
  const layer = layerOf(hit);
  if (layer) return HIDDEN(layer);

  const dragging = hit.closest<HTMLElement>("[data-dragging]");
  if (dragging)
    return FREE(dragging.matches(THUMB_TRACK) ? "point" : "idle", dragging);

  const own = hit.closest<HTMLElement>(OWNER);
  if (!own) return FREE("idle");

  const named = own.dataset.cursor;
  if (named === "none") return HIDDEN(own);
  if (named === "card") return card(own);
  if (named === "action") return owner(own);
  if (named && MODES.has(named)) {
    const mode = named as Mode;
    return {
      ...FREE(mode, own),
      label: own.dataset.cursorLabel ?? LABELS[mode] ?? "",
      link: own.matches(LINK),
    };
  }
  if (own.matches(THUMBED) && !own.matches(":disabled"))
    return FREE("point", own);
  return owner(own);
}

const HANDS = new Set<Mode>(["carry", "drop", "grab", "refuse"]);

export const isHand = (target: Target): target is Target & { mode: HandMode } =>
  HANDS.has(target.mode);
export const snaps = (target: Target) => target.measure !== null;
