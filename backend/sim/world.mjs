import { groupOf } from "./text.mjs";

export const DAY = 86_400_000;
export const HOUR = 3_600_000;

const TV_TO_FILM = {
  10759: [28, 12],
  10762: [10751, 16],
  10765: [878, 14],
  10768: [10752, 36],
};
const TV_DROPPED = new Set([10763, 10764, 10766, 10767]);
export const TASTE_GENRES = [
  28, 12, 16, 35, 80, 99, 18, 10751, 14, 36, 27, 10402, 9648, 10749, 878, 53,
  10752, 37,
];
const INDIAN = new Set(["hi", "ta", "te", "ml", "kn", "bn", "mr"]);

export function tasteGenres(ids, kind) {
  if (kind === "movie") return ids.filter((id) => TASTE_GENRES.includes(id));
  const out = new Set();
  for (const id of ids) {
    if (TV_DROPPED.has(id)) continue;
    for (const mapped of TV_TO_FILM[id] ?? [id])
      if (TASTE_GENRES.includes(mapped)) out.add(mapped);
  }
  return [...out];
}

function facetsOf(title) {
  const facets = [];
  const animated = title.taste.includes(16);
  if (title.language === "ja" && animated) facets.push("anime");
  if (title.language === "ko") facets.push("korean");
  if (title.language === "tr") facets.push("turkish");
  if (INDIAN.has(title.language)) facets.push("indian");
  if (
    title.language &&
    !["en", "tr", "ko"].includes(title.language) &&
    !INDIAN.has(title.language) &&
    !(title.language === "ja" && animated)
  ) {
    facets.push("world");
  }
  if (title.year < 1970) facets.push("classic");
  else if (title.year < 1990) facets.push("retro");
  if (title.taste.includes(99)) facets.push("documentary");
  if (title.taste.includes(10751) || (animated && title.language !== "ja"))
    facets.push("family");
  return facets;
}

function seriesPlan(show, now) {
  const episodes = [];
  const stream = show.year >= 2014;
  for (const season of show.seasons) {
    const seasonAir = Date.parse(`${season.air}T20:00:00Z`);
    for (let e = 0; e < season.episodes; e += 1) {
      const dated = season.dates?.[e];
      const at = dated
        ? Date.parse(`${dated}T20:00:00Z`)
        : seasonAir + e * (stream ? 0.02 * DAY : 7 * DAY);
      if (at > now) break;
      episodes.push({
        at: Math.max(at, episodes.at(-1)?.at ?? 0),
        episode: e + 1,
        season: season.number,
      });
    }
  }
  const seasons = [];
  episodes.forEach((entry, index) => {
    if (seasons.at(-1)?.number !== entry.season)
      seasons.push({ number: entry.season, start: index });
  });
  seasons.forEach((season, index) => {
    season.end =
      index + 1 < seasons.length ? seasons[index + 1].start : episodes.length;
    season.episodes = season.end - season.start;
  });
  const lastAir = episodes.at(-1)?.at ?? 0;
  return {
    airing: !show.ended && now - lastAir < 150 * DAY,
    episodes,
    lastAir,
    seasons,
    total: episodes.length,
  };
}

export function buildWorld(catalog, { now }) {
  const prepare = (raw, kind) => {
    const title = {
      ...raw,
      kind,
      rawGenres: raw.genres,
      releasedMs: Date.parse(`${raw.release}T12:00:00Z`),
      year: Number(raw.release.slice(0, 4)),
    };
    title.taste = tasteGenres(raw.genres, kind);
    if (title.taste.length === 0) title.taste = [18];
    title.group = groupOf(title.taste);
    title.facets = facetsOf(title);
    return title;
  };
  const movies = catalog.movies
    .filter(
      (film) =>
        film.release &&
        film.poster &&
        Date.parse(`${film.release}T12:00:00Z`) <= now,
    )
    .map((film) => prepare(film, "movie"));
  const series = [];
  for (const raw of catalog.series) {
    if (
      !raw.release ||
      !raw.poster ||
      Date.parse(`${raw.release}T12:00:00Z`) > now
    )
      continue;
    const show = prepare(raw, "series");
    show.plan = seriesPlan(show, now);
    if (show.plan.total >= 2) series.push(show);
  }
  movies.forEach((film, index) => (film.idx = index));
  series.forEach((show, index) => (show.idx = index));

  const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] || 1;
  };
  const lift = Math.max(
    1,
    median(movies.map((f) => f.votes)) / median(series.map((s) => s.votes)),
  );
  for (const title of [...movies, ...series]) {
    const votes = title.kind === "series" ? title.votes * lift : title.votes;
    title.reach = Math.log10(120 + votes);
  }
  for (const list of [movies, series]) {
    const values = list.map((title) => title.reach);
    const low = Math.min(...values);
    const high = Math.max(...values);
    for (const title of list)
      title.fame = (title.reach - low) / Math.max(0.01, high - low);
  }
  for (const list of [movies, series]) {
    const ranked = [...list].sort((a, b) => b.popularity - a.popularity);
    ranked.forEach((title, rank) => {
      const age = (now - title.releasedMs) / DAY;
      if (age > 420) return;
      const current = 1 - rank / ranked.length;
      title.fame = Math.max(
        title.fame,
        current * (0.75 + 0.2 * Math.max(0, 1 - age / 420)),
      );
    });
  }
  for (const title of [...movies, ...series]) {
    const age = (now - title.releasedMs) / DAY;
    title.buzz = age < 0 ? 0 : Math.exp(-age / 60) * (0.3 + title.fame);
  }

  return {
    movies,
    moviesById: new Map(movies.map((film) => [film.id, film])),
    now,
    series,
    seriesById: new Map(series.map((show) => [show.id, show])),
  };
}
