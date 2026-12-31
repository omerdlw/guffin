import type { RefObject } from "react";
import { frame } from "@omerdlw/motion";
import { TALL_FADE_FROM } from "@/design/tokens/backdrop";
import { hexRgb, PAGE_NEUTRAL } from "@/design/tokens/colour";
import {
  afterPaint,
  pointerFromCentre,
  pointerSample,
  watchPointer,
} from "../core/engine";
import { feel, oscillate } from "../core/math";
import { PASSAGES } from "../core/passage";
import {
  advance,
  type Beam,
  footIn,
  retreat,
  softAt,
  spreadOf,
  FRONT_FROM,
  FRONT_RUN,
  score,
  stand,
} from "./beam";
import {
  bindFullscreen,
  createProgram,
  EXPOSURE_GLSL,
  exposureGain,
  fitCanvas,
  HASH_GLSL,
  letGo,
  programFor,
  readable,
  readPicture,
  sampleClamped,
  uniforms,
} from "./gl";
import type { Hues } from "./hues";
import type { useScrollY } from "./projection";
import { sketch, type Sketch } from "./sketch";

interface Mass {
  vx: number;
  vy: number;
  x: number;
  y: number;
}

interface Reel {
  gain: number;
  halo: WebGLTexture;
  hues: Hues;
  levels: WebGLTexture[];
  size: [number, number];
  src: string;
  streak: WebGLTexture;
  texture: WebGLTexture;
}

type Rgb = readonly [number, number, number];

const PROJECTION_GROUND_NEUTRAL: Rgb = hexRgb(PAGE_NEUTRAL);

function watchGround(onChange: (rgb: Rgb) => void): () => void {
  const swatch = document.createElement("canvas");
  swatch.width = swatch.height = 1;
  const paint = swatch.getContext("2d", { willReadFrequently: true });
  let waiting = 0;
  let task = 0;
  let last = "";
  const read = () => {
    task = 0;
    const colour = getComputedStyle(document.body).backgroundColor;
    if (!paint || colour === last) return;
    last = colour;
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = colour;
    paint.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = paint.getImageData(0, 0, 1, 1).data;
    onChange([r / 255, g / 255, b / 255]);
  };
  const schedule = () => {
    if (waiting || task) return;
    waiting = requestAnimationFrame(() => {
      waiting = 0;
      task = window.setTimeout(read, 0);
    });
  };
  const palette = new MutationObserver(schedule);
  palette.observe(document.documentElement, {
    attributeFilter: ["style"],
    attributes: true,
  });
  schedule();
  return () => {
    palette.disconnect();
    cancelAnimationFrame(waiting);
    clearTimeout(task);
  };
}

export interface Wiring {
  defocusAt: RefObject<((y: number) => number) | undefined>;
  foot: readonly [number, number];
  onCut?: (src: string) => void;
  onFail: () => void;
  onLive: (live: boolean) => void;
  onRestore: () => void;
  onShade: (own: boolean) => void;
  scrim: readonly [number, number];
  scrollY: ReturnType<typeof useScrollY>;
}

interface Opening {
  beam: Beam;
  falls: boolean;
  over: boolean;
  hurries: boolean;
  leave: (() => void) | null;
  ms: number;
  progress: number;
  reach: number;
  scrolled: number;
  since: number | null;
  source: number;
  from: number;
  around: Share;
  spread: number;
}

type Share = readonly [number, number, number, number];

interface Pose {
  aspect: number;
  box: Share;
  foot: readonly [number, number];
  land: Share;
  scrim: readonly [number, number];
}

export interface Stance {
  bounds: DOMRect;
  camera: Mass;
  clock: number;
  lens: Mass | null;
  parallax: [number, number];
  rack: number;
}

export interface Projector {
  alive: () => boolean;
  beam: (beam: Beam) => void;
  fall: (beam: Beam) => boolean;
  paint: (beam: Beam) => boolean;
  unpaint: (beam: Beam) => boolean;
  hold: (still: boolean) => void;
  pose: (pose: Pose | null) => void;
  rewire: (wiring: Wiring) => void;
  rest: () => void;
  sharpen: () => void;
  stance: () => Stance;
  preload: (src: string) => void;
  show: (src: string) => void;
  stop: () => void;
}

interface ProjectionOptions extends Wiring {
  beam: Beam | null;
  cut: number;
  focus: [number, number];
  halation: number;
  premiere: boolean;
  reduced: boolean;
  shown: RefObject<boolean>;
  src: string;
  stance?: Stance;
  wipe?: boolean;
}

const PROJECTION_STREAK_GAIN = 2.5;

const PROJECTION_LEVEL_WIDTHS = [960, 320, 110] as const;

const PROJECTION_HALO_WIDTH = 320;

const PROJECTION_HALO_FROM = 0.62;

const PROJECTION_BLUR_ROUNDS = 2;

const PROJECTION_UNIFORMS = [
  "uImage",
  "uLevel1",
  "uLevel2",
  "uLevel3",
  "uHalo",
  "uImageB",
  "uLevelB1",
  "uLevelB2",
  "uLevelB3",
  "uHaloB",
  "uStreak",
  "uSketch",
  "uPaint",
  "uAspect",
  "uBox",
  "uLand",
  "uCanvas",
  "uSheet",
  "uImageSize",
  "uImageSizeB",
  "uCut",
  "uWipe",
  "uFocus",
  "uWeave",
  "uParallax",
  "uPool",
  "uPoolTrail",
  "uMotion",
  "uRack",
  "uDefocus",
  "uFoot",
  "uGround",
  "uVelocity",
  "uRush",
  "uHalation",
  "uGain",
  "uScrim",
  "uGrain",
  "uTime",
  "uFx",
  "uIntro",
  "uSoft",
  "uPremiere",
  "uRim",
  "uBeam",
  "uSource",
  "uBloom",
  "uHues",
  "uAround",
  "uSpread",
  "uShade",
  "uOver",
] as const;

const PROJECTION_GRAIN = 0.09;

const PROJECTION_FRAME_MS = 1000 / 24;

const PROJECTION_INTRO_MS = PASSAGES.scene.enter;

const PROJECTION_CAMERA = feel({ duration: 0.887, bounce: 0.392 });

const PROJECTION_LENS = feel({ duration: 0.618, bounce: 0 });

const PROJECTION_LINGER = 4000;

const PROJECTION_WAKE_MS = 4000;
const PROJECTION_WAKING = feel({ duration: 3, bounce: 0 });

const between = (from: number, to: number, share: number) =>
  from + (to - from) * share;

const PROJECTION_EXPOSURE = 0.58;

const PROJECTION_EXPOSURE_MAX = 1.6;

const PROJECTION_LENS_EXPOSURE = 0.12;

const PROJECTION_TRAIL_MAX = 0.32;

const PROJECTION_MAX_TEXTURE = 3840;

const PROJECTION_DEVICE_CAP = 2;

const PROJECTION_PIXEL_BUDGET = 3840 * 2160;

const PROJECTION_DEFOCUS_LAG = 0.16;

const PROJECTION_FAST = 4200;

const PROJECTION_SETTLING_MS = 9000;

const RUSH_EXPOSURE_S = 1 / 60;
const RUSH_MOST_PX = 36;
const RUSH_LAG_S = 0.06;
const RUSH_JUMP = 15_000;
const RUSH_LEAST_PX = 0.4;

export const rushOf = (speed: number): number =>
  Math.abs(speed) > RUSH_JUMP
    ? 0
    : RUSH_MOST_PX * Math.tanh((speed * RUSH_EXPOSURE_S) / RUSH_MOST_PX);

const FULL_BOX = [0, 0, 1, 1] as const;

const PROJECTION_STALL_MS = 50;

const HAND_OVER_DARK = 0.1;

const PROJECTION_SHARPEN_MS = 700;
const LIGHT_SHARPEN_MS = 1400;

const PROJECTION_IMPATIENT = 32;
const PROJECTION_HURRY_MS = 1800;
const PROJECTION_HURRIES_IN_MS = 220;

const PROJECTION_BLEED = 2;

const PROJECTION_UNPROJECTED: Projector = {
  alive: () => false,
  beam: () => {},
  fall: () => false,
  hold: () => {},
  paint: () => false,
  unpaint: () => false,
  pose: () => {},
  rest: () => {},
  rewire: () => {},
  sharpen: () => {},
  stance: () => ({
    bounds: new DOMRect(),
    camera: { vx: 0, vy: 0, x: 0, y: 0 },
    clock: 0,
    lens: null,
    parallax: [0, 0],
    rack: 0,
  }),
  preload: () => {},
  show: () => {},
  stop: () => {},
};

