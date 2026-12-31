import { bezier, clamp } from "@/motion/core/math";
import {
  bindFullscreen,
  createProgram,
  fitCanvas,
  HASH_GLSL,
  uniforms,
} from "./gl";
import { type Hues, PLAIN_HUES } from "./hues";

const DUSK = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 frag;
uniform vec2 uSize;
uniform vec4 uBox;
uniform float uReach;
uniform float uSoft;
uniform vec3 uGround;
uniform float uFade;
uniform float uEdge;
uniform float uHalo;
uniform float uClear;
uniform float uTime;
uniform vec3 uHues[3];

uniform float uPixel;
${HASH_GLSL}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float smoke(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 - 3.0) * 0.15;
}
void main() {
  vec2 p = vUv * uSize;
  vec2 off = p - uBox.xy;
  float round = uBox.z * 0.2;
  vec2 past = abs(off) - uBox.zw + round;
  float beyond = length(max(past, 0.0)) + min(max(past.x, past.y), 0.0) - round;
  float d = max(beyond, 0.0);
  vec2 way = normalize(off + 1e-3);

  float rays = smoothstep(0.2, 0.82,
    noise(way * 10.0 + 90.0 + uTime * 0.3) * 0.4 + smoke(way * 3.4 + 40.0 - uTime * 0.16) * 0.6);
  float at = d - uReach + uSoft * 0.9 * (smoke(way * 1.7 + 9.0 + uTime * 0.12) - 0.5);
  float dark = smoothstep(-uSoft, uSoft * 0.25, at) * uFade;

  float x = clamp(p.x / uSize.x, 0.0, 1.0);
  vec3 hue = x < 0.5
    ? mix(uHues[0], uHues[1], smoothstep(0.08, 0.5, x))
    : mix(uHues[1], uHues[2], smoothstep(0.5, 0.92, x));

  float front = (at + uSoft * 0.35) / (uSoft * 0.5);
  float edge = exp(-front * front) * mix(0.25, 1.0, rays) * uEdge;

  float low = d / uSize.y;
  float core = exp(-low * 30.0);
  float halo = (0.36 * exp(-low * 7.5) + 0.3 * core) * (0.62 + 0.6 * rays) * uHalo
    * mix(1.0, smoothstep(-0.5, 0.5, beyond / uPixel), uClear);

  vec3 light = hue * edge * 0.3 + mix(hue, vec3(1.0), 0.14 * core) * halo;
  light = 1.0 - exp(-light);
  vec2 cell = gl_FragCoord.xy + floor(uTime * 24.0) * 5.588;
  light += (hash(cell) + hash(cell + 71.7) - 1.0) / 170.0
    * smoothstep(0.0, 0.012, max(edge, halo));
  light = max(light, 0.0);
  float veil = max(light.r, max(light.g, light.b));
  frag = vec4(uGround * dark * (1.0 - light) + light, dark + veil * (1.0 - dark));
}`;

const NAMES = [
  "uSize",
  "uBox",
  "uReach",
  "uSoft",
  "uGround",
  "uEdge",
  "uHalo",
  "uClear",
  "uFade",
  "uTime",
  "uPixel",
  "uHues",
] as const;

const SOFT = 320;
const FRAME_MS = 34;
const LAG_MS = 90;
const HUES_MS = 900;
const PIXELS = 2_400_000;

export interface Box {
  height: number;
  left: number;
  top: number;
  width: number;
}

const make = () => {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
  });
  const program = gl && createProgram(gl, DUSK);
  if (!gl || !program) return null;
  bindFullscreen(gl, program);
  gl.useProgram(program);
  return { at: uniforms(gl, program, NAMES), canvas, gl };
};

let holder: object | null = null;

let kept: ReturnType<typeof make> | undefined;

export const warmDusk = () => {
  if (kept?.gl.isContextLost()) kept = undefined;
  return (kept ??= make());
};

type Key = "clear" | "edge" | "fade" | "halo" | "reach";

interface Turn {
  delay?: number;
  ease?: ReturnType<typeof bezier>;
  ms: number;
}

const EVEN = bezier(0.45, 0, 0.2, 1);

export interface Phase {
  hues: number[];
  values: Record<Key, number>;
}

interface Dusk {
  at: () => Phase;
  dye: (hues: Hues) => void;
  follow: (what: () => Box) => void;
  node: HTMLElement;
  remove: () => void;
  to: (values: Partial<Record<Key, number>>, turn: Turn) => void;
}

export const OUT = () => Math.hypot(innerWidth, innerHeight) + SOFT;
export const IN = -SOFT * 1.5;

export function dusk(first: () => Box, before?: Phase | null): Dusk {
  const made = warmDusk();
  const own = {};
  holder = own;
  const node = made?.canvas ?? document.createElement("div");
  const probe = document.createElement("i");
  const reader = document.createElement("canvas").getContext("2d", {
    willReadFrequently: true,
  });
  node.setAttribute("aria-hidden", "true");
  Object.assign(node.style, {
    height: "100%",
    inset: "0",
    pointerEvents: "none",
    position: "fixed",
    width: "100%",
  });
  if (!made) node.style.background = "var(--color-ui-background)";
  Object.assign(probe.style, {
    background: "var(--color-ui-background)",
    position: "fixed",
    transition: `background-color ${HUES_MS}ms`,
    visibility: "hidden",
  });
  document.body.append(probe);

  const values: Record<Key, number> = {
    clear: 0,
    edge: 0,
    fade: 1,
    halo: 0,
    reach: OUT(),
    ...before?.values,
  };
  const turns = new Map<
    Key,
    { began: number; from: number; to: number } & Required<Turn>
  >();
  let what = first;
  const { height, left, top, width } = first();
  const on = { h: height, w: width, x: left + width / 2, y: top + height / 2 };
  let hues = before?.hues ?? PLAIN_HUES.flat();
  let dyed = hues;
  let ground = "";
  let rgb = [0, 0, 0];
  let clock = 0;
  let last = performance.now();
  let frame = 0;

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const dt = clamp(now - last, 0, FRAME_MS);
    last = now;
    clock += dt;
    for (const [key, turn] of turns) {
      const t = (clock - turn.began - turn.delay) / turn.ms;
      if (t <= 0) continue;
      values[key] =
        turn.from + (turn.to - turn.from) * turn.ease(clamp(t, 0, 1));
      if (t >= 1) turns.delete(key);
    }
    if (!made) {
      node.style.opacity = String(
        values.fade * (1 - clamp(values.reach / OUT(), 0, 1)),
      );
      return;
    }
    const box = what();
    const catches = 1 - Math.exp(-dt / LAG_MS);
    on.x += (box.left + box.width / 2 - on.x) * catches;
    on.y += (box.top + box.height / 2 - on.y) * catches;
    on.w += (box.width - on.w) * catches;
    on.h += (box.height - on.h) * catches;
    const blends = 1 - Math.exp(-dt / (HUES_MS / 3));
    hues = hues.map((part, at) => part + (dyed[at]! - part) * blends);

    const colour = getComputedStyle(probe).backgroundColor;
    if (reader && colour !== ground) {
      ground = colour;
      reader.fillStyle = colour;
      reader.fillRect(0, 0, 1, 1);
      rgb = [...reader.getImageData(0, 0, 1, 1).data].map((part) => part / 255);
    }
    const { at, canvas, gl } = made;
    const area = Math.max(1, innerWidth * innerHeight);
    fitCanvas(canvas, Math.max(1, Math.sqrt(PIXELS / area)));
    gl.viewport(0, 0, canvas.width, canvas.height);
    const seconds = clock / 1000;
    gl.uniform2f(at.uSize, innerWidth, innerHeight);
    gl.uniform4f(at.uBox, on.x, on.y, on.w / 2, on.h / 2);
    gl.uniform1f(at.uReach, values.reach);
    gl.uniform1f(at.uSoft, SOFT);
    gl.uniform3f(at.uGround, rgb[0]!, rgb[1]!, rgb[2]!);
    gl.uniform1f(at.uEdge, values.edge);
    gl.uniform1f(at.uFade, values.fade);
    gl.uniform1f(at.uHalo, values.halo * (0.9 + 0.1 * Math.sin(seconds * 2)));
    gl.uniform1f(at.uClear, values.clear);
    gl.uniform1f(at.uTime, seconds);
    gl.uniform1f(at.uPixel, innerWidth / Math.max(1, canvas.width));
    gl.uniform3fv(at.uHues, hues);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  frame = requestAnimationFrame(draw);

  return {
    at: () => ({ hues, values: { ...values } }),
    dye(next) {
      dyed = next.flat();
    },
    follow(next) {
      what = next;
    },
    node,
    remove() {
      cancelAnimationFrame(frame);
      probe.remove();
      if (holder === own || !made) node.remove();
    },
    to(next, { delay = 0, ease = EVEN, ms }) {
      for (const [key, to] of Object.entries(next) as [Key, number][])
        turns.set(key, {
          began: clock,
          delay,
          ease,
          from: values[key],
          ms,
          to,
        });
    },
  };
}
