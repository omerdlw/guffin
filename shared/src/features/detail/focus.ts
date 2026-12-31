export const FOCUS_WIDTH = 64;
export const FOCUS_HEIGHT = 36;

export const CENTRE = 0.5;

const SEEN = 0.26;

const LOOKED_AT = 0.7;

const EDGE = 1 / 40;
const SKIN = 2.5;

const SKIN_MOST = 0.25;

const FALL = 0.7;

const PULL = 1.76;

const WORTH = 1.2;

const isSkin = (r: number, g: number, b: number, luma: number): boolean => {
  const cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b;
  return luma > 50 && cb > 80 && cb < 122 && cr > 138 && cr < 172 && r - g > 12;
};

function columnsOf(pixels: ArrayLike<number>): number[] {
  const count = FOCUS_WIDTH * FOCUS_HEIGHT;
  const luma: number[] = [];
  const skin: boolean[] = [];
  for (let at = 0; at < count; at++) {
    const [r, g, b] = [0, 1, 2].map((part) => pixels[at * 3 + part] ?? 0) as [
      number,
      number,
      number,
    ];
    const light = 0.299 * r + 0.587 * g + 0.114 * b;
    luma.push(light);
    skin.push(isSkin(r, g, b, light));
  }
  const people = skin.filter(Boolean).length / count < SKIN_MOST;

  return Array.from({ length: FOCUS_WIDTH }, (_, x) => {
    let sum = 0;
    for (let y = 0; y < Math.round(FOCUS_HEIGHT * LOOKED_AT); y++) {
      const row = y * FOCUS_WIDTH;
      const own = luma[row + x]!;
      const beside = luma[row + Math.min(FOCUS_WIDTH - 1, x + 1)]!;
      const under = luma[row + FOCUS_WIDTH + x]!;
      sum += (Math.abs(own - beside) + Math.abs(own - under)) * EDGE;
      if (people && skin[row + x]) sum += SKIN;
    }
    return sum;
  });
}

export function focusOf(pixels: ArrayLike<number>): number {
  const columns = columnsOf(pixels);
  const span = Math.round(FOCUS_WIDTH * SEEN);
  const last = FOCUS_WIDTH - span;
  const worth = (left: number): number => {
    let sum = 0;
    for (let at = 0; at < span; at++) {
      const off = Math.abs(at - (span - 1) / 2) / (span / 2);
      sum += columns[left + at]! * (1 - off * FALL);
    }
    return sum * (1 - PULL * (left / last - CENTRE) ** 2);
  };

  let best = 0;
  for (let left = 1; left <= last; left++)
    if (worth(left) > worth(best)) best = left;
  return worth(best) > worth(Math.round(last / 2)) * WORTH
    ? Math.round((best / last) * 100) / 100
    : CENTRE;
}