function pull(
  mass: Mass,
  tx: number,
  ty: number,
  dt: number,
  stiffness: number,
  damping: number,
) {
  const tone = { stiffness, damping };
  [mass.x, mass.vx] = oscillate(mass.x, mass.vx, tx, tone, dt);
  [mass.y, mass.vy] = oscillate(mass.y, mass.vy, ty, tone, dt);
}

const dissolve = (progress: number) => progress * progress * (3 - 2 * progress);

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uImage;
uniform sampler2D uLevel1;
uniform sampler2D uLevel2;
uniform sampler2D uLevel3;
uniform sampler2D uHalo;
uniform sampler2D uImageB;
uniform sampler2D uLevelB1;
uniform sampler2D uLevelB2;
uniform sampler2D uLevelB3;
uniform sampler2D uHaloB;
uniform sampler2D uStreak;
uniform sampler2D uSketch;
uniform sampler2D uPaint;
uniform float uAspect;
uniform vec4 uBox;
uniform vec4 uLand;
uniform vec2 uCanvas;
uniform vec2 uSheet;
uniform vec2 uImageSize;
uniform vec2 uImageSizeB;
uniform float uCut;
uniform float uWipe;
uniform vec2 uFocus;
uniform vec2 uWeave;
uniform vec2 uParallax;
uniform vec2 uPool;
uniform vec2 uPoolTrail;
uniform vec2 uMotion;
uniform float uRack;
uniform float uDefocus;
uniform vec2 uFoot;
uniform vec3 uGround;
uniform float uVelocity;
uniform float uRush;
uniform float uHalation;
uniform vec2 uGain;
uniform vec2 uScrim;
uniform float uGrain;
uniform float uTime;
uniform float uFx;
uniform float uIntro;
uniform float uSoft;
uniform float uPremiere;
uniform float uRim;
uniform vec4 uBeam;
uniform vec3 uSource;
uniform vec3 uBloom;
uniform vec3 uHues[3];
uniform vec4 uAround;
uniform float uSpread;
uniform vec3 uShade;
uniform float uOver;
in vec2 vUv;
out vec4 outColor;

vec2 spot;

const float OVERSCAN = 1.05;
const float CRISP = 0.7;
const float DRAIN = 0.94;
const float GROUND_TINT = 0.6;
const float STREAK_GAIN = ${PROJECTION_STREAK_GAIN.toFixed(1)};
${EXPOSURE_GLSL}
const vec2 SCRIM_REACH = vec2(0.42, 0.3);
const vec2 SCRIM_REACH_TALL = vec2(1.1, 0.42);
const float SCRIM_RISE = 0.06;
const float SCRIM_GAIN = 1.3;
const float INTRO_BLUR = 0.62;
const float INTRO_PUSH = 0.07;
const float INTRO_DARK = 0.2;
const float PREMIERE_PUSH = 0.24;
const float PREMIERE_FLARE = 5.0;
const float FRONT_FROM = ${FRONT_FROM.toFixed(3)};
const float FRONT_RUN = ${FRONT_RUN.toFixed(3)};
const float FADE_FROM = ${TALL_FADE_FROM.toFixed(2)};
const vec3 EYE = vec3(0.299, 0.587, 0.114);
const int SHAFT_TAPS = 10;
const float MEET = 0.45;
const float FAR = 1.24;
const float LIGHT_BLUR = 0.16;
const float GRADE = 0.1;
const vec3 GRADE_SHADE = vec3(0.42, 0.72, 1.0);
const vec3 GRADE_LIGHT = vec3(1.0, 0.86, 0.66);

float push() {
  return mix(uIntro * INTRO_PUSH, pow(uIntro, 2.6) * PREMIERE_PUSH, uPremiere);
}

vec2 cover(vec2 uv, vec2 imageSize) {
  uv = uLand.xy + uv * uLand.zw;
  float imageAspect = imageSize.x / imageSize.y;
  vec2 visible = uAspect > imageAspect
    ? vec2(1.0, imageAspect / uAspect)
    : vec2(uAspect / imageAspect, 1.0);
  float dolly = 1.0 + uFx * 0.034 * (0.5 - 0.5 * cos(uTime * 0.224));
  visible /= OVERSCAN * (1.0 + uRack * 0.012) * dolly * (1.0 + push());
  return uFocus * (1.0 - visible) + uv * visible;
}

${HASH_GLSL}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float dither() {
  return fract(52.9829189 * fract(
    dot(gl_FragCoord.xy + floor(uTime * 24.0) * 5.588238, vec2(0.06711056, 0.00583715))));
}

vec3 lampHue(float x) {
  x += 0.16 * (vnoise(vec2(x * 1.6 + 5.0, uTime * 0.22)) - 0.5);
  return x < 0.5
    ? mix(uHues[0], uHues[1], smoothstep(0.08, 0.5, x))
    : mix(uHues[1], uHues[2], smoothstep(0.5, 0.92, x));
}

struct Light {
  float high;
  float away;
  vec2 way;
  float ray;
  float rays;
  float front;
  float past;
  float wash;
  float full;
  float edge;
  float beside;
  float dry;
  float crisp;
};

float along(Light at, float often, float from, float turn) {
  return uSpread > 0.0
    ? vnoise(at.way * often * 0.42 + from + vec2(turn, -turn))
    : vnoise(vec2(at.ray * often + from, turn));
}

Light lightAt(float aspect, vec2 st, vec3 mood) {
  Light at;
  float open = uBloom.y;
  vec2 off = (spot - vec2(uBloom.x, uSource.x)) * vec2(aspect, 1.0);
  at.high = -off.y;
  vec2 from = vec2(off.x, at.high + MEET);
  at.way = normalize(vec2(from.x, -from.y));
  at.ray = atan(from.x, max(from.y, 0.01)) * 0.8;
  float corner = length(vec2(max(uBloom.x, 1.0 - uBloom.x) * aspect, uSource.x + MEET)) - MEET;
  at.away = (length(from) - MEET) * min(1.0, FAR / corner);
  if (uSpread > 0.0) {
    off = (spot - uAround.xy) * vec2(aspect, 1.0);
    vec2 past = abs(off) - uAround.zw;
    at.high = length(max(past, 0.0)) * uSpread;
    at.way = normalize(off + vec2(1e-5));
    at.ray = atan(at.way.y, at.way.x) * 0.5;
    at.away = at.high;
  }
  float drift = uTime * 0.12;
  float fine = along(at, 30.0, 90.0, drift * 0.4);
  float mid = along(at, 10.0, 40.0, drift * 0.24);
  float broad = along(at, 3.0, 10.0, drift * 0.12);
  at.rays = smoothstep(0.12, 0.88, fine * 0.1 + mid * 0.4 + broad * 0.5);
  at.front = FRONT_FROM + FRONT_RUN * uBeam.z
    + 0.14 * (broad - 0.5) * smoothstep(0.0, 0.2, uBeam.z);
  float aside = atan(from.x, max(from.y, 0.01)) / mix(0.1, 1.05, open);
  at.beside = uSpread > 0.0 ? 1.0 : exp(-aside * aside);

  float level = dot(textureLod(uPaint, st, 0.0).rgb, EYE);
  float soft = dot(textureLod(uLevel2, st, 0.0).rgb, EYE);
  float mean = dot(mood, EYE) + 0.02;
  float lead = mix(level / (level + mean), soft / (soft + mean), 0.6);
  float bleed = vnoise(spot * vec2(aspect, 1.0) * 7.0) - 0.5;
  at.past = at.front - at.away + 0.3 * (lead - 0.5) + 0.05 * bleed;
  vec2 laid = mat2(0.82, -0.57, 0.57, 0.82) * (spot * vec2(aspect, 1.0));
  at.past += 0.07 * (vnoise(laid * vec2(5.0, 34.0)) - 0.5);
  at.wash = smoothstep(-0.08, 0.32, at.past);
  at.full = smoothstep(0.08, 0.44, at.past);
  float near = (at.past - 0.08) / 0.13;
  at.edge = exp(-near * near);
  at.dry = smoothstep(-0.03, 0.15, at.past);
  float blur = 1.0 - clamp(at.past / 0.48, 0.0, 1.0);
  at.crisp = 1.0 - blur * blur;
  return at;
}

