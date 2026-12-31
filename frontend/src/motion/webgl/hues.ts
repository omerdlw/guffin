export type Hue = readonly [number, number, number];

export type Hues = readonly [Hue, Hue, Hue];

const BINS = 24;
const ZONES = [0.12, 0.5, 0.88] as const;
const ZONE_WIDTH = 0.26;
const FAMILY = 0.3;
const GREY = 0.02;
const COLOURED = 0.07;
const PALEST = 0.42;
const DEEPEST = 0.14;
const NEUTRAL: Hue = [1, 0.85, 0.68];

export const PLAIN_HUES: Hues = [NEUTRAL, NEUTRAL, NEUTRAL];

const ramp = (from: number, to: number, at: number) => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

function hueOf(r: number, g: number, b: number, chroma: number): number {
  const max = Math.max(r, g, b);
  const sixth =
    max === r
      ? (g - b) / chroma + 6
      : max === g
        ? (b - r) / chroma + 2
        : (r - g) / chroma + 4;
  return (sixth % 6) / 6;
}

function lit([r, g, b]: Hue): Hue {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 1e-4) return NEUTRAL;
  const low = Math.min(PALEST, Math.max(DEEPEST, min / max));
  const at = (value: number) => low + ((value - min) / (max - min)) * (1 - low);
  return [at(r), at(g), at(b)];
}

export function lightHues(data: ArrayLike<number>, width: number): Hues {
  const count = data.length / 4;
  if (!count) return PLAIN_HUES;
  const bins = ZONES.map(() => new Float64Array(BINS * 4));
  let total = 0;
  for (let i = 0; i < count; i++) {
    const r = data[i * 4]! / 255;
    const g = data[i * 4 + 1]! / 255;
    const b = data[i * 4 + 2]! / 255;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    total += chroma;
    if (chroma < 0.01) continue;
    const bin = Math.floor(hueOf(r, g, b, chroma) * BINS) % BINS;
    const x = ((i % width) + 0.5) / width;
    ZONES.forEach((zone, z) => {
      const near = (x - zone) / ZONE_WIDTH;
      const weight = chroma * chroma * (FAMILY + Math.exp(-near * near));
      const own = bins[z]!;
      own[bin * 4]! += r * weight;
      own[bin * 4 + 1]! += g * weight;
      own[bin * 4 + 2]! += b * weight;
      own[bin * 4 + 3]! += weight;
    });
  }
  const colour = ramp(GREY, COLOURED, total / count);
  const [left, middle, right] = bins.map((own): Hue => {
    const sum = (bin: number, part: number) =>
      [-1, 0, 1].reduce(
        (all, by) => all + own[((bin + by + BINS) % BINS) * 4 + part]!,
        0,
      );
    let best = 0;
    for (let bin = 1; bin < BINS; bin++)
      if (sum(bin, 3) > sum(best, 3)) best = bin;
    if (sum(best, 3) <= 0) return NEUTRAL;
    const full = lit([sum(best, 0), sum(best, 1), sum(best, 2)]);
    const mix = (part: 0 | 1 | 2) =>
      NEUTRAL[part] + (full[part] - NEUTRAL[part]) * colour;
    return [mix(0), mix(1), mix(2)];
  });
  return [left!, middle!, right!];
}
