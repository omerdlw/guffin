import { bindFullscreen, programFor, sampleClamped, uniforms } from "./gl";

export interface Sketch {
  lines: WebGLTexture;
  paint: WebGLTexture;
  free: () => void;
  next: () => boolean;
}

const LINES_WIDTH = 1920;
const FLOW_WIDTH = 960;
const PAINT_WIDTH = 1920;

const HEAD = `#version 300 es
precision highp float;
uniform sampler2D uPicture;
uniform sampler2D uFlow;
uniform sampler2D uEdges;
uniform vec2 uSize;
uniform float uLevel;
uniform vec2 uAlong;
out vec4 outColor;

const vec3 EYE = vec3(0.299, 0.587, 0.114);

vec3 see(vec2 st, float level) {
  vec3 c = textureLod(uPicture, st, level).rgb;
  return vec3(
    log2(1.0 + 8.0 * dot(c, EYE)) / 3.17,
    0.55 * (c.r - c.g),
    0.3 * (c.r + c.g - 2.0 * c.b)
  );
}

vec2 across(vec2 twice) {
  float angle = 0.5 * atan(twice.y, twice.x);
  return vec2(cos(angle), sin(angle));
}

vec2 flow(vec2 st, float level) {
  return textureLod(uFlow, st, level).rg * 2.0 - 1.0;
}
`;

const FLOW = `${HEAD}
void main() {
  vec2 st = gl_FragCoord.xy / uSize;
  vec2 t = 1.0 / uSize;
  vec3 a = see(st - t, uLevel);
  vec3 b = see(st + vec2(0.0, -t.y), uLevel);
  vec3 c = see(st + vec2(t.x, -t.y), uLevel);
  vec3 d = see(st + vec2(-t.x, 0.0), uLevel);
  vec3 e = see(st + vec2(t.x, 0.0), uLevel);
  vec3 f = see(st + vec2(-t.x, t.y), uLevel);
  vec3 g = see(st + vec2(0.0, t.y), uLevel);
  vec3 h = see(st + t, uLevel);
  vec3 x = (c + 2.0 * e + h - a - 2.0 * d - f) * 0.25;
  vec3 y = (f + 2.0 * g + h - a - 2.0 * b - c) * 0.25;
  float xx = dot(x, x);
  float yy = dot(y, y);
  float steep = sqrt(xx + yy);
  float weight = steep / (steep + 0.12);
  vec2 twice = vec2(xx - yy, 2.0 * dot(x, y)) / (xx + yy + 1e-6) * weight;
  outColor = vec4(twice * 0.5 + 0.5, weight, 1.0);
}`;

const SMOOTH = `${HEAD}
void main() {
  vec2 st = gl_FragCoord.xy / uSize;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -7; i <= 7; i++) {
    float w = exp(-float(i * i) / 18.0);
    sum += textureLod(uFlow, st + uAlong * float(i) / uSize, 0.0) * w;
    total += w;
  }
  outColor = sum / total;
}`;

