type Rgb = readonly [number, number, number];

export const PAGE_NEUTRAL = "#000000";

export const ICON_PLATE = "#0a0a0a";

export const AVATAR_PLATE = "#0d0d0d";
export const AVATAR_INK = "#fcfcfb";

export const MASK_KEEP = "#000";

export const shade = (alpha: number): string => `rgb(0 0 0 / ${alpha})`;

const glare = (alpha: number): string => `rgb(255 255 255 / ${alpha})`;

export const channels = ([r, g, b]: readonly number[], alpha: number): string =>
  `rgb(${r} ${g} ${b} / ${alpha})`;

export const hexRgb = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];

export const SHARE_CARD = Object.freeze({
  ground: "#0a0a0b",
  ink: "#fcfcfb",
  line: glare(0.14),
  muted: glare(0.72),
  faint: glare(0.5),
  plate: glare(0.08),
  scrim: `linear-gradient(90deg, ${shade(0.94)} 0%, ${shade(0.82)} 46%, ${shade(0.42)} 100%)`,
  star: "#f5c84c",
});
