import { useEffect, useRef } from "react";
import { Z_INDEX } from "@/design/tokens/shape";
import { FINE_POINTER } from "@/motion/core/engine";
import { clamp, feel } from "@/motion/core/math";
import { useReducedMotion } from "@/motion/core/react";
import {
  type Box,
  contains,
  distance,
  edgeLeads,
  grown,
  Spring,
  Spring2,
  stretch,
  Velocity,
} from "./physics";
import {
  type HandMode,
  isCarrying,
  isHand,
  type Mode,
  resolve,
  resolveCarry,
  snaps,
  type Target,
} from "./resolve";
import "./cursor.css";

const FOLLOW = feel({ duration: 0.28, bounce: 0.16 });
const LEAD = feel({ duration: 0.25, bounce: 0 });
const TRAIL = feel({ duration: 0.36, bounce: 0 });
const JELLY = feel({ duration: 0.4, bounce: 0.46 });
const FADE = feel({ duration: 0.42, bounce: 0 });
const LET_GO = feel({ duration: 0.14, bounce: 0 });
const GLYPH = feel({ duration: 0.26, bounce: 0.3 });
const PRESS = feel({ duration: 0.3, bounce: 0.5 });

const LEAD_TIME = 0.028;
const LEAD_MOST = 32;
const STRETCH_GAIN = 1 / 3600;
const STRETCH_MOST = 0.42;
const STRETCH_GIVE = 40;
const HOLD = 14;
const ARRIVED = 0.3;
const CAPTION_GAP = 10;
const CAPTION_MARGIN = 12;
const MOST_DT = 1 / 15;
const BEAD = 32;
const BEAD_MOST = 44;
const BEAD_GONE = 16;

const SCROLL_QUIET_MS = 120;
const WHEEL_QUIET_MS = 150;

const RELEASED = "data-reticle-off";
const AWAITED = "data-reticle-wait";

const SLATE = /^(.*\S)\s+\((\d{4}(?: · [^)]+)?|\d+ seasons?)\)(?:,\s*(.+))?$/;

const TICKER_RESIZE: KeyframeAnimationOptions = {
  duration: 280,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
};

type Layer = "bead" | "caret" | "label" | "lens" | "sheet";
type HandGlyph = Exclude<HandMode, "drop">;
type Glyph = "arrow" | "ban" | "dot" | "open" | "ring" | "tap" | HandGlyph;

interface Look {
  h: number;
  layers: Layer[];
  r: number;
  w: number;
}

const HAND: Look = { h: 36, layers: [], r: 18, w: 36 };
const HAND_SCALE: Record<HandMode, number> = {
  carry: 0.88,
  drop: 0.72,
  grab: 1,
  refuse: 0.78,
};
const HANDS = ["carry", "grab", "refuse"] as const;
const HAND_PATHS: Record<HandGlyph, string> = {
  carry:
    "M18 11.5V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v1.4m0-.4V8a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2m0-.1V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v5m0 0a2 2 0 0 0-2-2a2 2 0 0 0-2 2M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8a2 2 0 1 1 4 0",
  grab: "M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2m0 4V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2m0 4.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15",
  refuse: "M6 6l12 12M18 6L6 18",
};

const LOOKS: Record<Mode, Look> = {
  action: { h: 0, layers: ["sheet"], r: 0, w: 0 },
  blocked: { h: 0, layers: [], r: 0, w: 0 },
  card: { h: 0, layers: ["lens"], r: 0, w: 0 },
  carry: HAND,
  drag: { h: 42, layers: ["sheet", "label"], r: 21, w: 92 },
  drop: HAND,
  grab: HAND,
  idle: { h: 30, layers: ["bead"], r: 15, w: 30 },
  inside: { h: 44, layers: ["bead"], r: 22, w: 44 },
  point: { h: 0, layers: [], r: 0, w: 0 },
  refuse: HAND,
  text: { h: 24, layers: ["caret"], r: 1, w: 2 },
};

function glyphOf({ link, mode }: Target): Glyph | null {
  switch (mode) {
    case "action":
      return link ? "arrow" : "tap";
    case "blocked":
      return "ban";
    case "card":
      return link ? "open" : "dot";
    case "inside":
      return link ? "arrow" : "ring";
    case "idle":
    case "point":
      return "dot";
    case "carry":
    case "drop":
      return "carry";
    case "grab":
    case "refuse":
      return mode;
    default:
      return null;
  }
}