const BENDS = `${HEAD}
float tone(vec2 st, float level) {
  return log2(1.0 + 8.0 * dot(textureLod(uPicture, st, level).rgb, EYE)) / 3.17;
}

float bend(vec2 st, vec2 way, float near, float light, float gain) {
  float far = near * 1.6;
  vec2 sum = vec2(0.0);
  vec2 total = vec2(0.0);
  int reach = int(ceil(far * 2.2));
  for (int i = -reach; i <= reach; i++) {
    float value = tone(st + way * float(i), uLevel);
    float x = float(i);
    vec2 w = exp(-vec2(x * x) / (2.0 * vec2(near * near, far * far)));
    sum += w * value;
    total += w;
  }
  sum /= total;
  return (sum.x - sum.y) * gain + 0.02 * mix(sum.y, light, 0.5);
}

void main() {
  vec2 st = gl_FragCoord.xy / uSize;
  vec2 t = 1.0 / uSize;
  float mean = 0.0;
  float square = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    float value = tone(st + vec2(i, j) * 30.0 * t, uLevel + 4.0);
    mean += value / 9.0;
    square += value * value / 9.0;
  }
  float spread = sqrt(max(square - mean * mean, 0.0));
  float gain = 0.5 + 0.5 / (spread * 4.0 + 0.1);
  float light = 0.5 + (tone(st, uLevel) - mean) / (spread * 4.0 + 0.1);

  vec2 way = across(flow(st, 0.0)) * t;
  float right = tone(st + vec2(1.5 * t.x, 0.0), uLevel);
  float left = tone(st - vec2(1.5 * t.x, 0.0), uLevel);
  float above = tone(st + vec2(0.0, 1.5 * t.y), uLevel);
  float below = tone(st - vec2(0.0, 1.5 * t.y), uLevel);
  float steep = 0.5 * length(vec2(right - left, above - below));
  outColor = vec4(
    0.5 + 4.0 * bend(st, way, 2.4, light, gain),
    0.5 + 4.0 * bend(st, way, 1.5, light, gain),
    steep * 8.0,
    1.0);
}`;

const ALONG = `
vec3 along(vec2 st, int steps, float wide) {
  vec2 way = across(flow(st, 0.0));
  way = vec2(-way.y, way.x);
  vec3 sum = textureLod(uEdges, st, 0.0).rgb;
  float total = 1.0;
  for (int side = 0; side < 2; side++) {
    vec2 at = st;
    vec2 last = side == 0 ? -way : way;
    for (int i = 1; i <= steps; i++) {
      at += last * 1.8 / uSize;
      vec2 next = across(flow(at, 0.0));
      next = vec2(-next.y, next.x);
      last = dot(next, last) < 0.0 ? -next : next;
      float w = exp(-float(i * i) / (2.0 * wide * wide));
      sum += textureLod(uEdges, at, 0.0).rgb * w;
      total += w;
    }
  }
  return sum / total;
}
`;

const JOIN = `${HEAD}${ALONG}
void main() {
  vec2 st = gl_FragCoord.xy / uSize;
  vec3 found = along(st, 8, 4.0);
  vec2 bends = (found.rg - 0.5) / 4.0;
  float steep = found.b / 8.0;
  vec2 much = clamp((0.003 - bends) * 14.0, 0.0, 1.0);
  outColor = vec4(much * smoothstep(0.006, 0.02, steep), 0.0, 1.0);
}`;

const THIN = `${HEAD}
float ridge(float before, float here, float after) {
  float bend = before - 2.0 * here + after;
  if (bend > -1e-5) return 0.0;
  float off = 0.75 * (before - after) / bend;
  return here * exp(-off * off / 0.7);
}

void main() {
  vec2 st = gl_FragCoord.xy / uSize;
  vec2 way = across(flow(st, 0.0)) * 1.5 / uSize;
  vec2 before = textureLod(uEdges, st - way, 0.0).rg;
  vec2 here = textureLod(uEdges, st, 0.0).rg;
  vec2 after = textureLod(uEdges, st + way, 0.0).rg;
  outColor = vec4(
    ridge(before.r, here.r, after.r),
    ridge(before.g, here.g, after.g),
    0.0, 1.0);
}`;

const LINES = `${HEAD}${ALONG}
void main() {
  vec2 st = gl_FragCoord.xy / uSize;
  vec2 line = smoothstep(vec2(0.012), vec2(0.15), along(st, 6, 3.5).rg);
  float crowd = textureLod(uEdges, st, 5.0).g;
  line.g *= 1.0 - 0.7 * smoothstep(0.03, 0.1, crowd);
  outColor = vec4(line, 0.0, 1.0);
}`;

