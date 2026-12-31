import { randomUUID } from "node:crypto";
import { bandOf, reviewText } from "./text.mjs";
import { feltRating, titleWeight } from "./taste.mjs";
import { DAY, HOUR } from "./world.mjs";

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createContext({ random, clock, world, people, graph }) {
  const now = clock.now;
  const iso = (time) => new Date(Math.min(time, now)).toISOString();
  const localDay = (time, zone) =>
    new Date(Math.min(time, now) + zone * HOUR).toISOString().slice(0, 10);
  const lengthFor = (verbosity) =>
    random.weightedOne(
      ["line", "short", "medium", "long"],
      (length) =>
        ({
          long: { line: 0, short: 0.05, medium: 0.4, long: 0.55 },
          medium: { line: 0.08, short: 0.32, medium: 0.48, long: 0.12 },
          short: { line: 0.3, short: 0.55, medium: 0.15, long: 0 },
          terse: { line: 0.82, short: 0.18, medium: 0, long: 0 },
        })[verbosity][length],
    );
  return {
    clock,
    graph,
    iso,
    lengthFor,
    localDay,
    now,
    people,
    random,
    reviews: [],
    seriesReviews: [],
    lists: [],
    world,
  };
}

const snapshot = (film) => ({
  backdrop_path: film.backdrop,
  poster_path: film.poster,
  release_date: film.release,
  title: film.title,
});
const withPayload = (film) => ({
  ...snapshot(film),
  payload: {
    genre_ids: film.rawGenres,
    vote_average: film.voteAverage || null,
  },
});
const named = (film) => ({
  poster_path: film.poster,
  release_date: film.release,
  title: film.title,
});

const TAGS_EN = {
  theater: ["theater", "cinema", "big screen"],
  imax: ["imax"],
  horror: ["31 days of horror", "october", "spooky season"],
  holiday: ["christmas", "holiday movies"],
  romance: ["date night"],
  classic: ["criterion", "classics"],
  world: ["mubi", "world cinema"],
  anime: ["anime night"],
  family: ["family movie night"],
  any: [
    "netflix",
    "home",
    "plane",
    "solo",
    "rainy day",
    "sunday",
    "comfort watch",
    "blind spot",
    "first watch",
  ],
  rewatch: ["rewatch", "annual rewatch"],
};
const TAGS_TR = {
  theater: ["sinema", "vizyon"],
  imax: ["imax"],
  horror: ["korku ayı", "cadılar bayramı"],
  holiday: ["yılbaşı"],
  romance: ["randevu"],
  classic: ["klasik"],
  world: ["mubi", "dünya sineması"],
  anime: ["anime"],
  family: ["ailece"],
  any: ["netflix", "evde", "uçakta", "pazar", "yalnız", "ilk izleyiş"],
  rewatch: ["tekrar"],
};
const FAMILY_EN = [
  "Mom",
  "Dad",
  "my sister",
  "my brother",
  "my partner",
  "Grandma",
];
const FAMILY_TR = ["Annem", "Babam", "Kardeşim", "Ablam", "Abim", "Sevgilim"];

export function friendsOf(ctx, p) {
  if (p.friends) return p.friends;
  const { graph } = ctx;
  p.friends = graph.outbound[p.index]
    .filter((edge) => edge.status === "accepted" && graph.follows(edge.to, p))
    .map((edge) => edge.to);
  return p.friends;
}

export function diaryExtras(ctx, p, film, at, { rewatch, theater }) {
  const { random } = ctx;
  const out = { tags: [], watchedWith: [], withFriend: null };
  if (p.tagger > 0 && random.chance(p.tagger)) {
    const bank = p.language === "tr" ? TAGS_TR : TAGS_EN;
    const month = new Date(at).getUTCMonth();
    const pool = [];
    if (theater) pool.push(...bank.theater, ...bank.theater);
    if (
      theater &&
      film.fame > 0.75 &&
      (film.taste.includes(28) || film.taste.includes(878))
    )
      pool.push(...bank.imax);
    if (film.taste.includes(27) && month === 9)
      pool.push(...bank.horror, ...bank.horror);
    if (
      month === 11 &&
      (film.facets.includes("family") ||
        film.taste.includes(10749) ||
        film.taste.includes(35))
    )
      pool.push(...bank.holiday);
    if (film.taste.includes(10749)) pool.push(...bank.romance);
    if (film.facets.includes("classic")) pool.push(...bank.classic);
    if (film.facets.includes("world")) pool.push(...bank.world);
    if (film.facets.includes("anime")) pool.push(...bank.anime);
    if (film.facets.includes("family")) pool.push(...bank.family);
    if (rewatch) pool.push(...bank.rewatch, ...bank.rewatch);
    pool.push(...bank.any);
    out.tags = [...new Set(random.sample(pool, random.int(1, 3)))].map((tag) =>
      tag.slice(0, 30),
    );
  }
  if (p.tagger > 0 && random.chance(Math.min(0.6, p.tagger + 0.1))) {
    const friends = friendsOf(ctx, p);
    if (friends.length > 0 && random.chance(0.6)) {
      const friend = random.pick(friends);
      out.watchedWith.push(friend.first.slice(0, 40));
      out.withFriend = friend;
      if (random.chance(0.2)) {
        const second = random.pick(friends);
        if (second !== friend) out.watchedWith.push(second.first.slice(0, 40));
      }
    } else {
      out.watchedWith.push(
        random.pick(p.language === "tr" ? FAMILY_TR : FAMILY_EN),
      );
    }
  }
  return out;
}