vec3 shafts(Light at, float aspect) {
  float seen = uBeam.w * step(0.0, at.high);
  float run = clamp(at.front - at.away, 0.1, 0.8);
  float start = dither();
  float mean = dot(textureLod(uLevel3, vec2(0.5), 0.0).rgb, EYE);
  float gain = clamp(0.3 / max(mean, 0.05), 0.42, 2.6);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < SHAFT_TAPS; i++) {
    if (seen < 0.004) break;
    float t = (float(i) + start) / float(SHAFT_TAPS);
    vec2 to = spot + at.way / vec2(aspect, 1.0) * run * t;
    vec3 c = textureLod(uLevel2, cover(clamp(to, 0.0, 1.0), uImageSize), 0.0).rgb;
    float most = max(c.r, max(c.g, c.b));
    float chroma = most - min(c.r, min(c.g, c.b));
    vec3 own = c / max(most, 0.04);
    c = mix(lampHue(to.x), own * own, 0.6 * smoothstep(0.1, 0.4, chroma)) * most * gain;
    float w = 1.0 - 0.5 * t;
    sum += c * smoothstep(0.08, 0.9, dot(c, EYE)) * w;
    total += w;
  }
  sum /= max(total, 0.001);
  vec3 hue = lampHue(spot.x);
  float back = at.front - 0.1 - at.away;
  float head = smoothstep(-0.26, 0.06, back) * mix(0.34, 1.0, exp(-max(back, 0.0) * 2.6));
  float thin = 1.0 / (1.0 + 0.7 * max(at.away, 0.0));
  float dust = 0.9 + 0.2 * along(at, 3.0, 7.0, at.away * 1.6 - uTime * 0.03);
  vec3 air = (sum * 0.95 + hue * 0.3) * head * thin * dust * mix(0.55, 1.2, at.rays) * at.beside * seen;

  float low = max(at.high, 0.0) / mix(0.4, 1.5, uBloom.y);
  float core = exp(-low * 26.0);
  float sill = (0.2 * exp(-low * 7.0) + 0.24 * core)
    * at.beside * (0.7 + 0.5 * at.rays) * (1.0 - 0.85 * uBloom.z);
  return air + mix(hue, vec3(1.0), 0.12 * core) * sill * uSource.z;
}

vec3 sketch(vec2 st, float aspect, Light at) {
  vec2 square = spot * vec2(aspect, 1.0);
  vec2 hand = vec2(vnoise(square * 26.0), vnoise(square * 26.0 + 50.0)) - 0.5;
  st += hand * 0.0008;
  float early = at.past + uBeam.y + 0.1 * (vnoise(square * 2.6 + 20.0) - 0.5);
  float begun = smoothstep(0.0, 0.1, uBeam.y);
  vec2 lines = texture(uSketch, st).rg;
  float bold = lines.r * smoothstep(0.0, 0.14, early);
  float fine = lines.g * smoothstep(0.0, 0.14, early - 0.08);
  float line = max(bold, fine * 0.6);
  float grain = 0.7 + 0.3 * vnoise(gl_FragCoord.xy * 0.6);
  float touched = smoothstep(-0.12, 0.08, at.past);
  vec3 own = textureLod(uPaint, st, 0.0).rgb;
  float most = max(own.r, max(own.g, own.b));
  vec3 coloured = mix(own / max(most, 0.04), lampHue(spot.x), 0.4);
  vec3 pencil = mix(vec3(0.82, 0.8, 0.76), coloured, touched);
  return begun * pencil * grain * line * (0.2 + 0.2 * touched);
}

vec2 slopeX;
vec2 slopeY;

vec3 look(sampler2D source, vec2 st) {
  return textureGrad(source, st, slopeX * CRISP, slopeY * CRISP).rgb;
}

vec3 reel(
  sampler2D image,
  sampler2D level1,
  sampler2D level2,
  sampler2D level3,
  vec2 st,
  float defocus
) {
  float p = defocus * 3.0;
  if (p < 0.002) return look(image, st);
  if (p < 1.0) return mix(look(image, st), look(level1, st), p);
  if (p == 1.0) return look(level1, st);
  if (p < 2.0) return mix(look(level1, st), look(level2, st), p - 1.0);
  return mix(look(level2, st), look(level3, st), min(p - 2.0, 1.0));
}

vec3 pic(vec2 st, float defocus) {
  return reel(uImage, uLevel1, uLevel2, uLevel3, st, defocus);
}

vec2 framed(vec2 turn, float z) {
  float aspect = uCanvas.x / uCanvas.y;
  vec2 drift = uFx * 0.0025 * vec2(sin(uTime * 0.11), cos(uTime * 0.083));
  vec2 hand = uFx * 0.0035 * vec2(
    vnoise(vec2(uTime * 0.42, 3.7)) - 0.5,
    vnoise(vec2(uTime * 0.37, 9.1)) - 0.5
  );
  float roll = uFx * 0.004 * (vnoise(vec2(uTime * 0.29, 5.3)) - 0.5);
  vec2 centred = spot + uWeave / uCanvas - 0.5 + drift + hand;
  centred *= vec2(aspect, 1.0);
  centred = vec2(
    centred.x * cos(roll) - centred.y * sin(roll),
    centred.x * sin(roll) + centred.y * cos(roll)
  ) / vec2(aspect, 1.0);
  centred /= 1.0 + dot(centred, turn * vec2(0.07, 0.05));
  float distant = smoothstep(0.1, 0.7, length((spot - vec2(0.5, 0.42)) * vec2(1.0, 1.25)));
  float depth = mix(0.35, 1.0, spot.y) * (0.7 + 0.6 * z) * (0.82 + 0.36 * distant);
  float breath = 0.5 - 0.5 * cos(uTime * 0.224);
  centred *= 1.0 - uFx * 0.01 * breath * (depth - 0.6);
  return centred + 0.5 - turn * depth * vec2(0.03, 0.018);
}

vec3 inAir(vec3 color, Light at, float aspect) {
  float ends = 1.0 - smoothstep(uSource.y - 0.2, uSource.y, spot.y)
    * smoothstep(0.0, 0.08, uSource.x - uSource.y);
  vec3 lit = shafts(at, aspect) * ends
    * (1.0 - 0.85 * smoothstep(0.02, 0.4, dot(color, EYE)))
    * (1.0 - 0.55 * at.wash);
  float peak = max(lit.r, max(lit.g, lit.b)) + 0.0001;
  return color + (1.0 - color) * lit * ((1.0 - exp(-peak)) / peak);
}

