import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { FILMS } from "./catalog.films.mjs";
import { SERIES } from "./catalog.series.mjs";
import { createTmdb, pool } from "./tmdb.mjs";

export const CACHE_DIR = resolve(import.meta.dirname, ".cache");
export const CATALOG_PATH = resolve(CACHE_DIR, "catalog.json");
const LOOKUP_PATH = resolve(CACHE_DIR, "tmdb.json");
const REPORT_PATH = resolve(CACHE_DIR, "catalog-report.txt");

const DAY = 86_400_000;
const TMDB_PATH = /^\/[A-Za-z0-9._-]{1,200}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const WINDOW_DAYS = 1300;

export function normalizeTitle(title) {
  return String(title ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/&/g, " and ")
    .replace(/[½]/g, "1/2")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^(the|a|an) /, "")
    .trim();
}

const yearOf = (date) => Number(String(date ?? "").slice(0, 4)) || null;
const path = (value) => (TMDB_PATH.test(value ?? "") ? value : null);

function pickMatch(results, title, year, dateKey) {
  const wanted = normalizeTitle(title);
  const scored = [];
  for (const result of results ?? []) {
    const names = [
      result.title,
      result.name,
      result.original_title,
      result.original_name,
    ]
      .filter(Boolean)
      .map(normalizeTitle);
    const resultYear = yearOf(result[dateKey]);
    const gap = resultYear === null ? 9 : Math.abs(resultYear - year);
    const exact = names.includes(wanted);
    const close =
      exact ||
      names.some(
        (name) =>
          name.length > 3 &&
          (name.startsWith(wanted) || wanted.startsWith(name)) &&
          Math.min(name.length, wanted.length) /
            Math.max(name.length, wanted.length) >
            0.6,
      );
    if (gap > 1 || !close) continue;
    scored.push({
      result,
      score:
        (exact ? 1000 : 0) +
        (gap === 0 ? 500 : 0) +
        Math.log10(2 + (result.vote_count ?? 0)) * 10,
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.result ?? null;
}

async function findId(tmdb, kind, title, year) {
  const endpoint = kind === "movie" ? "/search/movie" : "/search/tv";
  const yearParam = kind === "movie" ? "year" : "first_air_date_year";
  const dateKey = kind === "movie" ? "release_date" : "first_air_date";
  for (const params of [
    { query: title, [yearParam]: year },
    { query: title },
    { query: title, language: "tr-TR" },
  ]) {
    const body = await tmdb.get(endpoint, {
      include_adult: "false",
      ...params,
    });
    const match = pickMatch(body?.results, title, year, dateKey);
    if (match) return match.id;
  }
  return null;
}

function names(list, limit) {
  return (list ?? [])
    .map((person) => String(person?.name ?? "").trim())
    .filter((name) => name.length > 0 && name.length <= 60)
    .slice(0, limit);
}

function movieRecord(raw) {
  return {
    backdrop: path(raw.backdrop_path),
    cast: names(
      [...(raw.credits?.cast ?? [])].sort(
        (a, b) => (a.order ?? 99) - (b.order ?? 99),
      ),
      3,
    ),
    countries: (
      raw.origin_country ??
      raw.production_countries?.map((c) => c.iso_3166_1) ??
      []
    )
      .filter((code) => /^[A-Z]{2}$/.test(code))
      .slice(0, 4),
    directors: names(
      (raw.credits?.crew ?? []).filter((member) => member.job === "Director"),
      2,
    ),
    genres: (raw.genres ?? []).map((genre) => genre.id),
    id: raw.id,
    language: raw.original_language ?? null,
    originalTitle: raw.original_title ?? null,
    popularity: Number(raw.popularity) || 0,
    poster: path(raw.poster_path),
    release: ISO_DATE.test(raw.release_date ?? "") ? raw.release_date : null,
    runtime: Number(raw.runtime) || null,
    status: raw.status ?? null,
    title: String(raw.title || raw.original_title || "")
      .trim()
      .slice(0, 300),
    voteAverage: Number(raw.vote_average) || 0,
    votes: Number(raw.vote_count) || 0,
  };
}

async function seriesRecord(tmdb, raw, today) {
  const last = raw.last_episode_to_air;
  const windowStart = new Date(Date.parse(today) - WINDOW_DAYS * DAY)
    .toISOString()
    .slice(0, 10);
  const seasons = [];
  for (const season of raw.seasons ?? []) {
    if (!(season.season_number >= 1) || !(season.episode_count > 0)) continue;
    const air = ISO_DATE.test(season.air_date ?? "") ? season.air_date : null;
    if (!air || air > today) continue;
    let dates = null;
    if (air >= windowStart) {
      const detail = await tmdb.get(
        `/tv/${raw.id}/season/${season.season_number}`,
      );
      dates = (detail?.episodes ?? [])
        .filter(
          (episode) =>
            ISO_DATE.test(episode.air_date ?? "") && episode.air_date <= today,
        )
        .sort((a, b) => a.episode_number - b.episode_number)
        .map((episode) => episode.air_date);
    }
    let episodes;
    if (dates) episodes = dates.length;
    else if (!last || season.season_number < last.season_number)
      episodes = season.episode_count;
    else if (season.season_number === last.season_number)
      episodes = Math.min(season.episode_count, last.episode_number);
    else episodes = 0;
    if (episodes > 0) {
      seasons.push({ air, dates, episodes, number: season.season_number });
    }
  }
  return {
    backdrop: path(raw.backdrop_path),
    cast: names(
      [...(raw.credits?.cast ?? [])].sort(
        (a, b) => (a.order ?? 99) - (b.order ?? 99),
      ),
      3,
    ),
    countries: (raw.origin_country ?? [])
      .filter((code) => /^[A-Z]{2}$/.test(code))
      .slice(0, 4),
    creators: names(raw.created_by, 2),
    ended: raw.status === "Ended" || raw.status === "Canceled",
    genres: (raw.genres ?? []).map((genre) => genre.id),
    id: raw.id,
    language: raw.original_language ?? null,
    networks: names(raw.networks, 2),
    originalTitle: raw.original_name ?? null,
    popularity: Number(raw.popularity) || 0,
    poster: path(raw.poster_path),
    release: ISO_DATE.test(raw.first_air_date ?? "")
      ? raw.first_air_date
      : null,
    runtime: Array.isArray(raw.episode_run_time)
      ? (raw.episode_run_time[0] ?? null)
      : null,
    seasons,
    status: raw.status ?? null,
    title: String(raw.name || raw.original_name || "")
      .trim()
      .slice(0, 300),
    voteAverage: Number(raw.vote_average) || 0,
    votes: Number(raw.vote_count) || 0,
  };
}

const ageDays = (date, today) => (Date.parse(today) - Date.parse(date)) / DAY;

export function filmVerdict(film, today) {
  if (!film.release || film.release > today) return "not released";
  if (!film.poster) return "no poster";
  if (!film.title) return "no title";
  if (film.runtime !== null && film.runtime < 40 && !film.genres.includes(16))
    return "short";
  const recent = ageDays(film.release, today) <= 150;
  const { voteAverage: score, votes } = film;
  if (recent && votes >= 15 && (votes < 150 || score >= 6)) return null;
  if (votes >= 250 && score >= 6.2) return null;
  if (votes >= 2500 && score >= 5.8) return null;
  if (votes >= 80 && score >= 7.1) return null;
  if (film.language === "tr" && votes >= 30 && score >= 6.3) return null;
  return `below the bar (${score.toFixed(1)} from ${votes} votes)`;
}

export function seriesVerdict(show, today) {
  if (!show.release || show.release > today) return "not aired";
  if (!show.poster) return "no poster";
  if (!show.title) return "no title";
  const aired = show.seasons.reduce((sum, season) => sum + season.episodes, 0);
  if (aired < 2) return "fewer than two aired episodes";
  if (aired > 1500) return "too many episodes";
  const recent = ageDays(show.release, today) <= 150;
  const { voteAverage: score, votes } = show;
  if (recent && votes >= 10 && (votes < 100 || score >= 6.5)) return null;
  if (votes >= 150 && score >= 7.0) return null;
  if (votes >= 1000 && score >= 6.5) return null;
  if (votes >= 50 && score >= 7.7) return null;
  if (show.language === "tr" && votes >= 12 && score >= 6.4) return null;
  if (show.language === "ko" && votes >= 40 && score >= 7.5) return null;
  return `below the bar (${score.toFixed(1)} from ${votes} votes)`;
}

function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function loadCatalog() {
  if (!existsSync(CATALOG_PATH)) {
    throw new Error(
      "No catalog yet. Run `npm run sim:catalog` first (it needs TMDB_READ_ACCESS_TOKEN), or pass --fixture to use made-up titles.",
    );
  }
  return JSON.parse(readFileSync(CATALOG_PATH, "utf8"));
}

async function resolveAll({ refresh }) {
  const tmdb = createTmdb();
  const today = new Date().toISOString().slice(0, 10);
  const lookup = readJson(LOOKUP_PATH, { ids: {}, details: {} });
  const fresh = (entry) =>
    entry && !refresh && Date.now() - Date.parse(entry.fetchedAt) < 7 * DAY;
  const misses = [];
  const dropped = [];

  const resolveKind = async (kind, entries) => {
    let done = 0;
    const records = await pool(entries, 8, async ([title, year]) => {
      const key = `${kind}|${title}|${year}`;
      let id = lookup.ids[key];
      if (id === undefined) {
        id = await findId(tmdb, kind, title, year);
        lookup.ids[key] = id;
      }
      done += 1;
      if (done % 100 === 0) console.log(`  ${kind}: ${done}/${entries.length}`);
      if (!id) {
        misses.push(`${kind}: ${title} (${year})`);
        return null;
      }
      const detailKey = `${kind}|${id}`;
      let cached = lookup.details[detailKey];
      if (!fresh(cached)) {
        const raw =
          kind === "movie"
            ? await tmdb.get(`/movie/${id}`, { append_to_response: "credits" })
            : await tmdb.get(`/tv/${id}`, { append_to_response: "credits" });
        if (!raw) {
          misses.push(`${kind}: ${title} (${year}) has no TMDB page`);
          return null;
        }
        const record =
          kind === "movie"
            ? movieRecord(raw)
            : await seriesRecord(tmdb, raw, today);
        cached = { fetchedAt: new Date().toISOString(), record };
        lookup.details[detailKey] = cached;
      }
      const verdict = (kind === "movie" ? filmVerdict : seriesVerdict)(
        cached.record,
        today,
      );
      if (verdict) {
        dropped.push(`${kind}: ${cached.record.title} (${year}) ${verdict}`);
        return null;
      }
      return cached.record;
    });
    const byId = new Map();
    for (const record of records)
      if (record && !byId.has(record.id)) byId.set(record.id, record);
    return [...byId.values()];
  };

  mkdirSync(CACHE_DIR, { recursive: true });
  try {
    console.log(
      `resolving ${FILMS.length} films and ${SERIES.length} series on TMDB`,
    );
    const movies = await resolveKind("movie", FILMS);
    const series = await resolveKind("tv", SERIES);
    movies.sort((a, b) => b.votes - a.votes || a.id - b.id);
    series.sort((a, b) => b.votes - a.votes || a.id - b.id);
    writeFileSync(
      CATALOG_PATH,
      JSON.stringify({ generatedAt: new Date().toISOString(), movies, series }),
    );
    writeFileSync(
      REPORT_PATH,
      [
        `not found (${misses.length})`,
        ...misses,
        "",
        `left out (${dropped.length})`,
        ...dropped,
      ].join("\n"),
    );
    const episodes = series.reduce(
      (sum, show) =>
        sum +
        show.seasons.reduce((total, season) => total + season.episodes, 0),
      0,
    );
    console.log(
      `catalog: ${movies.length} films, ${series.length} series (${episodes.toLocaleString()} episodes) · ${tmdb.calls()} TMDB calls`,
    );
    console.log(
      `not found ${misses.length}, left out ${dropped.length} (see sim/.cache/catalog-report.txt)`,
    );
  } finally {
    writeFileSync(LOOKUP_PATH, JSON.stringify(lookup));
  }
}

if (resolve(process.argv[1] ?? "") === import.meta.filename) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  resolveAll({ refresh: process.argv.includes("--refresh") }).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
