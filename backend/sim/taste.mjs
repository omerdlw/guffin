import { TASTE_GENRES } from "./world.mjs";

export const ARCHETYPES = {
  lurker: {
    share: 0.13,
    movies: 40,
    series: 28,
    diary: 0.25,
    rate: 0.35,
    write: 0.05,
    react: 0.35,
    follows: 10,
    fame: 0.2,
    lists: 0.3,
    rewatch: 0.02,
    churn: 0.32,
    mainstream: 1.25,
    acclaim: 0.35,
  },
  casual: {
    share: 0.28,
    movies: 100,
    series: 72,
    diary: 0.4,
    rate: 0.6,
    write: 0.12,
    react: 0.7,
    follows: 30,
    fame: 0.5,
    lists: 1.2,
    rewatch: 0.04,
    churn: 0.2,
    mainstream: 1.1,
    acclaim: 0.5,
  },
  regular: {
    share: 0.3,
    movies: 210,
    series: 135,
    diary: 0.55,
    rate: 0.78,
    write: 0.2,
    react: 1.1,
    follows: 60,
    fame: 0.9,
    lists: 3,
    rewatch: 0.06,
    churn: 0.12,
    mainstream: 0.95,
    acclaim: 0.75,
  },
  enthusiast: {
    share: 0.17,
    movies: 370,
    series: 200,
    diary: 0.68,
    rate: 0.88,
    write: 0.3,
    react: 1.7,
    follows: 110,
    fame: 1.4,
    lists: 6,
    rewatch: 0.08,
    churn: 0.06,
    mainstream: 0.8,
    acclaim: 0.95,
  },
  cinephile: {
    share: 0.09,
    movies: 580,
    series: 206,
    diary: 0.82,
    rate: 0.94,
    write: 0.42,
    react: 2.3,
    follows: 170,
    fame: 2.3,
    lists: 10,
    rewatch: 0.1,
    churn: 0.03,
    mainstream: 0.62,
    acclaim: 1.25,
  },
  power: {
    share: 0.03,
    movies: 850,
    series: 338,
    diary: 0.86,
    rate: 0.96,
    write: 0.5,
    react: 3,
    follows: 280,
    fame: 3.6,
    lists: 16,
    rewatch: 0.12,
    churn: 0.01,
    mainstream: 0.72,
    acclaim: 1.05,
  },
};
export const ARCHETYPE_KEYS = Object.keys(ARCHETYPES);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const LOCAL_FACET = { tr: "turkish", ko: "korean", in: "indian" };

export function drawTaste(random, { kind, locale }) {
  const arch = ARCHETYPES[kind];
  const genre = {};
  for (const id of TASTE_GENRES) genre[id] = Math.exp(random.normal(0, 0.22));
  const loves = random.weighted(
    TASTE_GENRES,
    (id) =>
      ({
        18: 3,
        35: 2.6,
        878: 1.8,
        27: 1.6,
        80: 2,
        53: 1.8,
        28: 1.7,
        16: 1.4,
        10749: 1.5,
        14: 1.3,
        12: 1.1,
        9648: 1.1,
        99: 0.6,
        10752: 0.6,
        36: 0.6,
        10402: 0.5,
        37: 0.4,
        10751: 0.7,
      })[id] ?? 1,
    random.int(2, 4),
  );
  for (const id of loves) genre[id] *= random.between(1.7, 2.9);
  const dislikes = random.weighted(
    TASTE_GENRES.filter((id) => !loves.includes(id)),
    (id) =>
      ({
        27: 2.5,
        10751: 1.6,
        10402: 1.5,
        37: 1.4,
        99: 1.3,
        10749: 1.2,
        16: 1,
      })[id] ?? 0.6,
    random.int(1, 2),
  );
  for (const id of dislikes) genre[id] *= random.between(0.15, 0.45);

  const cinephile = kind === "cinephile" || kind === "power";
  const facet = {
    anime: random.chance(cinephile ? 0.2 : 0.13)
      ? random.between(3, 7)
      : random.between(0.15, 0.6),
    classic: cinephile
      ? random.between(1.4, 3.2)
      : kind === "lurker" || kind === "casual"
        ? random.between(0.1, 0.45)
        : random.between(0.35, 1.2),
    documentary: random.between(0.4, 1.4),
    family: random.chance(0.2)
      ? random.between(1.4, 2.4)
      : random.between(0.4, 1),
    indian: locale === "in" ? random.between(4, 8) : random.between(0.08, 0.5),
    korean:
      locale === "ko"
        ? random.between(4, 8)
        : random.chance(locale === "tr" ? 0.22 : 0.1)
          ? random.between(2.5, 5)
          : random.between(0.3, 0.9),
    retro: cinephile ? random.between(1.2, 2.2) : random.between(0.4, 1.2),
    turkish:
      locale === "tr" ? random.between(3.5, 7.5) : random.between(0.03, 0.25),
    world: cinephile ? random.between(1.3, 2.6) : random.between(0.3, 0.95),
  };
  if (locale === "ja")
    facet.anime = Math.max(facet.anime, random.between(2, 4));
  if (locale === "tr" && random.chance(0.15)) facet.turkish *= 0.35;

  const tvBase = {
    lurker: 0.55,
    casual: 0.58,
    regular: 0.5,
    enthusiast: 0.46,
    cinephile: 0.36,
    power: 0.45,
  }[kind];
  const tvLean = clamp(
    tvBase +
      (locale === "tr" || locale === "ko" ? 0.08 : 0) +
      random.normal(0, 0.17),
    0.08,
    0.92,
  );

  return {
    acclaim: arch.acclaim * Math.exp(random.normal(0, 0.25)),
    bias: random.normal(0.05, 0.32),
    dislikes,
    facet,
    genre,
    loves,
    mainstream: arch.mainstream * Math.exp(random.normal(0, 0.15)),
    native: LOCAL_FACET[locale] ?? null,
    spread: random.between(0.42, 0.72),
    tvLean,
  };
}

export function affinity(taste, title) {
  let genre = 0;
  for (const id of title.taste) genre += Math.log(taste.genre[id] ?? 1);
  genre /= Math.sqrt(title.taste.length);
  let facet = 0;
  for (const key of title.facets) facet += Math.log(taste.facet[key] ?? 1);
  return { facet, genre };
}

export function titleWeight(taste, title, { asOf }) {
  const { facet, genre } = affinity(taste, title);
  const reach = Math.pow(10, (title.fame * 2.6 + 0.2) * taste.mainstream);
  const acclaim = Math.exp(
    taste.acclaim * ((title.voteAverage || 7) - 7.1) * 1.15,
  );
  const age = (asOf - title.releasedMs) / 86_400_000;
  const fresh = age >= 0 && age < 120 ? 1 + 1.2 * title.buzz : 1;
  return reach * acclaim * Math.exp(genre * 1.15 + facet) * fresh;
}

export function feltRating(random, taste, title, { cinephile }) {
  const { facet, genre } = affinity(taste, title);
  const quality =
    ((title.voteAverage || 7) - (title.kind === "series" ? 7.6 : 6.9)) * 0.62;
  const snob =
    cinephile && title.fame > 0.8 && (title.voteAverage || 7) < 7.4 ? -0.25 : 0;
  const raw =
    3.05 +
    quality +
    genre * 0.38 +
    facet * 0.12 +
    taste.bias +
    snob +
    random.normal(0, taste.spread);
  return clamp(Math.round(raw * 2) / 2, 0.5, 5);
}