void main() {
  spot = uBox.xy + vUv * uBox.zw;
  float z = dot(
    texture(uLevel2, cover(spot, uImageSize)).rgb,
    vec3(0.299, 0.587, 0.114)
  );
  if (uCut > 0.0) {
    float zB = dot(
      texture(uLevelB2, cover(spot, uImageSizeB)).rgb,
      vec3(0.299, 0.587, 0.114)
    );
    z = mix(z, zB, uCut);
  }
  vec2 uv = framed(uParallax, z);
  bool throwing = uBeam.x > 0.5;
  vec2 st = cover(uv, uImageSize);
  vec2 stB = cover(uv, uImageSizeB);
  slopeX = dFdx(st);
  slopeY = dFdy(st);

  float aspect = uCanvas.x / uCanvas.y;
  Light at;
  vec2 drawn = st;
  if (throwing) at = lightAt(aspect, st, textureLod(uLevel3, vec2(0.5), 0.0).rgb);
  vec2 here = (spot - uPool) * vec2(aspect, 1.0);
  float reach = length(here);
  vec2 trail = -uPoolTrail * vec2(aspect, 1.0);
  float run = dot(trail, trail);
  float caught = run > 1e-8
    ? length(here - trail * clamp(dot(here, trail) / run, 0.0, 1.0))
    : reach;
  float away = smoothstep(0.1, 0.6, reach) * uRack;
  float pool = (1.0 - smoothstep(0.0, 0.58, caught)) * uRack
    / (1.0 + sqrt(run) * 1.5);

  float foot = uFoot.y * smoothstep(uFoot.x, 1.0, spot.y);
  float opened = 1.0 - uIntro;
  float unsharp = mix(
    uIntro * INTRO_BLUR,
    1.0 - smoothstep(0.1, 0.7, opened),
    uPremiere
  );
  if (throwing) unsharp = LIGHT_BLUR * (1.0 - at.crisp);
  unsharp += uSoft;
  float focus = min(uDefocus + foot + unsharp, 1.0);
  float rack = uWipe * sin(uCut * 3.14159265);
  float focusOut = min(focus + uWipe * uCut * 0.55, 1.0);

  vec2 motion = drawn - cover(framed(uParallax - uMotion, z), uImageSize);
  float swung = length(motion);
  motion += uRush * slopeY;
  float smear = length(motion / max(abs(vec2(slopeX.x, slopeY.y)), vec2(1e-6)));
  vec3 color;
  if (smear > 0.75) {
    float taps = clamp(ceil(smear / 2.5) + 2.0, 3.0, 16.0);
    float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float total = 0.0;
    color = vec3(0.0);
    for (int i = 0; i < 16; i++) {
      if (float(i) >= taps) break;
      float t = (float(i) + start) / taps - 0.5;
      float w = 1.0 - t * t * 2.0;
      color += pic(st + motion * t, focusOut) * w;
      total += w;
    }
    color /= total;
  } else {
    color = pic(st, focusOut);
  }

  float split = throwing ? 0.0 : uVelocity * 0.007 + swung * 0.3;
  if (split > 0.0002) {
    vec2 outward = st - vec2(0.5);
    color.r = pic(st + outward * split, focusOut).r;
    color.b = pic(st - outward * split, focusOut).b;
  }

  vec3 haloRgb = texture(uHalo, st).rgb;
  vec3 mood = texture(uLevel3, vec2(0.5)).rgb;
  vec3 soft = texture(uLevel2, st).rgb;

  vec2 stIn = stB;
  float w = 0.0;
  if (uCut > 0.0) {
    w = uCut;
    float focusIn = focus;
    if (uWipe > 0.5) {
      stIn = cover((uv - 0.5) / (1.0 + 0.04 * (1.0 - uCut)) + 0.5, uImageSizeB);
      float light = dot(texture(uLevelB2, stIn).rgb, vec3(0.299, 0.587, 0.114));
      float grain = vnoise(spot * vec2(2.2, 3.4) + uTime * 0.04);
      float late = clamp(0.75 * (1.0 - light) + 0.25 * grain, 0.0, 1.0);
      w = smoothstep(late * 0.45, late * 0.45 + 0.55, uCut);
      focusIn = min(focus + (1.0 - uCut) * 0.55, 1.0);
      color *= 1.0 + rack * 0.06;
    }
    vec3 next = reel(uImageB, uLevelB1, uLevelB2, uLevelB3, stIn, focusIn)
      * (1.0 + rack * 0.06);
    color = mix(color, next, w);
    haloRgb = mix(haloRgb, texture(uHaloB, stIn).rgb, w);
    mood = mix(mood, texture(uLevelB3, vec2(0.5)).rgb, w);
    soft = mix(soft, texture(uLevelB2, stIn).rgb, w);
  }
  if (throwing) color = mix(texture(uPaint, st).rgb, color, at.dry);
  float halo = dot(haloRgb, vec3(0.3333));
  const vec3 WARM = vec3(1.0, 0.36, 0.16);
  float exposure = mix(uGain.x, uGain.y, w);
  vec3 moodTone = mood / max(max(mood.r, max(mood.g, mood.b)), 0.05);
  float warmth = clamp((moodTone.r - moodTone.b) * 1.4, 0.0, 1.0);
  float warmShare = 0.5 * (1.0 - warmth);
  float glare = mix(0.55, 1.0, (exposure - EXPOSURE_FLOOR) / (1.0 - EXPOSURE_FLOOR));
  vec3 hue = haloRgb / max(max(haloRgb.r, max(haloRgb.g, haloRgb.b)), 0.04);
  color += mix(hue, WARM, warmShare) * halo * uHalation * glare
    * (1.0 + away * 0.9 + pool * 0.6);

  if (pool > 0.002) {
    float lit = texture(uStreak, st).r / STREAK_GAIN;
    color += vec3(0.32, 0.6, 1.0) * lit * pool * pool * 7.0;
  }

  float calm = uFx * (1.0 - uDefocus);
  if (calm > 0.01) {
    vec3 moodHue = mood / max(max(mood.r, max(mood.g, mood.b)), 0.05);
    vec3 glowCol = mix(moodHue, WARM, 0.4 * (1.0 - warmth));

    color += max(soft - 0.5, 0.0) * 0.8 * calm;

    vec2 leakAt = vec2(0.94 + 0.05 * sin(uTime * 0.13), 0.12 + 0.1 * cos(uTime * 0.1));
    float leakD = length((spot - leakAt) * vec2(aspect, 1.0));
    float leak = exp(-leakD * leakD * 4.0) * (0.6 + 0.4 * sin(uTime * 0.37));
    color = 1.0 - (1.0 - color) * (1.0 - glowCol * leak * 0.22 * calm);

    vec2 mp = spot * vec2(aspect, 1.0) * vec2(1.6, 2.4) + uParallax * 0.3
      + vec2(uTime * 0.012, -uTime * 0.004);
    float fog = vnoise(mp) * 0.65 + vnoise(mp * 2.3 + 9.0) * 0.35;
    fog = smoothstep(0.38, 0.85, fog);
    float band = exp(-pow((spot.y - 0.34) * 2.6, 2.0));
    vec3 mist = mix(texture(uLevel3, st).rgb, texture(uLevelB3, stIn).rgb, w)
      * 1.3 + 0.05;
    color = mix(color, mist, fog * band * 0.18 * calm);

    float rim = length((spot - 0.5 + uParallax * 0.035) * vec2(aspect * 0.8, 1.0));
    color *= 1.0 - smoothstep(0.38, 1.0, rim) * 0.3 * calm;
  }

  float unlit = 0.0;
  if (uPremiere > 0.5 && uIntro > 0.0) {
    float level = dot(texture(uLevel3, st).rgb, EYE);
    float lead = smoothstep(0.12, 0.78, level / (level + dot(mood, EYE) + 0.02));
    float late = 0.7 * (1.0 - lead)
      + 0.2 * vnoise(spot * vec2(aspect * 2.0, 2.0) + 2.0)
      + 0.1 * length((spot - vec2(0.5, 0.45)) * vec2(aspect * 0.6, 1.0));
    float lit = smoothstep(late * 0.46, late * 0.46 + 0.54, opened / 0.82);
    unlit = 1.0 - lit;
    color *= lit * (1.0 + 1.4 * lit * unlit);

    float flare = smoothstep(0.02, 0.2, opened) * (1.0 - smoothstep(0.24, 0.72, opened));
    float streak = texture(uStreak, st).r / STREAK_GAIN;
    color += mix(vec3(0.32, 0.6, 1.0), hue, 0.45) * streak * flare * PREMIERE_FLARE;
  }

  color = shoulder(color * exposure * (1.0 - (1.0 - uPremiere) * uIntro * INTRO_DARK));

  float shade = dot(color, vec3(0.299, 0.587, 0.114));
  vec3 grade = mix(
    mix(moodTone, GRADE_SHADE, 0.6),
    mix(moodTone, GRADE_LIGHT, 0.6),
    smoothstep(0.12, 0.7, shade)
  );
  grade /= max(dot(grade, vec3(0.299, 0.587, 0.114)), 0.05);
  color *= mix(vec3(1.0), grade, GRADE * (1.0 - uDefocus));

  if (uScrim.y > 0.0) {
    float phone = uPremiere * (1.0 - smoothstep(0.75, 1.25, aspect));
    vec2 reach = mix(SCRIM_REACH, SCRIM_REACH_TALL, phone);
    float at = length((spot - vec2(0.5, uScrim.x - SCRIM_RISE * phone)) / reach);
    float depth = uScrim.y * mix(1.0, SCRIM_GAIN, phone);
    color *= 1.0 - depth * (1.0 - smoothstep(0.0, 1.0, at));
  }

  float grey = dot(color, vec3(0.299, 0.587, 0.114));
  float groundLuma = max(dot(uGround, vec3(0.299, 0.587, 0.114)), 0.0001);
  vec3 drained = mix(
    vec3(grey),
    clamp(uGround * (grey / groundLuma), 0.0, 1.0),
    GROUND_TINT
  );
  color = mix(color, drained, uDefocus * DRAIN + away * 0.16);

  float lift = pool * pool;
  color *= 1.0 + lift * 0.2 - (uRack - pool) * 0.07;
  color += vec3(1.0, 0.5, 0.2) * grey * lift * 0.05;

  color += uGround * unlit * (1.0 - smoothstep(0.0, 0.45, opened));

  float shown = 1.0;
  bool over = throwing && uOver > 0.5;
  float cover = 1.0;
  if (throwing) {
    color = clamp(color, 0.0, 1.0);
    vec3 lamp = lampHue(spot.x);
    lamp /= max(dot(lamp, EYE), 0.2);
    vec3 surface = pow(color, vec3(mix(1.35, 1.0, at.full)));
    surface *= mix(vec3(1.0), lamp, 0.22 * at.edge) * (1.0 + 0.4 * at.edge);
    float wash = over ? at.wash * smoothstep(0.0, 0.04, uBeam.z) : at.wash;
    color = min(surface, 1.0) * wash + (over ? vec3(0.0) : uGround * (1.0 - wash));
    vec3 lines = sketch(drawn, aspect, at) * (1.0 - at.full);
    color += (1.0 - color) * (1.0 - exp(-lines));
    shown = over ? wash : max(wash, 0.25);
    if (over) cover = wash;
  }

  vec2 cell = floor(gl_FragCoord.xy);
  float n = hash(cell) * 0.7 + hash(floor(cell / 2.0) + 17.0) * 0.3 - 0.5;
  float luma = dot(color, vec3(0.299, 0.587, 0.114));
  color += shown * n * uGrain * (0.6 + 0.4 * (1.0 - abs(luma * 2.0 - 1.0)));

  vec2 rim = min(gl_FragCoord.xy, uSheet - gl_FragCoord.xy);
  float keep = step(uRim, min(rim.x, rim.y));
  float solid = 1.0;
  if (uShade.x > 0.5) {
    float down = clamp(
      (spot.y * uShade.y - uShade.z - FADE_FROM) / (1.0 - FADE_FROM), 0.0, 1.0);
    solid = 1.0 - down * down * down * (down * (down * 6.0 - 15.0) + 10.0);
    if (throwing) {
      color = clamp(color, 0.0, 1.0) * solid;
      color = inAir(color, at, aspect);
    } else color = clamp(color, 0.0, 1.0) * solid;
    solid = min(1.0, max(solid, max(color.r, max(color.g, color.b))));
    color = min(color, solid);
  }
  if (over) {
    color = inAir(clamp(color, 0.0, 1.0), at, aspect);
    solid = max(cover, max(color.r, max(color.g, color.b)));
    color = min(color, solid);
  }
  outColor = vec4(color * keep, solid * keep);
}`;

const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
uniform float uThreshold;
in vec2 vUv;
out vec4 outColor;

vec3 read(vec2 uv) {
  vec3 c = texture(uSource, uv).rgb;
  return uThreshold >= 0.0 ? max(c - uThreshold, 0.0) : c;
}

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 c = read(uv) * 0.2270270270;
  c += (read(uv + uStep * 1.3846153846) + read(uv - uStep * 1.3846153846)) * 0.3162162162;
  c += (read(uv + uStep * 3.2307692308) + read(uv - uStep * 3.2307692308)) * 0.0702702703;
  outColor = vec4(c, 1.0);
}`;

