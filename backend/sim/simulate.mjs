import { randomUUID } from "node:crypto";
import { createContext, movieLibrary } from "./library.mjs";
import { listsFor } from "./lists.mjs";
import { LOCALES } from "./names.mjs";
import { buildGraph, drawPeople } from "./people.mjs";
import { postsPass } from "./posts.mjs";
import { createRandom } from "./random.mjs";
import { seriesLibrary } from "./series.mjs";
import { createNotes, flushNotes, socialPass } from "./social.mjs";
import { bioText } from "./text.mjs";
import { createClock, createRhythm } from "./time.mjs";
import { DAY, buildWorld } from "./world.mjs";

const IMAGE = "https://image.tmdb.org/t/p";

export async function simulate({
  catalog,
  users,
  seed,
  now = Date.now(),
  pictures = 0,
  sink,
  taken = [],
  log = () => {},
}) {
  const random = createRandom(seed);
  const clock = createClock({ now });
  const world = buildWorld(catalog, { now });
  log(`content: ${world.movies.length} films, ${world.series.length} series`);
  const people = drawPeople({ clock, count: users, random, taken });
  const graph = buildGraph({ clock, people, random });
  log(`accounts ${people.length}, follows ${graph.rows.length}`);
  const ctx = createContext({ clock, graph, people, random, world });
  const iso = ctx.iso;
  const { emit } = sink;

  for (const row of graph.rows) emit("account_follows", row);
  for (const block of graph.blocks) {
    emit("account_blocks", {
      blocked_id: block.blocked.id,
      blocker_id: block.blocker.id,
      created_at: iso(block.at),
    });
  }
  for (const mute of graph.mutes) {
    emit("account_mutes", {
      created_at: iso(mute.at),
      muted_id: mute.muted.id,
      muter_id: mute.muter.id,
    });
  }

  const settings = new Map();
  const totals = {
    diary: 0,
    likes: 0,
    lists: 0,
    reviews: 0,
    watched: 0,
    watchlist: 0,
  };
  for (const p of people) {
    const until = Math.min(p.activeUntil, now);
    const rhythm = createRhythm(random, clock, {
      from: p.joinedAt,
      restlessness: random.next(),
      until,
      zone: p.zone,
    });
    const stats = {
      diary: 0,
      likes: 0,
      lists: 0,
      reviews: 0,
      watched: 0,
      watchlist: 0,
    };
    const activity = (type, key, at, extra = {}) =>
      emit("account_activity", {
        account_id: p.id,
        created_at: iso(Math.min(at, until)),
        dedupe_key: key,
        id: randomUUID(),
        list_id: extra.list ?? null,
        payload: extra.payload ?? {},
        review_id: extra.review ?? null,
        target_account_id: extra.target ?? null,
        tmdb_id: extra.tmdb ?? null,
        type,
      });
    const scope = { activity, emit, p, rhythm, stats, until };
    movieLibrary(ctx, scope);
    seriesLibrary(ctx, scope);
    listsFor(ctx, scope);
    p.favourites = scope.favourites;
    p.seriesFavourites = scope.seriesFavourites;
    for (const key of Object.keys(totals)) totals[key] += stats[key];
    if (random.chance(0.18)) {
      const row = {
        account_id: p.id,
        digest_sent_at: null,
        episode_alerts: random.chance(0.85),
        release_alerts: random.chance(0.8),
        updated_at: iso(p.joinedAt + random.exp(20) * DAY),
        weekly_digest: random.chance(0.55),
      };
      settings.set(p.index, row);
      emit("account_settings", row);
    }
    await sink.settle();
    if ((p.index + 1) % 250 === 0)
      log(`libraries ${p.index + 1}/${people.length}`);
  }

  for (const p of people) {
    const joined = iso(p.joinedAt);
    const favourite = p.favourites?.[0] ?? p.seriesFavourites?.[0] ?? null;
    const still =
      (p.favourites ?? []).find((film) => film.backdrop) ??
      (p.seriesFavourites ?? []).find((show) => show.backdrop);
    const roll = random.next();
    let avatar = null;
    if (still && roll < 0.55) avatar = `${IMAGE}/w300${still.backdrop}`;
    else if (favourite && roll < 0.72)
      avatar = `${IMAGE}/w185${favourite.poster}`;
    const background =
      still && random.chance(p.cinephile ? 0.7 : 0.4)
        ? `${IMAGE}/w1280${still.backdrop}`
        : null;
    const bio = random.chance(p.cinephile ? 0.75 : 0.45)
      ? bioText(random, {
          favourite: favourite?.title ?? null,
          genre: p.taste.loves[0],
          language: p.language === "tr" && random.chance(0.8) ? "tr" : "en",
        })
      : null;
    const location = random.chance(0.38)
      ? random.pick(LOCALES[p.locale].places).slice(0, 60)
      : null;
    emit("auth_users", {
      created_at: joined,
      email: p.email,
      email_verified: true,
      id: p.id,
      image: null,
      is_seed: true,
      name: p.displayName,
      updated_at: joined,
    });
    emit("accounts", {
      avatar_url: avatar,
      background_url: background,
      bio,
      created_at: joined,
      display_name: p.displayName,
      id: p.id,
      is_active: true,
      is_private: p.isPrivate,
      links: [],
      location,
      updated_at: iso(p.joinedAt + random.exp(10) * DAY),
      username: p.username,
    });
    emit("account_emails", {
      account_id: p.id,
      created_at: joined,
      email: p.email,
      id: randomUUID(),
      is_primary: true,
      verified_at: joined,
    });
  }

  log("reactions, replies and notifications");
  const notes = createNotes();
  const counts = socialPass(ctx, { emit, notes, settings });
  const posted = postsPass(ctx, { emit, notes, pictures });
  log(
    `posts ${posted.posts}, answers ${posted.replies}, likes ${posted.likes}, pictures ${posted.pictures.length}`,
  );
  const notifications = flushNotes(ctx, { emit, notes });
  log(
    `replies ${counts.replies}, mentions ${counts.mentions}, notifications ${notifications}`,
  );

  const reported = ctx.reviews.filter(
    (review) => review.spoiler && review.likes > 0,
  );
  for (const review of random.sample(
    reported,
    Math.max(1, Math.round(people.length / 900)),
  )) {
    const viewers = people.filter(
      (person) =>
        person !== review.author &&
        person.films.has(review.film.idx) &&
        !graph.follows(person, review.author),
    );
    if (viewers.length === 0) continue;
    const reporter = random.pick(viewers);
    emit("account_reports", {
      account_id: review.author.id,
      created_at: iso(Math.min(now, review.createdAt + random.exp(3) * DAY)),
      details: "",
      id: randomUUID(),
      reason: "spoilers",
      reporter_id: reporter.id,
      review_id: review.id,
      status: "open",
    });
  }

  for (const film of world.movies) {
    const known = Math.min(1, Math.log10(1 + film.votes) / 4.5);
    emit("film_catalog", {
      backdrop_path: film.backdrop,
      eligible: true,
      fetched_at: iso(now - random.exp(5) * DAY),
      genre_ids: film.rawGenres,
      origin_countries: film.countries ?? [],
      original_language: film.language,
      original_title: film.originalTitle,
      popularity: film.popularity,
      poster_path: film.poster,
      quality_flags: [],
      quality_score:
        Math.round(((film.voteAverage || 0) / 10) * known * 1000) / 1000,
      release_date: film.release,
      runtime_minutes: film.runtime,
      status: film.status,
      title: film.title,
      tmdb_id: film.id,
      updated_at: iso(now),
      vote_average: film.voteAverage,
      vote_count: film.votes,
    });
  }

  return { ctx, people, pictures: posted.pictures, totals, world };
}