export function movieLibrary(ctx, scope) {
  const { random, clock, world, iso, localDay, now } = ctx;
  const { p, rhythm, emit, activity, until } = scope;
  const { movies } = world;
  const movieMult = clamp(2 * (1 - p.taste.tvLean), 0.25, 1.75);
  const weights = new Float64Array(movies.length);
  for (const film of movies) {
    weights[film.idx] =
      film.releasedMs > until - DAY
        ? 0
        : titleWeight(p.taste, film, { asOf: until });
  }
  scope.movieWeights = weights;

  const wanted = clamp(
    Math.round(random.lognormal(p.arch.movies * p.scale * movieMult, 0.35)),
    3,
    Math.floor(movies.length * 0.6),
  );
  const picked = random.weighted(movies, (film) => weights[film.idx], wanted);
  const backlogShare = clamp(
    0.42 + 0.25 * (1 - p.mass) + random.normal(0, 0.1),
    0.15,
    0.8,
  );
  const diaryShare = clamp(p.arch.diary * random.between(0.7, 1.3), 0.05, 0.97);
  const entries = [];
  for (const film of picked) {
    const recent = film.releasedMs > p.joinedAt - 20 * DAY;
    let at;
    let backlog = false;
    if (recent) {
      const from = Math.max(p.joinedAt, film.releasedMs);
      const hype = clamp(
        0.35 +
          film.buzz * 0.6 +
          (p.taste.loves.some((g) => film.taste.includes(g)) ? 0.15 : 0),
        0,
        0.92,
      );
      at = random.chance(hype)
        ? rhythm.sample(
            from,
            Math.min(until, from + (3 + random.exp(22)) * DAY),
          )
        : rhythm.sample(from, until);
    } else if (random.chance(backlogShare)) {
      backlog = true;
      at = Math.min(
        until,
        p.joinedAt + random.exp(1.8) * DAY + random.next() * 6 * HOUR,
      );
    } else {
      at = rhythm.sample(p.joinedAt, until);
    }
    if (at < film.releasedMs)
      at = Math.min(until, film.releasedMs + random.exp(10) * DAY);
    const dated = !backlog && random.chance(diaryShare);
    const theater =
      dated &&
      at - film.releasedMs < 50 * DAY &&
      film.facets.includes("documentary") === false &&
      random.chance(0.55);
    entries.push({ at, backlog, dated, film, last: at, theater });
  }
  entries.sort((a, b) => a.at - b.at);
  scope.movieEntries = entries;

  const films = new Map();
  p.films = films;
  for (const entry of entries) {
    const felt = feltRating(random, p.taste, entry.film, {
      cinephile: p.cinephile,
    });
    films.set(entry.film.idx, {
      at: entry.at,
      felt,
      liked: false,
      rated: false,
    });
  }

  let diaryCount = 0;
  const addDiary = (entry, at, rewatch) => {
    const id = randomUUID();
    const created = Math.min(
      until,
      at + (random.chance(0.08) ? random.exp(9) * DAY : random.exp(0.25) * DAY),
    );
    const extras = diaryExtras(ctx, p, entry.film, at, {
      rewatch,
      theater: !rewatch && entry.theater,
    });
    const watchedOn = localDay(at, p.zone);
    emit("account_diary", {
      account_id: p.id,
      created_at: iso(created),
      id,
      is_rewatch: rewatch,
      tags: extras.tags,
      tmdb_id: entry.film.id,
      updated_at: iso(created),
      watched_at: iso(at),
      watched_on: watchedOn,
      watched_with: extras.watchedWith,
      ...snapshot(entry.film),
    });
    activity(
      rewatch ? "WATCH_DIARY_REWATCHED" : "WATCH_DIARY_LOGGED",
      `diary:${id}`,
      created,
      {
        payload: {
          ...named(entry.film),
          is_rewatch: rewatch,
          watched_on: watchedOn,
        },
        tmdb: entry.film.id,
      },
    );
    entry.last = Math.max(entry.last, at);
    entry.withFriend ??= extras.withFriend;
    entry.rewatched ||= rewatch;
    diaryCount += 1;
  };
  for (const entry of entries)
    if (entry.dated) addDiary(entry, entry.at, false);
  const loved = entries.filter((entry) => films.get(entry.film.idx).felt >= 4);
  const rewatches = Math.round(entries.length * p.rewatchShare);
  for (let i = 0; i < rewatches && loved.length > 0; i += 1) {
    const entry = random.pick(loved);
    const from = entry.last + (entry.backlog ? 5 : 45) * DAY;
    if (from >= until - DAY) continue;
    addDiary(entry, rhythm.sample(from, until), true);
  }
  scope.stats.diary = diaryCount;

  const byGroup = new Map();
  for (const entry of entries) {
    const list = byGroup.get(entry.film.group) ?? [];
    list.push(entry.film);
    byGroup.set(entry.film.group, list);
  }

  const reviewIds = new Set();
  for (const entry of entries) {
    const { film } = entry;
    const state = films.get(film.idx);
    const band = bandOf(state.felt);
    const fresh = film.releasedMs > now - 120 * DAY ? 1.25 : 1;
    const rated = random.chance(
      clamp(
        p.rateShare * (entry.dated ? 1.08 : entry.backlog ? 0.72 : 0.9),
        0,
        0.99,
      ),
    );
    const strong = band === 5 || band <= 2 ? 1.45 : band === 3 ? 0.8 : 1;
    const writes = random.chance(
      clamp(
        p.writeShare *
          strong *
          fresh *
          (entry.backlog ? 0.3 : entry.dated ? 1.15 : 0.8),
        0,
        0.95,
      ),
    );
    if (!rated && !writes) continue;
    state.rated = rated;
    const length = writes ? ctx.lengthFor(p.verbosity) : null;
    const language = p.language === "tr" && random.chance(0.8) ? "tr" : "en";
    let content = "";
    let spoiler = false;
    const mentions = [];
    if (writes) {
      const peers = (byGroup.get(film.group) ?? []).filter(
        (other) =>
          other !== film &&
          Math.abs(films.get(other.idx).felt - state.felt) <= 1.5,
      );
      content = reviewText(random, {
        actor: film.cast?.[0],
        band,
        director: film.directors?.[0],
        firstTime:
          !entry.backlog && film.year < new Date(now).getUTCFullYear() - 10,
        group: film.group,
        kind: "movie",
        language,
        length,
        other:
          peers.length > 0 && random.chance(0.5)
            ? random.pick(peers).title
            : null,
        rewatch: entry.rewatched,
        style: p.style,
        theater: entry.theater && random.chance(0.6),
        title: film.title,
        with: entry.withFriend?.first,
      });
      if (entry.withFriend && random.chance(0.3) && content.length < 7800) {
        content +=
          language === "tr"
            ? ` (@${entry.withFriend.username} ile)`
            : ` (w/ @${entry.withFriend.username})`;
        mentions.push(entry.withFriend);
      }
      spoiler = random.chance(
        length === "long" ? 0.14 : length === "medium" ? 0.08 : 0.02,
      );
    }
    const createdAt = Math.min(
      until,
      Math.max(entry.at, entry.last - DAY) +
        random.exp(entry.backlog ? 0.4 : 0.5) * DAY,
    );
    const edited = writes && random.chance(0.08);
    const id = randomUUID();
    const rating = rated ? state.felt : null;
    reviewIds.add(film.idx);
    emit("reviews", {
      account_id: p.id,
      content,
      created_at: iso(createdAt),
      id,
      is_spoiler: spoiler,
      likes_count: 0,
      list_id: null,
      rating,
      tmdb_id: film.id,
      updated_at: iso(
        edited ? Math.min(until, createdAt + random.exp(15) * DAY) : createdAt,
      ),
      ...snapshot(film),
    });
    activity(
      content ? "REVIEW_PUBLISHED" : "RATING_LOGGED",
      `review:${id}`,
      createdAt,
      {
        payload: { ...named(film), rating },
        review: id,
        tmdb: film.id,
      },
    );
    if (content) {
      ctx.reviews.push({
        author: p,
        createdAt,
        felt: state.felt,
        film,
        id,
        language,
        length: content.length,
        mentions,
        quality:
          Math.exp(random.normal(0, 0.6)) *
          (length === "long"
            ? 1.8
            : length === "medium"
              ? 1.4
              : length === "line"
                ? 0.8
                : 1),
        rating,
        spoiler,
      });
    }
  }
  scope.stats.reviews = reviewIds.size;

  const liked = [];
  for (const entry of entries) {
    const state = films.get(entry.film.idx);
    const felt = state.felt;
    const base =
      felt >= 5
        ? 0.9
        : felt >= 4.5
          ? 0.75
          : felt >= 4
            ? 0.45
            : felt >= 3.5
              ? 0.18
              : felt >= 3
                ? 0.04
                : 0.01;
    if (!random.chance(clamp(base * (0.4 + p.likeShare), 0, 0.97))) continue;
    state.liked = true;
    const at = Math.min(
      until,
      entry.at + random.exp(entry.backlog ? 0.2 : 0.4) * DAY,
    );
    liked.push({ at, film: entry.film, felt });
    emit("account_likes", {
      account_id: p.id,
      created_at: iso(at),
      tmdb_id: entry.film.id,
      updated_at: iso(at),
      ...withPayload(entry.film),
    });
    activity("LIKED_ADDED", `like:${entry.film.id}`, at, {
      payload: named(entry.film),
      tmdb: entry.film.id,
    });
  }
  scope.stats.likes = liked.length;

  for (const entry of entries) {
    const state = films.get(entry.film.idx);
    emit("account_watched", {
      account_id: p.id,
      created_at: iso(entry.at),
      first_watched_at: iso(entry.at),
      last_watched_at: iso(entry.last),
      tmdb_id: entry.film.id,
      updated_at: iso(entry.last),
      ...withPayload(entry.film),
    });
    if (!entry.dated && !state.liked && !reviewIds.has(entry.film.idx)) {
      activity("WATCHED_ADDED", `watched:${entry.film.id}`, entry.at, {
        payload: named(entry.film),
        tmdb: entry.film.id,
      });
    }
  }
  scope.stats.watched = entries.length;

  const wantsFavourites =
    p.kind === "lurker" ? random.chance(0.35) : random.chance(0.8);
  if (wantsFavourites && liked.length >= 3) {
    const favourites = random
      .weighted(
        liked,
        (like) => Math.pow(like.felt, 4) * (1 + like.film.fame),
        Math.min(5, liked.length) - (random.chance(0.25) ? 1 : 0),
      )
      .sort((a, b) => b.felt - a.felt);
    scope.favourites = favourites.map((like) => like.film);
    const last = Math.max(...favourites.map((like) => like.at));
    favourites.forEach((like, position) => {
      emit("account_favorites", {
        account_id: p.id,
        created_at: iso(Math.min(until, last + random.exp(4) * DAY)),
        position: position + 1,
        tmdb_id: like.film.id,
      });
    });
  } else {
    scope.favourites = liked
      .sort((a, b) => b.felt - a.felt)
      .slice(0, 2)
      .map((like) => like.film);
  }

  const seen = new Set(entries.map((entry) => entry.film.id));
  const listSize = clamp(
    Math.round(random.lognormal(Math.max(4, entries.length * 0.32), 0.45)),
    2,
    450,
  );
  const wishes = random.weighted(
    movies,
    (film) => weights[film.idx] * (film.releasedMs > now - 200 * DAY ? 1.6 : 1),
    listSize,
    seen,
  );
  p.movieWishes = [];
  for (const film of wishes) {
    const from = Math.max(
      p.joinedAt,
      Math.min(film.releasedMs - 60 * DAY, until - DAY),
    );
    const at = rhythm.sample(from, until);
    p.movieWishes.push({ at, film });
    emit("account_watchlist", {
      account_id: p.id,
      created_at: iso(at),
      tmdb_id: film.id,
      updated_at: iso(at),
      ...withPayload(film),
    });
    activity("WATCHLIST_ADDED", `watchlist:${film.id}`, at, {
      payload: named(film),
      tmdb: film.id,
    });
  }
  scope.stats.watchlist = wishes.length;
  for (const entry of entries) {
    if (entry.backlog || !random.chance(0.14)) continue;
    const at = entry.at - (1 + random.exp(30)) * DAY;
    if (at < Math.max(p.joinedAt, clock.start)) continue;
    activity("WATCHLIST_ADDED", `watchlist:${entry.film.id}`, at, {
      payload: named(entry.film),
      tmdb: entry.film.id,
    });
  }
}