const PAINT = `${HEAD}
void main() {
  vec2 st = gl_FragCoord.xy / uSize;
  vec2 way = across(flow(st, 0.0));
  vec2 side = vec2(-way.y, way.x);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int corner = 0; corner < 4; corner++) {
    vec2 u = way * (corner < 2 ? 1.0 : -1.0);
    vec2 v = side * (corner % 2 == 0 ? 1.0 : -1.0);
    vec3 mean = vec3(0.0);
    vec3 square = vec3(0.0);
    for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) {
      vec2 off = (u * float(i) + v * float(j)) * 1.5;
      vec3 c = textureLod(uPicture, st + off / uSize, uLevel).rgb;
      mean += c;
      square += c * c;
    }
    mean /= 9.0;
    vec3 uneven = abs(square / 9.0 - mean * mean);
    float w = 1.0 / (1.0 + pow(uneven.r + uneven.g + uneven.b, 2.0) * 4.0e6);
    sum += mean * w;
    total += w;
  }
  vec3 whole = textureLod(uPicture, st, uLevel).rgb;
  outColor = vec4(mix(sum / total, whole, 0.72), 1.0);
}`;

export function sketch(
  gl: WebGL2RenderingContext,
  picture: WebGLTexture,
  size: readonly [number, number],
): Sketch {
  const made: WebGLTexture[] = [];
  const high = (width: number) => Math.round((width * size[1]) / size[0]);
  const sheet = (width: number, levels = false): WebGLTexture => {
    const target = gl.createTexture();
    made.push(target);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, target);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      width,
      high(width),
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    if (levels) gl.generateMipmap(gl.TEXTURE_2D);
    sampleClamped(gl, levels ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    return target;
  };
  const flow = sheet(FLOW_WIDTH);
  const turned = sheet(FLOW_WIDTH);
  const edges = sheet(LINES_WIDTH);
  const thin = sheet(LINES_WIDTH, true);
  const lines = sheet(LINES_WIDTH);
  const paint = sheet(PAINT_WIDTH);

  const pass = (
    source: string,
    to: WebGLTexture,
    width: number,
    from: WebGLTexture,
    along: readonly [number, number] = [0, 0],
    found = edges,
  ) => {
    const program = programFor(gl, source);
    if (!program) return;
    const vao = gl.createVertexArray();
    const framebuffer = gl.createFramebuffer();
    gl.bindVertexArray(vao);
    gl.useProgram(program);
    bindFullscreen(gl, program);
    const u = uniforms(gl, program, [
      "uPicture",
      "uFlow",
      "uEdges",
      "uSize",
      "uLevel",
      "uAlong",
    ] as const);
    [picture, from, found].forEach((texture, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture === to ? null : texture);
    });
    gl.uniform1i(u.uPicture, 0);
    gl.uniform1i(u.uFlow, 1);
    gl.uniform1i(u.uEdges, 2);
    gl.uniform2f(u.uSize, width, high(width));
    gl.uniform1f(u.uLevel, Math.max(0, Math.log2(size[0] / width)));
    gl.uniform2f(u.uAlong, along[0], along[1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      to,
      0,
    );
    gl.viewport(0, 0, width, high(width));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(framebuffer);
    gl.deleteVertexArray(vao);
  };
  const level = (texture: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
  };

  const work = [
    () => pass(FLOW, flow, FLOW_WIDTH, turned),
    () => {
      pass(SMOOTH, turned, FLOW_WIDTH, flow, [1, 0]);
      pass(SMOOTH, flow, FLOW_WIDTH, turned, [0, 1]);
    },
    () => pass(BENDS, thin, LINES_WIDTH, flow),
    () => pass(JOIN, edges, LINES_WIDTH, flow, [0, 0], thin),
    () => {
      pass(THIN, thin, LINES_WIDTH, flow);
      level(thin);
    },
    () => pass(LINES, lines, LINES_WIDTH, flow, [0, 0], thin),
    () => pass(PAINT, paint, PAINT_WIDTH, flow),
  ];
  return {
    free() {
      work.length = 0;
      for (const texture of made) gl.deleteTexture(texture);
    },
    lines,
    next() {
      work.shift()?.();
      return work.length > 0;
    },
    paint,
  };
}
