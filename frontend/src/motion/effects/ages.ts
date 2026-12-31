import { sharedEngine } from "@/motion/core/engine";
import { clamp } from "@/motion/core/math";
import "./ages.css";

export const ROWS = 4;

const ROW_SCALE = 0.42;
const ROW_GAP = 3;

const mix = (from: number, to: number, at: number) => from + (to - from) * at;
const ramp = (at: number, from: number, to: number) =>
  clamp((at - from) / (to - from), 0, 1);

export const rowShare = (past: number): number =>
  clamp(past, 0, 1) * clamp(ROWS + 1 - past, 0, 1);

function placeOf(section: HTMLElement, count: number) {
  const stage = section.firstElementChild as HTMLElement;
  const { height, top } = section.getBoundingClientRect();
  const step = (height - stage.offsetHeight) / Math.max(1, count - 1);
  return { step, top, way: step > 0 ? -top / step : 0 };
}

export const wayThrough = (section: HTMLElement, count: number): number =>
  clamp(placeOf(section, count).way, 0, count - 1);

export function topOf(section: HTMLElement, count: number, stop: number) {
  const { step, top } = placeOf(section, count);
  return window.scrollY + top + step * stop;
}

type Moved =
  "clipPath" | "opacity" | "scale" | "translate" | "visibility" | "willChange";

function writer() {
  const last = new WeakMap<HTMLElement, Partial<Record<Moved, string>>>();
  return (node: HTMLElement, name: Moved, value: string) => {
    const known = last.get(node) ?? {};
    if (known[name] === value) return;
    known[name] = value;
    last.set(node, known);
    node.style[name] = value;
  };
}

const say = (value: number): string => String(Math.round(value * 1e3) / 1e3);

const px = (value: number): string => {
  const grain = window.devicePixelRatio || 1;
  return `${say(Math.round(value * grain) / grain)}px`;
};

interface Measure {
  under: number;
  title: number;
  top: number;
}

export function playAges(section: HTMLElement, count: number): () => void {
  const { clock, reduced, scroll, viewport } = sharedEngine();
  const all = (name: string) =>
    Array.from(section.querySelectorAll<HTMLElement>(name));
  const inside = (nodes: readonly HTMLElement[], name: string) =>
    nodes.map((node) => node.querySelector<HTMLElement>(name)!);
  const [stage] = all(".ages-stage");
  const [pile] = all(".ages-pile");
  const [veil] = all(".ages-veil");
  const stills = all(".age-still");
  const words = all(".age-words");
  const counts = inside(words, ".age-count");
  const titles = inside(words, ".age-title");
  const roles = inside(words, ".age-role");
  const bars = all(".age-bar");
  const set = writer();
  let height = 1;
  let shelf = 0;
  let foot = 0;
  let sizes: Measure[] = [];

  const measure = () => {
    if (!stage || !pile) return;
    height = stage.offsetHeight;
    shelf = pile.offsetTop;
    foot = pile.offsetTop + pile.offsetHeight;
    sizes = words.map((node, at) => {
      const title = titles[at]!;
      const tall = node.offsetHeight;
      return {
        title: title.offsetHeight,
        top: foot - tall,
        under: tall - title.offsetTop - title.offsetHeight,
      };
    });
  };

  const paint = () => {
    const real = wayThrough(section, count);
    const grain = height * (window.devicePixelRatio || 1);
    const way = reduced.getSnapshot()
      ? Math.round(real)
      : Math.round(real * grain) / grain;

    stills.forEach((node, at) => {
      const past = way - at;
      const seen = Math.abs(past) < 1;
      set(node, "visibility", seen ? "visible" : "hidden");
      if (seen) set(node, "translate", `0 ${px(-past * height)}`);
    });

    let taken = shelf;
    words.forEach((node, at) => {
      const past = way - at;
      const share = rowShare(past);
      const { title, top, under } = sizes[at]!;
      const own = title * ROW_SCALE + ROW_GAP;
      const edge = taken;
      const row = taken + (past < 1 ? own : share * own) + under;
      taken += share * own;
      const seen = past > -1 && past < ROWS + 1;
      set(node, "visibility", seen ? "visible" : "hidden");
      if (!seen) return;
      const stands = past >= 1 ? row : Math.max(row, foot - past * height);
      const up = clamp((foot - stands) / Math.max(1, foot - row), 0, 1);
      set(node, "translate", `0 ${px(stands - foot)}`);
      set(titles[at]!, "scale", say(mix(1, ROW_SCALE, up)));
      set(titles[at]!, "willChange", up > 0 && up < 1 ? "scale" : "auto");
      set(titles[at]!, "opacity", say(clamp(ROWS + 1 - past, 0, 1)));
      set(roles[at]!, "opacity", say(1 - ramp(up, 0.6, 0.9)));
      const over = Math.max(0, edge - top - stands + foot);
      set(
        counts[at]!,
        "clipPath",
        over > 0 ? `inset(${px(over)} -100vw 0)` : "none",
      );
    });

    if (veil) set(veil, "opacity", say(clamp(way, 0, 1)));
    bars.forEach((node, at) => {
      const gone = clamp(1 + way - at, 0, 1);
      const near = clamp(1 - Math.abs(way - at), 0, 1);
      set(node, "opacity", say(0.24 + 0.26 * gone + 0.5 * near));
    });
  };

  let queued = false;
  const ask = () => {
    if (queued) return;
    queued = true;
    clock.once("render", () => {
      queued = false;
      if (section.isConnected) paint();
    });
  };

  const sizing = new ResizeObserver(() => {
    measure();
    ask();
  });
  if (stage) sizing.observe(stage);
  if (pile) sizing.observe(pile);
  words.forEach((node) => sizing.observe(node));
  measure();
  paint();

  const leave = [
    scroll.subscribe(ask),
    viewport.subscribe(ask),
    reduced.subscribe(ask),
  ];
  return () => {
    sizing.disconnect();
    leave.forEach((stop) => stop());
  };
}