const STREAK = `#version 300 es
precision highp float;
uniform sampler2D uSource;
in vec2 vUv;
out vec4 outColor;

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 streak = vec3(0.0);
  float total = 0.0;
  for (int i = -12; i <= 12; i++) {
    float f = float(i) / 12.0;
    float w = exp(-abs(f) * 3.0);
    streak += texture(uSource, uv + vec2(f * 0.24, 0.0)).rgb * w;
    total += w;
  }
  float lit = dot(streak / total, vec3(0.3333)) * ${PROJECTION_STREAK_GAIN.toFixed(1)};
  outColor = vec4(vec3(lit), 1.0);
}`;

async function decodeAside(
  src: string,
  width: number,
  height: number,
): Promise<ImageBitmap | null> {
  try {
    const response = await fetch(src, { mode: "cors" });
    if (!response.ok) return null;
    return await createImageBitmap(await response.blob(), {
      resizeHeight: height,
      resizeQuality: "high",
      resizeWidth: width,
    });
  } catch {
    return null;
  }
}

async function decodeWhole(src: string): Promise<ImageBitmap | null> {
  try {
    const response = await fetch(src, { mode: "cors" });
    if (!response.ok) return null;
    const blob = await response.blob();
    const whole = await createImageBitmap(blob);
    if (whole.width <= PROJECTION_MAX_TEXTURE) return whole;
    const height = Math.round(
      (whole.height * PROJECTION_MAX_TEXTURE) / whole.width,
    );
    whole.close();
    return await createImageBitmap(blob, {
      resizeHeight: height,
      resizeQuality: "high",
      resizeWidth: PROJECTION_MAX_TEXTURE,
    });
  } catch {
    return null;
  }
}

