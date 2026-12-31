import type { LogoInk } from "@guffin/shared/lib/tmdb";

interface LogoReading {
  flat: boolean;
  ink: LogoInk;
}

interface Pixels {
  data: ArrayLike<number>;
  height: number;
  width: number;
}

const DARK_LUMA = 96;

const PLATE_COVER = 0.9;

const PLATE_LUMA = 160;

const SOLID_ALPHA = 128;

const EDGE_DISTANCE = 90;

const FLAT_EDGES = 0.1;

function innerEdges({ data, height, width }: Pixels): number {
  const at = (i: number) => data[i] ?? 0;
  let edges = 0;
  let pairs = 0;
  const compare = (a: number, b: number) => {
    if (at(a + 3) < SOLID_ALPHA || at(b + 3) < SOLID_ALPHA) return;
    pairs++;
    const distance = Math.hypot(
      at(a) - at(b),
      at(a + 1) - at(b + 1),
      at(a + 2) - at(b + 2),
    );
    if (distance > EDGE_DISTANCE) edges++;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (x + 1 < width) compare(i, i + 4);
      if (y + 1 < height) compare(i, i + width * 4);
    }
  }
  return pairs === 0 ? 0 : edges / pairs;
}

function inkOf({ data }: Pixels): LogoInk {
  let luma = 0;
  let weight = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = (data[i + 3] ?? 0) / 255;
    luma +=
      alpha *
      (0.2126 * (data[i] ?? 0) +
        0.7152 * (data[i + 1] ?? 0) +
        0.0722 * (data[i + 2] ?? 0));
    weight += alpha;
  }
  if (weight === 0) return "own";
  const mean = luma / weight;
  const opaque = weight / (data.length / 4) > PLATE_COVER;
  if (opaque && mean > PLATE_LUMA) return "plate";
  return mean < DARK_LUMA && !opaque ? "dark" : "own";
}

export const readLogoPixels = (pixels: Pixels): LogoReading => ({
  flat: innerEdges(pixels) < FLAT_EDGES,
  ink: inkOf(pixels),
});
