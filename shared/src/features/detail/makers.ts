interface Maker {
  id: number;
  logoPath: string | null;
}

const KNOWN_STUDIOS: ReadonlySet<number> = new Set([
  1, 2, 3, 4, 5, 7, 12, 14, 21, 25, 33, 34, 41, 43, 58, 174, 420, 491, 521, 559,
  882, 1632, 2251, 2785, 3166, 3268, 6125, 6704, 9195, 10146, 10342, 20580,
  41077, 90733, 127928, 178464, 194232, 210099,
]);

const firstDrawn = <T extends Maker>(makers: readonly T[]): T | null =>
  makers.find(({ logoPath }) => logoPath !== null) ?? makers[0] ?? null;

export const mainStudio = <T extends Maker>(companies: readonly T[]) =>
  companies.find(({ id }) => KNOWN_STUDIOS.has(id)) ?? firstDrawn(companies);

export const mainNetwork = <T extends Maker>(networks: readonly T[]) =>
  firstDrawn(networks);