export function project(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  {
    beam: thrownBeam,
    cut: cutRun,
    focus,
    halation,
    premiere,
    reduced,
    shown,
    src,
    stance,
    wipe = false,
    ...wiring
  }: ProjectionOptions,
): Projector {
  let wire: Wiring = wiring;
  let pose: Pose | null = null;
  let posed = false;
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
    stencil: false,
  });
  if (!gl) {
    wire.onFail();
    return PROJECTION_UNPROJECTED;
  }
  const program = createProgram(gl, FRAGMENT);
  if (!program) {
    wire.onFail();
    return PROJECTION_UNPROJECTED;
  }
  gl.useProgram(program);
  const mainVao = gl.createVertexArray();
  gl.bindVertexArray(mainVao);
  bindFullscreen(gl, program);
  const u = uniforms(gl, program, PROJECTION_UNIFORMS);
  const samplers = [
    u.uImage,
    u.uLevel1,
    u.uLevel2,
    u.uLevel3,
    u.uHalo,
    u.uImageB,
    u.uLevelB1,
    u.uLevelB2,
    u.uLevelB3,
    u.uHaloB,
    u.uStreak,
    u.uSketch,
    u.uPaint,
  ];
  samplers.forEach((location, unit) => gl.uniform1i(location, unit));

  let current: Reel | null = null;
  let next: Reel | null = null;
  let loading: string | null = null;
  let pending: string | null = null;
  let spare: Reel | null = null;
  let spareLoading: string | null = null;
  let cut = 0;
  let sharper = false;
  let ready = false;
  let disposed = false;
  let lost = false;
  let visible = true;
  let running = false;
  let leave = () => {};
  let resized = true;
  let tick = -1;
  let clock = stance?.clock ?? 0;
  let heldAt: number | null = null;
  let stood = stance ? performance.now() - stance.clock * 1000 : 0;
  let wokeAt = Number.NEGATIVE_INFINITY;
  let weave: [number, number] = [0, 0];
  let parallax: [number, number] = stance?.parallax ?? [0, 0];
  let shutter: [number, number] = [0, 0];
  let rack = stance?.rack ?? 0;
  let poolAt: [number, number] = [0.5, 0.5];
  let trail: [number, number] = [0, 0];
  let scrolled = wire.scrollY.get();
  const camera: Mass = { vx: 0, vy: 0, x: 0, y: 0, ...stance?.camera };
  const lens: Mass = { vx: 0, vy: 0, x: 0, y: 0, ...stance?.lens };
  let lensSeen = Boolean(stance?.lens);
  let velocity = 0;
  let rush = 0;
  let defocus = -1;
  let intro = 0;
  let introFor = 0;
  let opening: Opening | null = null;
  let drawn: Sketch | null = null;
  let drawing = false;
  let ground: Rgb = PROJECTION_GROUND_NEUTRAL;
  const bindReel = (reel: Reel, unit: number) => {
    [reel.texture, ...reel.levels, reel.halo].forEach((target, index) => {
      gl.activeTexture(gl.TEXTURE0 + unit + index);
      gl.bindTexture(gl.TEXTURE_2D, target);
    });
  };

  const drop = (reel: Reel | null) => {
    if (!reel) return;
    [reel.texture, ...reel.levels, reel.halo, reel.streak].forEach((target) =>
      gl.deleteTexture(target),
    );
  };

  let cssWidth = 0;
  let cssHeight = 0;
  let bounds: DOMRect | null = stance?.bounds ?? null;
  let boundsAt = Number.NaN;
  let settling = 0;
  let recheck: (() => void) | null = null;
  const drawOn = (all: boolean) => {
    if (!drawing || !drawn) return;
    do drawing = drawn.next();
    while (all && drawing);
    gl.bindVertexArray(mainVao);
    gl.useProgram(program);
  };
  const wipeOut = () => {
    drawn?.free();
    drawn = null;
    drawing = false;
  };

  const aim = () => {
    if (!opening) return;
    const { height, left, top, width } = canvas.getBoundingClientRect();
    opening.source = footIn(top, height / opening.reach, innerHeight);
    opening.from = width > 0 ? (innerWidth / 2 - left) / width : 0.5;
    const box = opening.beam.around?.();
    const tall = height / opening.reach;
    if (!box || !tall || !width) return;
    opening.around = [
      (box.left + box.width / 2 - left) / width,
      (box.top + box.height / 2 - top) / tall,
      box.width / 2 / tall,
      box.height / 2 / tall,
    ];
    opening.spread =
      (spreadOf(box, innerWidth, innerHeight) * tall) / innerHeight;
  };

  const extend = (own: Opening) => {
    canvas.style.height = "";
    const { height, top } = canvas.getBoundingClientRect();
    own.reach = Math.max(
      1,
      footIn(top, height, innerHeight + PROJECTION_BLEED * 2),
    );
    canvas.style.height = `${height * own.reach}px`;
    resized = true;
  };

  const settle = (leaves = false) => {
    if (!opening) return;
    const { over } = opening;
    opening.leave?.();
    opening.beam.draw?.(1);
    opening = null;
    wipeOut();
    canvas.style.height = "";
    resized = true;
    if (!over) wire.onShade(false);
    if (!ready || disposed || lost) return;
    if (over && !running) draw();
    if (!leaves) void sharpen();
  };

  const openingOf = (beam: Beam): Opening => ({
    around: FULL_BOX,
    beam,
    falls: false,
    from: 0.5,
    hurries: false,
    leave: null,
    ms: 0,
    over: false,
    progress: 0,
    reach: 1,
    scrolled: wire.scrollY.get(),
    since: null,
    source: 1,
    spread: 0,
  });

  const beginSketch = () => {
    if (!current) return;
    drawn = sketch(gl, current.texture, current.size);
    drawing = true;
  };
  const redraw = () => {
    if (!drawing) return;
    wipeOut();
    beginSketch();
  };

  const land = () => {
    drop(current);
    current = next;
    redraw();
    next = null;
    cut = 0;
    sharper = false;
    queueMicrotask(drain);
  };

  const fall = (beam: Beam): boolean => {
    if (!ready || !running || !current || pose || reduced) return false;
    const before = opening;
    if (before && before.ms <= 0) return false;
    if (next) land();
    before?.beam.draw?.(1);
    opening = {
      ...(before ?? { ...openingOf(beam), progress: 1 }),
      beam,
      falls: true,
      ms: beam.length(),
      since: null,
    };
    if (!before) {
      wire.onShade(true);
      extend(opening);
      beginSketch();
    }
    aim();
    draw();
    return true;
  };

  const hold = (still: boolean) => {
    if (still === (heldAt !== null)) return;
    const now = performance.now();
    if (heldAt !== null) {
      stood += now - heldAt;
      wokeAt = now;
    }
    heldAt = still ? now : null;
    run();
  };

  const overlay = (beam: Beam, falls: boolean): boolean => {
    if (!ready || disposed || lost || !current || pose || reduced) return false;
    if (next) land();
    const before = falls ? opening : null;
    before?.beam.draw?.(1);
    opening = {
      ...(before ?? { ...openingOf(beam), progress: falls ? 1 : 0 }),
      beam,
      falls,
      hurries: false,
      ms: beam.length(),
      over: true,
      since: null,
    };
    if (!drawn) beginSketch();
    aim();
    hold(false);
    draw();
    return true;
  };

  const darken = (beam: Beam): boolean => {
    const own = openingOf(beam);
    settle();
    opening = own;
    const leave = stand(
      beam,
      () => {
        own.leave = null;
        own.ms = beam.length();
        if (own.ms <= 0 && opening === own) settle();
        if (ready) draw();
      },
      current?.hues,
    );
    if (!leave) {
      opening = null;
      return false;
    }
    if (opening !== own) return true;
    if (own.ms <= 0) own.leave = leave;
    wire.onShade(true);
    extend(own);
    beginSketch();
    aim();
    return true;
  };

  const measure = () => {
    aim();
    if (rack <= 0.001) return;
    const y = wire.scrollY.get();
    if (!bounds || pose || y !== boundsAt) {
      bounds = canvas.getBoundingClientRect();
      boundsAt = y;
      return;
    }
    if (performance.now() > settling || recheck) return;
    recheck = afterPaint(() => {
      recheck = null;
      if (!running || !bounds || wire.scrollY.get() !== boundsAt) return;
      bounds = canvas.getBoundingClientRect();
    });
  };

  const draw = () => {
    if (resized) {
      cssWidth = canvas.clientWidth;
      cssHeight = canvas.clientHeight;
      const area = (cssWidth * cssHeight) / (opening?.reach ?? 1);
      const budget =
        area > 0
          ? Math.sqrt(PROJECTION_PIXEL_BUDGET / area)
          : PROJECTION_DEVICE_CAP;
      fitCanvas(canvas, Math.max(1, Math.min(PROJECTION_DEVICE_CAP, budget)));
      resized = false;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!current) return;
    const incoming = next ?? current;
    bindReel(current, 0);
    bindReel(incoming, 5);
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_2D, current.streak);
    gl.activeTexture(gl.TEXTURE11);
    gl.bindTexture(gl.TEXTURE_2D, drawn?.lines ?? current.streak);
    gl.activeTexture(gl.TEXTURE12);
    gl.bindTexture(gl.TEXTURE_2D, drawn?.paint ?? current.streak);
    const reach = opening?.reach ?? 1;
    const box = pose?.box ?? ([0, 0, 1, reach] as const);
    const foot = pose?.foot ?? wire.foot;
    const scrim = pose?.scrim ?? wire.scrim;
    gl.uniform4f(u.uBox, box[0], box[1], box[2], box[3]);
    const land = pose?.land ?? FULL_BOX;
    gl.uniform4f(u.uLand, land[0], land[1], land[2], land[3]);
    gl.uniform1f(
      u.uAspect,
      pose?.aspect ?? (canvas.width / canvas.height) * reach,
    );
    gl.uniform2f(u.uCanvas, canvas.width / box[2], canvas.height / box[3]);
    gl.uniform2f(u.uSheet, canvas.width, canvas.height);
    gl.uniform2f(u.uImageSize, current.size[0], current.size[1]);
    gl.uniform2f(u.uImageSizeB, incoming.size[0], incoming.size[1]);
    gl.uniform1f(u.uCut, next ? dissolve(cut) : 0);
    gl.uniform1f(u.uWipe, wipe && !sharper ? 1 : 0);
    gl.uniform2f(u.uFocus, focus[0], focus[1]);
    gl.uniform2f(u.uWeave, weave[0], weave[1]);
    gl.uniform2f(u.uParallax, parallax[0], parallax[1]);
    if (rack > 0.001) {
      const { height, left, top, width } =
        bounds ?? canvas.getBoundingClientRect();
      poolAt = [
        box[0] + ((lens.x - left) / width) * box[2],
        box[1] + ((lens.y - top) / height) * box[3],
      ];
      const [tx, ty] = [
        ((lens.vx * PROJECTION_LENS_EXPOSURE) / width) * box[2],
        ((lens.vy * PROJECTION_LENS_EXPOSURE) / height) * box[3],
      ];
      const length = Math.hypot((tx * width) / height, ty);
      const keep =
        length > PROJECTION_TRAIL_MAX ? PROJECTION_TRAIL_MAX / length : 1;
      trail = [tx * keep, ty * keep];
    }
    gl.uniform2f(u.uPool, poolAt[0], poolAt[1]);
    gl.uniform2f(u.uPoolTrail, trail[0], trail[1]);
    gl.uniform2f(u.uMotion, shutter[0], shutter[1]);
    gl.uniform1f(u.uRack, rack);
    gl.uniform1f(u.uDefocus, Math.max(0, defocus));
    gl.uniform2f(u.uFoot, foot[0], foot[1]);
    gl.uniform3f(u.uGround, ground[0], ground[1], ground[2]);
    gl.uniform1f(u.uVelocity, velocity);
    gl.uniform1f(
      u.uRush,
      opening || pose ? 0 : (rush * canvas.width) / Math.max(1, cssWidth),
    );
    gl.uniform1f(u.uHalation, halation);
    gl.uniform2f(u.uGain, current.gain, incoming.gain);
    gl.uniform2f(u.uScrim, scrim[0], scrim[1]);
    gl.uniform1f(u.uGrain, PROJECTION_GRAIN);
    gl.uniform1f(
      u.uRim,
      opening || heldAt !== null
        ? 0
        : (canvas.width / Math.max(1, cssWidth)) * 2 + 1,
    );
    gl.uniform1f(u.uTime, clock);
    gl.uniform1f(u.uFx, reduced ? 0 : 1);
    gl.uniform1f(u.uIntro, intro);
    gl.uniform1f(u.uSoft, opening ? softAt(opening.progress) : 0);
    gl.uniform1f(u.uPremiere, premiere ? 1 : 0);
    if (opening) {
      const at = score(opening.progress);
      gl.uniform4f(u.uBeam, 1, at.lead, at.climb, at.air);
      gl.uniform3f(u.uSource, opening.source, reach, at.glow);
      gl.uniform3f(u.uBloom, opening.from, at.open, at.leave);
      gl.uniform3fv(u.uHues, current.hues.flat());
      gl.uniform4f(u.uAround, ...opening.around);
      gl.uniform1f(u.uSpread, opening.spread);
    } else gl.uniform4f(u.uBeam, 0, 0, 0, 0);
    const whole = cssHeight / reach;
    const inner = Math.max(1, whole - PROJECTION_BLEED * 2);
    gl.uniform1f(u.uOver, opening?.over ? 1 : 0);
    gl.uniform3f(
      u.uShade,
      opening && !opening.over ? 1 : 0,
      whole / inner,
      PROJECTION_BLEED / inner,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const step = (seconds: number) => {
    if (!ready) return;
    const delta = seconds * 1000;
    const timestamp = performance.now();
    if (opening) drawOn(opening.ms > 0 && !opening.falls);
    const passed = Math.min(delta, PROJECTION_STALL_MS);
    let dirty = resized || posed;
    posed = false;
    clock = (timestamp - stood) / 1000;

    const target = reduced
      ? 0
      : (wire.defocusAt.current?.(wire.scrollY.get()) ?? 0);
    if (Math.abs(target - defocus) > 0.0005) {
      const ease =
        defocus < 0
          ? 1
          : 1 - Math.exp(-Math.min(delta / 1000, 0.1) / PROJECTION_DEFOCUS_LAG);
      const nextDefocus = defocus + (target - defocus) * ease;
      defocus = Math.abs(target - nextDefocus) < 0.0005 ? target : nextDefocus;
      dirty = true;
    }

    if (!reduced) {
      const now = Math.floor(timestamp / PROJECTION_FRAME_MS);
      if (now !== tick) {
        tick = now;
        const settled =
          Math.abs(wire.scrollY.velocity()) < 40 && defocus < 0.05;
        const amount = settled ? 1 : 0;
        weave = [
          weave[0] * 0.55 + (Math.random() - 0.5) * 0.9 * amount,
          weave[1] * 0.55 + (Math.random() - 0.5) * 0.6 * amount,
        ];
        if (!settled && Math.abs(weave[0]) + Math.abs(weave[1]) < 0.01) {
          weave = [0, 0];
        }
        dirty = dirty || defocus < 0.98;
      }

      const pace = dissolve(
        Math.min(
          1,
          Math.max(0, performance.now() - wokeAt) / PROJECTION_WAKE_MS,
        ),
      );
      const dt = Math.min(delta / 1000, 1 / 30);
      const sample = pointerSample();
      const [px, py] = pointerFromCentre();

      pull(
        camera,
        px,
        py,
        dt,
        between(PROJECTION_WAKING.stiffness, PROJECTION_CAMERA.stiffness, pace),
        between(PROJECTION_WAKING.damping, PROJECTION_CAMERA.damping, pace),
      );
      const [ax, ay] = [
        Math.max(-1.15, Math.min(1.15, camera.x)),
        Math.max(-1.15, Math.min(1.15, camera.y)),
      ];
      const swing = Math.abs(camera.vx) + Math.abs(camera.vy);
      const nextShutter: [number, number] = [
        Math.max(
          -PROJECTION_EXPOSURE_MAX,
          Math.min(PROJECTION_EXPOSURE_MAX, camera.vx * PROJECTION_EXPOSURE),
        ),
        Math.max(
          -PROJECTION_EXPOSURE_MAX,
          Math.min(PROJECTION_EXPOSURE_MAX, camera.vy * PROJECTION_EXPOSURE),
        ),
      ];
      if (
        Math.abs(ax - parallax[0]) + Math.abs(ay - parallax[1]) > 1e-5 ||
        swing > 1e-3 ||
        shutter[0] !== 0 ||
        shutter[1] !== 0
      ) {
        parallax = [ax, ay];
        shutter =
          Math.abs(nextShutter[0]) + Math.abs(nextShutter[1]) < 0.015
            ? [0, 0]
            : nextShutter;
        dirty = true;
      }

      if (sample.present && !lensSeen) {
        lens.x = sample.x;
        lens.y = sample.y;
        lensSeen = true;
      }
      const alive = sample.present && timestamp - sample.at < PROJECTION_LINGER;
      if (lensSeen && sample.present) {
        pull(
          lens,
          sample.x,
          sample.y,
          dt,
          PROJECTION_LENS.stiffness,
          PROJECTION_LENS.damping,
        );
      }
      const lensOn = alive && !opening;
      const nextRack =
        rack +
        ((lensOn ? 1 : 0) - rack) *
          (1 - Math.exp(-dt * between(0.6, lensOn ? 3.4 : 1.1, pace)));
      const nowScrolled = wire.scrollY.get();
      if (
        Math.abs(nextRack - rack) > 5e-4 ||
        (rack > 0.001 &&
          (Math.abs(lens.vx) + Math.abs(lens.vy) > 0.05 ||
            nowScrolled !== scrolled))
      ) {
        rack = nextRack < 0.002 && !lensOn ? 0 : nextRack;
        dirty = true;
      }
      scrolled = nowScrolled;

      const speed = Math.min(
        1,
        Math.abs(wire.scrollY.velocity()) / PROJECTION_FAST,
      );
      const nextVelocity = velocity + (speed - velocity) * 0.18;
      if (Math.abs(nextVelocity - velocity) > 1e-4 || nextVelocity > 0.002) {
        velocity = nextVelocity < 0.002 ? 0 : nextVelocity;
        dirty = true;
      }

      const wasRush = rush;
      const rushes = rushOf(wire.scrollY.velocity());
      rush += (rushes - rush) * (1 - Math.exp(-dt / RUSH_LAG_S));
      if (rushes === 0 && Math.abs(rush) < RUSH_LEAST_PX) rush = 0;
      if (rush !== wasRush) dirty = true;
    }

    if (intro > 0) {
      introFor += passed;
      const t = Math.min(1, introFor / PROJECTION_INTRO_MS);
      intro = t >= 1 ? 0 : premiere ? 1 - t : (1 - t) ** 2.2;
      dirty = true;
    }

    if (opening?.falls) {
      if (opening.ms > 0 && !drawing) {
        const dt = timestamp - (opening.since ?? timestamp);
        opening.since = timestamp;
        opening.progress = retreat(opening.progress, dt, opening.ms);
        if (opening.progress <= 0) opening.ms = 0;
        opening.beam.draw?.(opening.progress);
        dirty = true;
      }
    } else if (opening && opening.ms > 0) {
      const dt = timestamp - (opening.since ?? timestamp);
      opening.since = timestamp;
      if (
        !opening.over &&
        Math.abs(wire.scrollY.get() - opening.scrolled) > PROJECTION_IMPATIENT
      )
        opening.hurries = true;
      if (opening.hurries && opening.ms > PROJECTION_HURRY_MS)
        opening.ms +=
          (PROJECTION_HURRY_MS - opening.ms) *
          (1 - Math.exp(-passed / PROJECTION_HURRIES_IN_MS));
      opening.progress = advance(opening.progress, dt, opening.ms);
      opening.beam.draw?.(opening.progress);
      if (opening.progress >= 1) settle();
      dirty = true;
    }

    if (next) {
      const run = sharper
        ? opening
          ? LIGHT_SHARPEN_MS
          : PROJECTION_SHARPEN_MS
        : cutRun * 1000;
      cut = run > 0 && !reduced ? Math.min(1, cut + passed / run) : 1;
      dirty = true;
      if (cut >= 1) land();
    }

    if (dirty) draw();
  };

  const run = () => {
    const should = ready && visible && heldAt === null && !document.hidden;
    if (should && !running) {
      running = true;
      const offMeasure = frame("read", measure);
      const offStep = frame("render", step);
      leave = () => {
        offMeasure();
        offStep();
      };
    } else if (!should && running) {
      running = false;
      bounds = null;
      recheck?.();
      recheck = null;
      leave();
    }
  };

  const bake = (texture: WebGLTexture, size: readonly [number, number]) => {
    const blur = programFor(gl, BLUR);
    if (!blur) return null;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.useProgram(blur);
    bindFullscreen(gl, blur);
    const b = uniforms(gl, blur, ["uSource", "uStep", "uThreshold"] as const);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.uniform1i(b.uSource, 0);
    gl.activeTexture(gl.TEXTURE0);

    const made: WebGLTexture[] = [];
    const empty = (width: number, height: number) => {
      const target = gl.createTexture();
      made.push(target);
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      sampleClamped(gl);
      return target;
    };
    const pass = (
      from: WebGLTexture,
      to: WebGLTexture,
      width: number,
      height: number,
      along: [number, number],
      threshold: number,
    ) => {
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        to,
        0,
      );
      gl.viewport(0, 0, width, height);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniform2f(b.uStep, along[0] / width, along[1] / height);
      gl.uniform1f(b.uThreshold, threshold);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const soften = (
      from: WebGLTexture,
      width: number,
      keep: number,
    ): WebGLTexture => {
      const height = Math.max(1, Math.round((width * size[1]) / size[0]));
      const a = empty(width, height);
      const c = empty(width, height);
      let source = from;
      let threshold = keep;
      for (let round = 0; round < PROJECTION_BLUR_ROUNDS; round++) {
        pass(source, a, width, height, [1, 0], threshold);
        pass(a, c, width, height, [0, 1], -1);
        source = c;
        threshold = -1;
      }
      return c;
    };

    const drawOut = (from: WebGLTexture): WebGLTexture | null => {
      const width = Math.min(PROJECTION_HALO_WIDTH, size[0]);
      const height = Math.max(1, Math.round((width * size[1]) / size[0]));
      const streak = programFor(gl, STREAK);
      if (!streak) return null;
      const target = empty(width, height);
      const strip = gl.createVertexArray();
      gl.bindVertexArray(strip);
      gl.useProgram(streak);
      bindFullscreen(gl, streak);
      gl.uniform1i(gl.getUniformLocation(streak, "uSource"), 0);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        target,
        0,
      );
      gl.viewport(0, 0, width, height);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.deleteVertexArray(strip);
      return target;
    };

    const levels: WebGLTexture[] = [];
    let from = texture;
    for (const width of PROJECTION_LEVEL_WIDTHS) {
      from = soften(from, Math.min(width, size[0]), -1);
      levels.push(from);
    }
    const halo = soften(
      levels[0],
      Math.min(PROJECTION_HALO_WIDTH, size[0]),
      PROJECTION_HALO_FROM,
    );

    const streak = drawOut(halo);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(framebuffer);
    gl.bindVertexArray(mainVao);
    gl.useProgram(program);
    gl.deleteVertexArray(vao);
    if (!streak) {
      for (const target of made) gl.deleteTexture(target);
      return null;
    }
    const kept = new Set([...levels, halo, streak]);
    for (const target of made) if (!kept.has(target)) gl.deleteTexture(target);
    return { halo, levels, streak };
  };

  const develop = async (image: HTMLImageElement, name: string) => {
    try {
      await image.decode();
    } catch {
      return null;
    }
    if (disposed || !image.naturalWidth) return null;
    const width = Math.min(image.naturalWidth, PROJECTION_MAX_TEXTURE);
    const source: ImageBitmap | HTMLImageElement =
      (await decodeAside(
        image.currentSrc || image.src,
        width,
        Math.round((image.naturalHeight * width) / image.naturalWidth),
      )) ?? image;
    return expose(source, name);
  };

  const expose = (source: ImageBitmap | HTMLImageElement, name: string) => {
    if (disposed || lost || gl.isContextLost()) {
      if (source instanceof ImageBitmap) source.close();
      return null;
    }
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    sampleClamped(gl, gl.LINEAR_MIPMAP_LINEAR);
    const size: [number, number] = [source.width, source.height];
    const { hues, key } = readPicture(source);
    const gain = exposureGain(key);
    if (source instanceof ImageBitmap) source.close();
    const baked = bake(texture, size);
    if (!baked || lost || gl.isContextLost()) {
      gl.deleteTexture(texture);
      return null;
    }
    return { ...baked, gain, hues, size, src: name, texture } satisfies Reel;
  };

  const upload = async () => {
    const reel = await develop(image, src);
    if (disposed) return drop(reel);
    if (!reel) return wire.onFail();
    current = reel;
    resized = true;
    ready = true;
    settling = performance.now() + PROJECTION_SETTLING_MS;
    defocus = reduced ? 0 : (wire.defocusAt.current?.(wire.scrollY.get()) ?? 0);
    const opens = !reduced && !shown.current && !canvas.closest("[data-whole]");
    const dark = opens && thrownBeam !== null && darken(thrownBeam);
    intro = opens && !dark ? 1 : 0;
    draw();
    wire.onLive(true);
    run();
    drain();
    void sharpen();
  };

  let sharpest = "";
  const falling = () => opening?.falls ?? false;
  const sharpen = async () => {
    if (falling()) return;
    if (sharpest === src) return;
    sharpest = src;
    const reel = await fetchReel(src, () => !falling() && !pose);
    if (!reel) {
      if (falling() || pose) sharpest = "";
      return;
    }
    if (falling()) {
      sharpest = "";
      return drop(reel);
    }
    const stale = disposed || next !== null || current?.src !== src;
    if (stale || reel.size[0] <= current!.size[0]) return drop(reel);
    const dark = opening !== null && opening.progress <= HAND_OVER_DARK;
    if (running && !dark) {
      next = reel;
      cut = 0;
      sharper = true;
      return;
    }
    drop(current);
    current = reel;
    redraw();
    draw();
  };

  const fetchReel = async (name: string, may?: () => boolean) => {
    const file = readable(name);
    const bitmap = await decodeWhole(file);
    if (may && !may()) {
      bitmap?.close();
      return null;
    }
    if (bitmap) return expose(bitmap, name);
    if (disposed) return null;
    const picture = new Image();
    picture.crossOrigin = "anonymous";
    picture.decoding = "async";
    picture.src = file;
    return develop(picture, name);
  };

  const begin = (reel: Reel) => {
    next = reel;
    cut = 0;
    wire.onCut?.(reel.src);
    run();
  };

  const show = (name: string) => {
    if (!current || next || loading !== null) {
      pending = name;
      return;
    }
    if (name === current.src) {
      wire.onCut?.(name);
      return;
    }
    if (spare?.src === name) {
      const reel = spare;
      spare = null;
      begin(reel);
      return;
    }
    loading = name;
    void (spareLoading === name ? waitSpare(name) : fetchReel(name)).then(
      (reel) => {
        loading = null;
        if (disposed) return drop(reel);
        if (!reel) return drain();
        begin(reel);
      },
    );
  };

  let spareWait: Promise<Reel | null> | null = null;
  const waitSpare = async (name: string) => {
    await spareWait;
    if (spare?.src !== name) return fetchReel(name);
    const reel = spare;
    spare = null;
    return reel;
  };

  const preload = (name: string) => {
    if (disposed || lost) return;
    if (spare?.src === name || spareLoading === name) return;
    if (current?.src === name || next?.src === name) return;
    spareLoading = name;
    spareWait = fetchReel(name).then((reel) => {
      if (spareLoading === name) spareLoading = null;
      if (disposed || spareLoading !== null) {
        drop(reel);
        return null;
      }
      drop(spare);
      spare = reel;
      return reel;
    });
  };

  function drain() {
    const name = pending;
    pending = null;
    if (name !== null) show(name);
  }

  const sight = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  });
  sight.observe(canvas);
  const box = new ResizeObserver(() => {
    resized = true;
    if (heldAt === null) bounds = null;
    if (ready && !running) draw();
  });
  box.observe(canvas);
  const onResize = () => {
    if (opening && !opening.over) extend(opening);
  };
  window.addEventListener("resize", onResize);
  const onVisibility = () => run();
  document.addEventListener("visibilitychange", onVisibility);
  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    ready = false;
    settle();
    run();
    wire.onLive(false);
  };
  const onRestored = () => wire.onRestore();
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  const releasePointer = reduced ? () => {} : watchPointer();
  const releaseGround = watchGround((rgb) => {
    ground = rgb;
    if (ready && !running) draw();
  });

  void upload();

  const stop = () => {
    disposed = true;
    ready = false;
    settle();
    run();
    sight.disconnect();
    box.disconnect();
    releasePointer();
    releaseGround();
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    drop(current);
    drop(next);
    drop(spare);
    letGo(gl);
  };

  return {
    alive: () => ready && !disposed && !lost,
    beam: (beam) => {
      if (ready && !reduced) darken(beam);
    },
    fall,
    hold,
    paint: (beam) => overlay(beam, false),
    unpaint: (beam) => overlay(beam, true),
    pose: (next) => {
      if (next) settle(true);
      const moved = !next || !pose;
      pose = next;
      posed = true;
      if (moved) {
        resized = true;
        bounds = null;
      }
      if (ready && (moved || !running)) draw();
    },
    preload,
    rest: () => settle(true),
    rewire: (next) => {
      wire = next;
    },
    sharpen: () => void sharpen(),
    show,
    stance: () => ({
      bounds: bounds ?? canvas.getBoundingClientRect(),
      camera: { ...camera, vx: 0, vy: 0 },
      clock,
      lens: lensSeen ? { ...lens, vx: 0, vy: 0 } : null,
      parallax,
      rack,
    }),
    stop,
  };
}
