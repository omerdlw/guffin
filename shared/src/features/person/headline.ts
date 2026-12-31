const CAPITAL = 0.38;
const WIDTHS: Readonly<Record<string, number>> = {
  " ": 0.141,
  "'": 0.151,
  "-": 0.21,
  ".": 0.166,
  E: 0.284,
  F: 0.281,
  I: 0.183,
  J: 0.243,
  L: 0.268,
  M: 0.593,
  N: 0.417,
  T: 0.288,
  W: 0.611,
  Y: 0.357,
  Z: 0.301,
};
const FOREIGN = 0.62;
const IDEOGRAM = 1;

const widthOf = (letter: string): number => {
  if (letter in WIDTHS) return WIDTHS[letter]!;
  const code = letter.codePointAt(0)!;
  return code >= 0x2e80 ? IDEOGRAM : code >= 0x250 ? FOREIGN : CAPITAL;
};

export const nameSpan = (text: string): number =>
  [...text.toUpperCase().normalize("NFD").replace(/\p{M}/gu, "")].reduce(
    (sum, letter) => sum + widthOf(letter),
    0,
  );

export function partName(name: string): [string, string] | null {
  const words = name.trim().split(/\s+/);
  let best: [string, string] | null = null;
  let least = Infinity;
  for (let at = words.length - 1; at > 0; at--) {
    const sides: [string, string] = [
      words.slice(0, at).join(" "),
      words.slice(at).join(" "),
    ];
    const wider = Math.max(...sides.map(nameSpan));
    if (wider < least) {
      best = sides;
      least = wider;
    }
  }
  return best;
}