const LINE = "border-[1.5px] shadow-[0_0_0_1px_rgb(0_0_0/0.25)]";

const ARROW = "M4.5 11.5L11.5 4.5M5.5 4.5h6v6";

const IDLE: Target = {
  corner: 0,
  element: null,
  hidden: false,
  label: "",
  link: false,
  measure: null,
  mode: "idle",
  pad: 0,
};

function Reticle() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const part = <T extends Element = HTMLElement>(name: string) =>
      host.querySelector<T & Element>(`[data-scene-part="${name}"]`)!;
    const body = part("body");
    const layers: Record<Layer, HTMLElement> = {
      bead: part("bead"),
      caret: part("caret"),
      label: part("label"),
      lens: part("lens"),
      sheet: part("sheet"),
    };
    const caption = part("caption");
    const slateName = part("slate-name");
    const slateYear = part("slate-year");
    const pin = part("pin");
    const glyphs = {
      arrow: part("arrow"),
      ban: part("ban"),
      dot: part("dot"),
      open: part("open"),
      ring: part("ring"),
    };
    const hand = part("hand");
    const hands: Record<HandGlyph, SVGElement> = {
      carry: part("carry"),
      grab: part("grab"),
      refuse: part("refuse"),
    };

    const html = document.documentElement;

    const edge = {
      bottom: new Spring(),
      left: new Spring(),
      right: new Spring(),
      top: new Spring(),
    };
    const radius = new Spring(15);
    const smear = new Spring2();
    const press = new Spring(1);
    const held = new Spring();
    const presence = new Spring();
    const opacity: Record<Layer, Spring> = {
      bead: new Spring(1),
      caret: new Spring(),
      label: new Spring(),
      lens: new Spring(),
      sheet: new Spring(),
    };
    const captionShown = new Spring();
    const glyph: Record<Glyph, Spring> = {
      arrow: new Spring(),
      ban: new Spring(),
      carry: new Spring(),
      dot: new Spring(1),
      grab: new Spring(),
      open: new Spring(),
      refuse: new Spring(),
      ring: new Spring(),
      tap: new Spring(),
    };
    const handScale = new Spring(1);
    const speed = new Velocity();
    const pointer = { present: false, x: 0, y: 0 };

    let target: Target = IDLE;
    let goal: Box | null = null;
    let lastBox: Box | null = null;
    let dirty = true;
    let holding = false;
    let landed = false;
    let pressed = false;
    let carrying = false;
    let byHand = false;
    let away = false;
    let awayTimer = 0;
    let scrolledAt = -Infinity;
    let wheeledAt = -Infinity;
    let pointedAt = -Infinity;
    let raf = 0;
    let last = 0;
    let released: HTMLElement | null = null;
    let awaited: HTMLElement | null = null;
    let slated = "";
    let slatedAt = 0;
    let captionSize = { h: 0, w: 0 };
    let labelSize = { h: 0, w: 0 };

    const written = new Map<string, string>();
    const put = (
      element: HTMLElement | SVGElement,
      property: "borderRadius" | "height" | "opacity" | "transform" | "width",
      value: string,
    ) => {
      const memo = `${element.dataset.scenePart ?? "root"}:${property}`;
      if (written.get(memo) === value) return;
      written.set(memo, value);
      element.style[property] = value;
    };

    const awaitFrame = (card: HTMLElement | null) => {
      if (card === awaited) return;
      awaited?.removeAttribute(AWAITED);
      card?.setAttribute(AWAITED, "");
      awaited = card;
    };
    const release = (element: HTMLElement | null) => {
      if (element === released) return;
      released?.removeAttribute(RELEASED);
      element?.setAttribute(RELEASED, "");
      released = element;
    };

    const sizes = new ResizeObserver(() => wake());
    let watched: HTMLElement | null = null;
    const watch = (element: HTMLElement | null) => {
      if (element === watched) return;
      if (watched) sizes.unobserve(watched);
      if (element) sizes.observe(element);
      watched = element;
    };

    const roll = (
      track: HTMLElement,
      value: string,
      way: number,
      still: boolean,
    ) => {
      const from = track.offsetWidth;
      for (const running of track.getAnimations()) running.cancel();
      for (const old of Array.from(track.children) as HTMLElement[]) {
        if (still || old.classList.contains("ticker-out")) {
          old.remove();
          continue;
        }
        old.className = "ticker-out absolute";
        old.style.setProperty("--to", `${way * -0.35}em`);
        old.addEventListener("animationend", () => old.remove(), {
          once: true,
        });
      }
      if (!value) return;
      const word = document.createElement("span");
      word.className = still
        ? "[grid-area:1/1] truncate"
        : "ticker-in [grid-area:1/1] truncate";
      word.style.setProperty("--from", `${way * 0.35}em`);
      word.textContent = value;
      track.append(word);
      const to = track.offsetWidth;
      if (still || !from || from === to) return;
      track.animate(
        [{ width: `${from}px` }, { width: `${to}px` }],
        TICKER_RESIZE,
      );
    };
    const slate = (label: string, x: number) => {
      if (label === slated) return;
      const still = captionShown.x < 0.06;
      const way = x >= slatedAt ? 1 : -1;
      slated = label;
      slatedAt = x;
      const [, title = label, made = ""] = SLATE.exec(label) ?? [];
      roll(slateName, title, way, still);
      roll(slateYear, made, way, still);
      slateYear.hidden = !made;
    };

    const commit = (next: Target) => {
      const keep =
        snaps(target) &&
        !snaps(next) &&
        !isHand(next) &&
        !next.hidden &&
        !next.element?.hasAttribute("data-dragging") &&
        target.element?.isConnected &&
        lastBox !== null &&
        contains(grown(lastBox, HOLD), pointer.x, pointer.y);
      holding = Boolean(keep);
      if (keep) return;

      if (next.element !== target.element || next.mode !== target.mode) {
        awaitFrame(next.mode === "card" ? next.element : null);
        watch(snaps(next) ? next.element : null);
        lastBox = null;
      }
      target = next;
      release(next.hidden ? next.element : null);
      if (next.mode === "drag" && next.label)
        layers.label.textContent = next.label;
    };

    const wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, MOST_DT);
      last = now;
      if (dt <= 0) return;

      if (dirty && pointer.present && !away) {
        dirty = false;
        const was = carrying;
        carrying = isCarrying();
        if (carrying && !was) byHand = pressed;
        if (!carrying) commit(resolve(pointer.x, pointer.y));
        else if (byHand) commit(resolveCarry(pointer.x, pointer.y, pressed));
        else commit(IDLE);
      }

      const hidden = away || target.hidden || !pointer.present;
      const look = LOOKS[target.mode];
      const [vx, vy] = speed.read(now / 1000);

      let moving = false;
      if (target.measure && target.element?.isConnected) {
        const box = target.measure();
        moving =
          lastBox === null ||
          Math.abs(box.left - lastBox.left) > 0.25 ||
          Math.abs(box.top - lastBox.top) > 0.25 ||
          Math.abs(box.right - lastBox.right) > 0.25 ||
          Math.abs(box.bottom - lastBox.bottom) > 0.25;
        lastBox = box;
        goal = {
          bottom: box.bottom + target.pad,
          left: box.left - target.pad,
          right: box.right + target.pad,
          top: box.top - target.pad,
        };
      } else {
        const ahead = Math.hypot(vx, vy) * LEAD_TIME;
        const k = ahead > LEAD_MOST ? LEAD_MOST / ahead : 1;
        const cx = pointer.x + vx * LEAD_TIME * k;
        const cy = pointer.y + vy * LEAD_TIME * k;
        goal = {
          bottom: cy + look.h / 2,
          left: cx - look.w / 2,
          right: cx + look.w / 2,
          top: cy - look.h / 2,
        };
      }
      const wrapped = target.measure !== null;
      const gw = goal.right - goal.left;
      const gh = goal.bottom - goal.top;
      const goalRadius = wrapped
        ? Math.min(target.corner + target.pad, gw / 2, gh / 2)
        : look.r;

      if (hidden && presence.x < 0.02) landed = false;
      if (!landed && pointer.present && !hidden) {
        for (const side of ["left", "top", "right", "bottom"] as const)
          edge[side].jump(goal[side]);
        radius.jump(goalRadius);
        landed = true;
      }

      let settled = true;
      for (const side of ["left", "top", "right", "bottom"] as const) {
        const spring = edge[side];
        const tune = wrapped
          ? edgeLeads(side, spring.x, goal[side])
            ? LEAD
            : TRAIL
          : FOLLOW;
        settled = spring.step(goal[side], dt, tune) && settled;
      }
      settled =
        radius.step(goalRadius, dt, wrapped ? TRAIL : FOLLOW) && settled;
      settled = held.step(wrapped ? 1 : 0, dt, FADE) && settled;

      const w = Math.max(edge.right.x - edge.left.x, 0);
      const h = Math.max(edge.bottom.x - edge.top.x, 0);
      const cx = (edge.left.x + edge.right.x) / 2;
      const cy = (edge.top.x + edge.bottom.x) / 2;

      const ex = (edge.left.v + edge.right.v) / 2;
      const ey = (edge.top.v + edge.bottom.v) / 2;
      const free = 1 - clamp(held.x, 0, 1);
      const give = Math.min(1, STRETCH_GIVE / Math.max(w, h, 1));
      let sx = ex * STRETCH_GAIN * free * give;
      let sy = ey * STRETCH_GAIN * free * give;
      const sm = Math.hypot(sx, sy);
      if (sm > STRETCH_MOST) {
        sx *= STRETCH_MOST / sm;
        sy *= STRETCH_MOST / sm;
      }
      settled = smear.step(sx, sy, dt, JELLY) && settled;

      const pressGoal = pressed
        ? 1 - Math.min(12 / Math.max(w, h, 1), 0.12)
        : 1;
      settled = press.step(pressGoal, dt, PRESS) && settled;
      settled =
        presence.step(hidden ? 0 : 1, dt, away ? LET_GO : FADE) && settled;

      const fade = isHand(target) ? LET_GO : FADE;
      for (const layer of Object.keys(opacity) as Layer[])
        settled =
          opacity[layer].step(look.layers.includes(layer) ? 1 : 0, dt, fade) &&
          settled;
      settled =
        captionShown.step(
          target.mode === "card" && target.label ? 1 : 0,
          dt,
          fade,
        ) && settled;
      const shown = glyphOf(target);
      for (const name of Object.keys(glyph) as Glyph[])
        settled =
          glyph[name].step(shown === name ? 1 : 0, dt, GLYPH) && settled;

      settled =
        handScale.step(
          isHand(target) ? HAND_SCALE[target.mode] : 1,
          dt,
          PRESS,
        ) && settled;

      if (target.mode === "card") slate(target.label, cx);
      if (awaited && goal) {
        const now = {
          bottom: edge.bottom.x,
          left: edge.left.x,
          right: edge.right.x,
          top: edge.top.x,
        };
        if (distance(now, goal) <= Math.min(gw, gh) * ARRIVED) awaitFrame(null);
      }

      const dpr = window.devicePixelRatio || 1;
      const px = (n: number) => Math.round(n * dpr) / dpr;
      const at = clamp(presence.x, 0, 1);
      const amount = Math.hypot(smear.x.x, smear.y.x);
      const [a, b, c, d] = stretch(smear.x.x, smear.y.x, amount);
      const squeeze = Math.max(press.x, 0);
      const flat = amount < 0.001 && Math.abs(squeeze - 1) < 0.001;

      const left = px(edge.left.x);
      const top = px(edge.top.x);
      const lw = Math.max(px(edge.right.x) - left, 0);
      const lh = Math.max(px(edge.bottom.x) - top, 0);
      const layoutRadius = Math.min(
        Math.max(radius.x, 0),
        Math.min(lw, lh) / 2,
      );
      put(host, "opacity", at < 0.001 ? "0" : "1");
      put(pin, "opacity", at.toFixed(3));
      put(body, "width", `${lw}px`);
      put(body, "height", `${lh}px`);
      put(body, "borderRadius", `${layoutRadius.toFixed(2)}px`);
      put(
        body,
        "transform",
        flat
          ? `translate3d(${left}px, ${top}px, 0)`
          : `translate3d(${(left + lw / 2).toFixed(2)}px, ${(top + lh / 2).toFixed(2)}px, 0) matrix(${a.toFixed(4)}, ${b.toFixed(4)}, ${c.toFixed(4)}, ${d.toFixed(4)}, 0, 0) scale(${squeeze.toFixed(4)}) translate(${(-lw / 2).toFixed(2)}px, ${(-lh / 2).toFixed(2)}px)`,
      );
      const loose = 1 - clamp((Math.max(w, h) - BEAD_MOST) / BEAD_GONE, 0, 1);
      for (const layer of Object.keys(opacity) as Layer[])
        put(
          layers[layer],
          "opacity",
          (
            clamp(opacity[layer].x, 0, 1) *
            (layer === "bead" ? loose : 1) *
            at
          ).toFixed(3),
        );

      const absorbed = 0.35 + 0.65 * clamp(opacity.bead.x, 0, 1);
      const beadScale = (Math.min(w, h, BEAD_MOST) / BEAD) * absorbed * squeeze;
      put(
        layers.bead,
        "transform",
        `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0) matrix(${a.toFixed(4)}, ${b.toFixed(4)}, ${c.toFixed(4)}, ${d.toFixed(4)}, 0, 0) scale(${beadScale.toFixed(4)}) translate(-50%, -50%)`,
      );
      put(
        layers.label,
        "transform",
        `translate3d(${(cx - labelSize.w / 2).toFixed(2)}px, ${(cy - labelSize.h / 2).toFixed(2)}px, 0)`,
      );

      const capX = clamp(
        cx - captionSize.w / 2,
        CAPTION_MARGIN,
        window.innerWidth - CAPTION_MARGIN - captionSize.w,
      );
      const capY = edge.top.x - CAPTION_GAP - captionSize.h;
      put(caption, "opacity", (clamp(captionShown.x, 0, 1) * at).toFixed(3));
      put(
        caption,
        "transform",
        `translate3d(${capX.toFixed(2)}px, ${capY.toFixed(2)}px, 0)`,
      );

      put(pin, "transform", `translate3d(${pointer.x}px, ${pointer.y}px, 0)`);
      const grip = Math.max(press.x, 0);
      const ring = clamp(glyph.ring.x, 0, 1);
      const arrow = clamp(glyph.arrow.x, 0, 1);
      const open = clamp(glyph.open.x, 0, 1);
      const ban = clamp(glyph.ban.x, 0, 1);
      const tap = clamp(glyph.tap.x, 0, 1);
      const dot = clamp(Math.max(glyph.dot.x, tap), 0, 1);
      put(glyphs.dot, "opacity", dot.toFixed(3));
      put(
        glyphs.dot,
        "transform",
        `scale(${((0.4 + 0.6 * dot) * (1 + tap * 0.7) * grip).toFixed(3)})`,
      );
      put(glyphs.ring, "opacity", ring.toFixed(3));
      put(
        glyphs.ring,
        "transform",
        `scale(${((0.4 + 0.6 * ring) * grip).toFixed(3)})`,
      );
      put(glyphs.arrow, "opacity", arrow.toFixed(3));
      put(
        glyphs.arrow,
        "transform",
        `scale(${((0.4 + 0.6 * arrow) * grip).toFixed(3)})`,
      );
      put(glyphs.open, "opacity", open.toFixed(3));
      put(
        glyphs.open,
        "transform",
        `scale(${((0.4 + 0.6 * open) * grip).toFixed(3)})`,
      );
      put(glyphs.ban, "opacity", ban.toFixed(3));
      put(glyphs.ban, "transform", `scale(${(0.4 + 0.6 * ban).toFixed(3)})`);

      const handAt = clamp(glyph.carry.x + glyph.grab.x + glyph.refuse.x, 0, 1);
      put(hand, "opacity", handAt.toFixed(3));
      put(
        hand,
        "transform",
        `scale(${((0.5 + 0.5 * handAt) * handScale.x).toFixed(3)})`,
      );
      for (const name of HANDS) {
        const own = clamp(glyph[name].x, 0, 1);
        put(hands[name], "opacity", own.toFixed(3));
        put(hands[name], "transform", `scale(${(0.6 + 0.4 * own).toFixed(3)})`);
      }

      const still = Math.hypot(vx, vy) < 1;
      const resting = settled && !moving && (!dirty || away) && still;
      if (resting) {
        cancelAnimationFrame(raf);
        raf = 0;
        if (!flat) wake();
      }
    };

    const comeBack = () => {
      clearTimeout(awayTimer);
      if (!away) return;
      away = false;
      dirty = true;
      wake();
    };
    const goAway = () => {
      clearTimeout(awayTimer);
      awayTimer = window.setTimeout(comeBack, SCROLL_QUIET_MS);
      if (away) return;
      away = true;
      holding = false;
      lastBox = null;
      target = IDLE;
      watch(null);
      awaitFrame(null);
      wake();
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      if (
        (event.clientX !== pointer.x || event.clientY !== pointer.y) &&
        performance.now() - wheeledAt > WHEEL_QUIET_MS
      ) {
        pointedAt = performance.now();
        comeBack();
      }
      const samples = event.getCoalescedEvents?.() ?? [];
      for (const sample of samples.length ? samples : [event])
        speed.add(sample.clientX, sample.clientY, sample.timeStamp / 1000);
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (!pointer.present) {
        pointer.present = true;
        dirty = true;
      }
      if (holding || carrying) dirty = true;
      wake();
    };
    const onOver = () => {
      dirty = true;
      wake();
    };
    const onOut = (event: MouseEvent) => {
      if (event.relatedTarget) return;
      pointer.present = false;
      speed.reset();
      wake();
    };
    const onWheel = () => {
      wheeledAt = performance.now();
    };
    const onScroll = (event: Event) => {
      const now = performance.now();
      const running = now - scrolledAt < SCROLL_QUIET_MS;
      scrolledAt = now;
      const pointing =
        pointedAt > wheeledAt && now - pointedAt < SCROLL_QUIET_MS;
      const elsewhere =
        event.target instanceof Element && !event.target.matches(":hover");
      if (
        running &&
        pointer.present &&
        !target.hidden &&
        !pressed &&
        !carrying &&
        !pointing &&
        !elsewhere
      )
        return goAway();
      onOver();
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pressed = true;
      comeBack();
      wake();
    };
    const onUp = () => {
      pressed = false;
      dirty = true;
      wake();
    };

    const env = window.matchMedia(FINE_POINTER);
    const sync = () => {
      html.classList.toggle("reticle", env.matches);
      wake();
    };
    sync();
    env.addEventListener("change", sync);

    const measured = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const size = {
          h: entry.borderBoxSize[0]?.blockSize ?? 0,
          w: entry.borderBoxSize[0]?.inlineSize ?? 0,
        };
        if (entry.target === caption) captionSize = size;
        else labelSize = size;
      }
      wake();
    });
    measured.observe(caption);
    measured.observe(layers.label);

    const mutations = new MutationObserver(onOver);
    mutations.observe(html, {
      attributeFilter: [
        "aria-disabled",
        "data-aimed",
        "data-cursor",
        "data-cursor-label",
        "data-dock-carrying",
        "data-dragging",
        "data-refused",
        "disabled",
      ],
      attributes: true,
      subtree: true,
    });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerover", onOver, { passive: true });
    document.addEventListener("mouseout", onOut, { passive: true });
    window.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener("wheel", onWheel, { capture: true, passive: true });
    window.addEventListener("resize", onOver, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("blur", onUp);
    wake();

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(awayTimer);
      mutations.disconnect();
      measured.disconnect();
      sizes.disconnect();
      env.removeEventListener("change", sync);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerover", onOver);
      document.removeEventListener("mouseout", onOut);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("resize", onOver);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("blur", onUp);
      html.classList.remove("reticle");
      release(null);
      awaitFrame(null);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      data-reticle=""
      className="pointer-events-none fixed inset-0 overflow-hidden opacity-0 [@media(hover:none),(pointer:coarse)]:hidden"
      ref={root}
      style={{ zIndex: Z_INDEX.TOOLTIP + 20 }}
    >
      <span
        className={`absolute top-0 left-0 size-8 origin-top-left rounded-full ${LINE} border-ui-foreground/35 bg-ui-foreground/5 will-change-transform`}
        data-scene-part="bead"
      />
      <div
        className="absolute top-0 left-0 origin-top-left will-change-transform"
        data-scene-part="body"
      >
        <span
          className={`absolute inset-0 rounded-[inherit] ${LINE} border-ui-foreground/35 bg-ui-foreground/5`}
          data-scene-part="sheet"
          style={{ opacity: 0 }}
        />
        <span
          className="absolute inset-0 rounded-[inherit] border-[1.5px] border-ui-foreground/40"
          data-scene-part="lens"
          style={{ opacity: 0 }}
        />
        <span
          className="absolute inset-0 rounded-[inherit] bg-ui-foreground"
          data-scene-part="caret"
          style={{ opacity: 0 }}
        />
      </div>
      <span
        className="absolute top-0 left-0 tabular-nums text-ui-xs leading-none font-bold tracking-label uppercase whitespace-nowrap text-ui-foreground"
        data-scene-part="label"
        style={{ opacity: 0 }}
      />
      <span
        className="absolute top-0 left-0 flex w-max max-w-[calc(100vw-2rem)] items-center gap-2 tabular-nums text-ui-xs leading-none font-bold tracking-label uppercase whitespace-nowrap text-ui-foreground"
        data-scene-part="caption"
        style={{ opacity: 0 }}
      >
        <span
          className="relative inline-grid min-w-0 overflow-hidden"
          data-scene-part="slate-name"
        />
        <span
          className="relative inline-grid shrink-0 overflow-hidden border-l border-ui-border pl-2 text-ui-foreground-muted"
          data-scene-part="slate-year"
          hidden
        />
      </span>
      <div className="absolute top-0 left-0 size-0" data-scene-part="pin">
        <span
          className="absolute top-[-2.5px] left-[-2.5px] size-[5px] rounded-full bg-ui-foreground shadow-[0_0_0_1px_rgb(0_0_0/0.25)]"
          data-scene-part="dot"
        />
        <span
          className="absolute -top-2.5 -left-2.5 size-5 rounded-full border-[1.5px] border-ui-foreground"
          data-scene-part="ring"
          style={{ opacity: 0 }}
        />
        <svg
          className="absolute -top-2 -left-2 size-4 text-ui-foreground"
          data-scene-part="arrow"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ opacity: 0 }}
          viewBox="0 0 16 16"
        >
          <path d={ARROW} stroke="currentColor" strokeWidth="1.8" />
        </svg>
        <span
          className="center absolute -top-3.5 -left-3.5 size-7 rounded-full bg-ui-background/70 text-ui-foreground ring-1 ring-ui-border ring-inset"
          data-scene-part="open"
          style={{ opacity: 0 }}
        >
          <svg
            className="size-3.5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
            viewBox="0 0 16 16"
          >
            <path d={ARROW} />
          </svg>
        </span>
        <svg
          className="absolute -top-2 -left-2 size-4 text-ui-foreground"
          data-scene-part="ban"
          fill="none"
          strokeLinecap="round"
          style={{ opacity: 0 }}
          viewBox="0 0 16 16"
        >
          <g stroke="currentColor" strokeWidth="1.6">
            <circle cx="8" cy="8" r="5.5" />
            <path d="M4.1 4.1l7.8 7.8" />
          </g>
        </svg>
        <span
          className="absolute -top-4.5 -left-4.5 size-9 rounded-full bg-ui-foreground text-ui-primary-foreground shadow-xl"
          data-scene-part="hand"
          style={{ opacity: 0 }}
        >
          {HANDS.map((name) => (
            <svg
              className="absolute inset-2 size-5"
              data-scene-part={name}
              fill="none"
              key={name}
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              style={{ opacity: 0 }}
              viewBox="0 0 24 24"
            >
              <path d={HAND_PATHS[name]} />
            </svg>
          ))}
        </span>
      </div>
    </div>
  );
}

const ENABLED: boolean = false;

export function Cursor() {
  const reduced = useReducedMotion();
  return ENABLED && !reduced ? <Reticle /> : null;
}
