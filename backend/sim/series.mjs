import { randomUUID } from "node:crypto";
import { clamp, diaryExtras } from "./library.mjs";
import { bandOf, reviewText } from "./text.mjs";
import { feltRating, titleWeight } from "./taste.mjs";
import { DAY, HOUR } from "./world.mjs";

const snap = (show) => ({
  backdrop_path: show.backdrop,
  first_air_date: show.release,
  poster_path: show.poster,
  title: show.title,
});
const payloadOf = (show) => ({
  genre_ids: show.rawGenres,
  vote_average: show.voteAverage || null,
});
const named = (show) => ({
  first_air_date: show.release,
  poster_path: show.poster,
  series_id: show.id,
  title: show.title,
});
const halves = (value) => clamp(Math.round(value * 2) / 2, 0.5, 5);

function airedBy(plan, time) {
  let low = 0;
  let high = plan.episodes.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (plan.episodes[mid].at <= time) low = mid + 1;
    else high = mid;
  }
  return low;
}

export function seriesLibrary(ctx, scope) {
  const { random, world, iso, localDay, now } = ctx;
  const { p, rhythm, emit, activity, until } = scope;
  const { series } = world;
  const seriesMult = clamp(2 * p.taste.tvLean, 0.2, 1.8);

  const weights = new Float64Array(series.length);
  for (const show of series) {
    weights[show.idx] =
      show.releasedMs > until - DAY
        ? 0
        : titleWeight(p.taste, show, { asOf: until });
  }
  scope.seriesWeights = weights;

  const wanted = clamp(
    Math.round(random.lognormal(p.arch.series * p.scale * seriesMult, 0.38)),
    1,
    Math.floor(series.length * 0.5),
  );
  const picked = random.weighted(series, (show) => weights[show.idx], wanted);
  const backlogShare = clamp(
    0.45 + 0.25 * (1 - p.mass) + random.normal(0, 0.1),
    0.15,
    0.85,
  );
  const diaryShare = clamp(p.arch.diary * random.between(0.5, 0.95), 0.05, 0.9);
  const shows = new Map();
  p.shows = shows;
  scope.seriesWatched = picked;

  const pacing = (show, airing) => {
    const roll = random.next();
    if (airing && roll < 0.55) return "weekly";
    return roll < 0.52 ? "binge" : roll < 0.9 ? "steady" : "weekly";
  };
  const step = {
    binge: () => ({
      gap:
        (random.chance(0.04)
          ? random.exp(30)
          : random.chance(0.6)
            ? random.exp(0.3)
            : random.exp(2)) * DAY,
      k: random.int(1, 4),
    }),
    steady: () => ({
      gap: (random.chance(0.05) ? random.exp(25) : random.exp(2.6)) * DAY,
      k: random.chance(0.7) ? 1 : 2,
    }),
    weekly: () => ({
      gap:
        (random.chance(0.03) ? random.exp(20) : 6.2 + random.next() * 1.6) *
        DAY,
      k: 1,
    }),
  };

  function walk(plan, startAt, from, target, style) {
    const marks = [];
    let index = from;
    let at = startAt;
    while (index < target) {
      const { gap, k } = step[style]();
      index = Math.min(target, index + k);
      const air = plan.episodes[index - 1].at;
      const candidate = Math.max(at, air + random.exp(0.25) * DAY);
      if (candidate > until) break;
      const floor = Math.max(
        p.joinedAt,
        marks.length ? marks.at(-1).at + 20 * 60_000 : 0,
      );
      let when = rhythm.onDay(candidate, floor);
      if (when < air) when = air + random.next() * 5 * HOUR;
      if (when > until || when > now) break;
      marks.push({ at: when, index });
      at = when + gap;
    }
    return marks;
  }

  const timeAt = (marks, index) => {
    for (const mark of marks) if (mark.index >= index) return mark.at;
    return marks.at(-1).at;
  };

  for (const show of picked) {
    const plan = show.plan;
    const felt = feltRating(random, p.taste, show, { cinephile: p.cinephile });
    const band = bandOf(felt);
    const keepGoing = { 5: 0.9, 4: 0.72, 3: 0.38, 2: 0.12, 1: 0.04 }[band];
    const long = plan.total > 100;
    const airedAtJoin = airedBy(plan, p.joinedAt - 7 * DAY);
    const backlog = airedAtJoin >= 2 && random.chance(backlogShare);

    let reachedBefore = 0;
    let markAt = null;
    if (backlog) {
      reachedBefore = random.chance(keepGoing * (long ? 0.75 : 1))
        ? airedAtJoin
        : clamp(
            Math.round(airedAtJoin * random.between(0.08, 0.7)),
            1,
            airedAtJoin,
          );
      markAt = Math.min(
        until,
        p.joinedAt + random.exp(2.2) * DAY + random.next() * 5 * HOUR,
      );
    }

    const aired = airedBy(plan, until);
    let target = reachedBefore;
    const continues =
      !backlog ||
      (reachedBefore === airedAtJoin &&
        aired > airedAtJoin &&
        random.chance(keepGoing));
    if (continues) {
      if (random.chance(keepGoing * (long ? 0.7 : 1))) target = aired;
      else if (band >= 3)
        target = Math.max(
          reachedBefore + 1,
          Math.round(aired * random.between(0.25, 0.85)),
        );
      else
        target = Math.max(
          reachedBefore + 1,
          Math.min(aired, random.int(1, Math.min(4, plan.seasons[0].episodes))),
        );
      target = Math.min(target, aired);
    }

    let marks = [];
    if (target > reachedBefore) {
      const style = pacing(show, plan.airing);
      const firstNew = plan.episodes[reachedBefore].at;
      const from = Math.max(p.joinedAt, firstNew, markAt ?? 0);
      const eager =
        firstNew > p.joinedAt && random.chance(0.4 + show.buzz * 0.4);
      const startAt = eager
        ? Math.min(until, from + random.exp(6) * DAY)
        : rhythm.sample(from, until);
      marks = walk(plan, startAt, reachedBefore, target, style);
    }
    if (!backlog && marks.length === 0) continue;
    const reached = marks.length ? marks.at(-1).index : reachedBefore;
    if (reached === 0) continue;
    const finished = reached >= plan.total;
    const dated = random.chance(diaryShare);
    const startedAt = markAt ?? marks[0].at;

    let rewatch = [];
    if (
      finished &&
      felt >= 4.5 &&
      (marks.at(-1)?.at ?? markAt) < until - 60 * DAY &&
      random.chance(0.03 + p.rewatchShare * 1.2) &&
      plan.total <= 80
    ) {
      const begin = rhythm.sample(
        (marks.at(-1)?.at ?? markAt) + 40 * DAY,
        until,
      );
      const again = walk(
        plan,
        begin,
        0,
        plan.total,
        random.chance(0.6) ? "binge" : "steady",
      );
      if (again.length && again.at(-1).index === plan.total) rewatch = again;
    }

    const sittings = [
      ...(dated ? marks.map((mark) => ({ ...mark, again: false })) : []),
      ...rewatch.map((mark) => ({ ...mark, again: true })),
    ];
    let withFriend = null;
    for (const mark of sittings) {
      const episode = plan.episodes[mark.index - 1];
      const id = randomUUID();
      const created = Math.min(until, mark.at + random.exp(0.15) * DAY);
      const watchedOn = localDay(mark.at, p.zone);
      emit("account_series_diary", {
        account_id: p.id,
        created_at: iso(created),
        episode_number: episode.episode,
        id,
        is_rewatch: mark.again,
        season_number: episode.season,
        tmdb_id: show.id,
        watched_at: iso(mark.at),
        watched_on: watchedOn,
        ...snap(show),
      });
      activity(
        mark.again ? "SERIES_DIARY_REWATCHED" : "SERIES_DIARY_LOGGED",
        `series-diary:${id}`,
        created,
        {
          payload: {
            ...named(show),
            episode: episode.episode,
            is_rewatch: mark.again,
            season: episode.season,
            watched_on: watchedOn,
          },
        },
      );
      if (!withFriend && p.tagger > 0 && random.chance(0.05))
        withFriend = diaryExtras(ctx, p, show, mark.at, {
          rewatch: mark.again,
          theater: false,
        }).withFriend;
    }

    const end = plan.episodes[reached - 1];
    const lastAt = rewatch.at(-1)?.at ?? marks.at(-1)?.at ?? markAt;
    let completedAt = null;
    if (finished)
      completedAt = rewatch.length
        ? rewatch.at(-1).at
        : marks.length
          ? timeAt(marks, plan.total)
          : markAt;
    emit("account_series", {
      account_id: p.id,
      aired_total: plan.total,
      completed_at: completedAt === null ? null : iso(completedAt),
      created_at: iso(startedAt),
      cursor_episode: end.episode,
      cursor_season: end.season,
      last_watched_at: iso(lastAt),
      payload: payloadOf(show),
      rewatch_count: rewatch.length ? 1 : 0,
      started_at: iso(startedAt),
      tmdb_id: show.id,
      updated_at: iso(lastAt),
      watched_count: reached,
      ...snap(show),
    });
    if (finished && marks.length && dated) {
      activity(
        "SERIES_COMPLETED",
        `series-done:${show.id}`,
        timeAt(marks, plan.total) + 60_000,
        {
          payload: {
            ...named(show),
            episodes: plan.total,
            seasons: plan.seasons.length,
          },
        },
      );
    }
    const state = {
      felt,
      finished,
      liked: false,
      rated: false,
      reached,
      show,
      startedAt,
    };
    shows.set(show.idx, state);

    const share = reached / plan.total;
    const anchor = completedAt ?? lastAt;
    const raters = random.chance(clamp(p.rateShare * 0.75, 0.05, 0.92));
    if (raters && marks.length > 0) {
      const drift = random.normal(-0.04, 0.13);
      for (const season of plan.seasons) {
        if (season.start >= reached || season.end <= reachedBefore) continue;
        const complete = reached >= season.end;
        const score = halves(
          felt +
            (season.number === 1 ? 0.15 : 0) +
            drift * (season.number - 1) +
            random.normal(0, 0.45),
        );
        if (complete && random.chance(0.72)) {
          const at = Math.min(
            until,
            timeAt(marks, season.end) + random.exp(0.4) * DAY,
          );
          emit("account_series_ratings", {
            account_id: p.id,
            created_at: iso(at),
            episode_number: null,
            rating: score,
            season_number: season.number,
            tmdb_id: show.id,
            updated_at: iso(at),
          });
          activity(
            "SERIES_SEASON_RATED",
            `series-rating:${show.id}:${season.number}:0`,
            at,
            {
              payload: {
                ...named(show),
                episode: null,
                rating: score,
                season: season.number,
              },
            },
          );
        }
      }
    }

    const engaged = finished || share >= 0.5 || reached >= 8;
    const rated = random.chance(
      clamp(p.rateShare * (finished ? 1.05 : engaged ? 0.8 : 0.4), 0, 0.98),
    );
    const strong = band === 5 || band <= 2 ? 1.35 : band === 3 ? 0.85 : 1;
    const fresh = plan.airing || show.releasedMs > now - 200 * DAY ? 1.25 : 1;
    const writes = random.chance(
      clamp(
        p.writeShare *
          2 *
          strong *
          fresh *
          (finished ? 1.25 : engaged ? 0.85 : 0.35) *
          (backlog && marks.length === 0 ? 0.35 : 1),
        0,
        0.95,
      ),
    );
    if ((rated || writes) && reached >= Math.min(3, plan.total)) {
      state.rated = rated;
      const language = p.language === "tr" && random.chance(0.8) ? "tr" : "en";
      const length = writes ? ctx.lengthFor(p.verbosity) : null;
      const content = writes
        ? reviewText(random, {
            actor: show.cast?.[0],
            band,
            binge: marks.length > 4 && marks.at(-1).at - marks[0].at < 10 * DAY,
            director: show.creators?.[0],
            dropped: !finished && share < 0.3 && band <= 3,
            finished,
            group: show.group,
            kind: "series",
            language,
            length,
            seasons: end.season,
            style: p.style,
            title: show.title,
            with: withFriend?.first,
          })
        : "";
      const at = Math.min(until, anchor + random.exp(0.8) * DAY);
      const rating = rated ? felt : null;
      const spoiler = writes && random.chance(length === "long" ? 0.15 : 0.05);
      const reviewId = randomUUID();
      emit("account_series_reviews", {
        account_id: p.id,
        content,
        created_at: iso(at),
        id: reviewId,
        is_spoiler: spoiler,
        likes_count: 0,
        rating,
        tmdb_id: show.id,
        updated_at: iso(
          writes && random.chance(0.07)
            ? Math.min(until, at + random.exp(20) * DAY)
            : at,
        ),
        ...snap(show),
      });
      activity(
        content ? "SERIES_REVIEW_PUBLISHED" : "SERIES_RATING_LOGGED",
        `series-review:${show.id}`,
        at,
        {
          payload: { ...named(show), rating },
        },
      );
      if (content) {
        ctx.seriesReviews.push({
          author: p,
          createdAt: at,
          felt,
          id: reviewId,
          language,
          length: content.length,
          quality:
            Math.exp(random.normal(0, 0.6)) *
            (length === "long"
              ? 1.8
              : length === "medium"
                ? 1.4
                : length === "line"
                  ? 0.8
                  : 1),
          show,
          spoiler,
        });
      }
    }

    const likeBase =
      felt >= 5
        ? 0.95
        : felt >= 4.5
          ? 0.9
          : felt >= 4
            ? 0.75
            : felt >= 3.5
              ? 0.36
              : 0.05;
    if (
      random.chance(
        clamp(likeBase * (0.4 + p.likeShare) * (engaged ? 1.3 : 0.5), 0, 0.97),
      )
    ) {
      state.liked = true;
      const at = Math.min(until, anchor + random.exp(0.8) * DAY);
      state.likedAt = at;
      emit("account_series_likes", {
        account_id: p.id,
        created_at: iso(at),
        payload: payloadOf(show),
        tmdb_id: show.id,
        updated_at: iso(at),
        ...snap(show),
      });
      activity("SERIES_LIKED_ADDED", `series-like:${show.id}`, at, {
        payload: named(show),
      });
    }
  }

  const liked = [...shows.values()].filter((state) => state.liked);
  if (liked.length >= 3 && random.chance(p.kind === "lurker" ? 0.25 : 0.62)) {
    const favourites = random
      .weighted(
        liked,
        (state) => Math.pow(state.felt, 4) * (1 + state.show.fame),
        Math.min(5, liked.length) - (random.chance(0.3) ? 1 : 0),
      )
      .sort((a, b) => b.felt - a.felt);
    const last = Math.max(...favourites.map((state) => state.likedAt));
    favourites.forEach((state, position) => {
      emit("account_series_favorites", {
        account_id: p.id,
        created_at: iso(Math.min(until, last + random.exp(5) * DAY)),
        position: position + 1,
        tmdb_id: state.show.id,
      });
    });
    scope.seriesFavourites = favourites.map((state) => state.show);
  } else {
    scope.seriesFavourites = liked
      .sort((a, b) => b.felt - a.felt)
      .slice(0, 1)
      .map((state) => state.show);
  }

  const seen = new Set(picked.map((show) => show.id));
  const size = clamp(
    Math.round(random.lognormal(Math.max(3, picked.length * 0.45), 0.4)),
    1,
    220,
  );
  const wishes = random.weighted(
    series,
    (show) => weights[show.idx] * (show.plan.airing ? 1.5 : 1),
    size,
    seen,
  );
  p.seriesWishes = wishes;
  for (const show of wishes) {
    const at = rhythm.sample(
      Math.max(p.joinedAt, Math.min(show.releasedMs - 30 * DAY, until - DAY)),
      until,
    );
    emit("account_series_watchlist", {
      account_id: p.id,
      created_at: iso(at),
      payload: payloadOf(show),
      tmdb_id: show.id,
      updated_at: iso(at),
      ...snap(show),
    });
    activity("SERIES_WATCHLIST_ADDED", `series-watchlist:${show.id}`, at, {
      payload: named(show),
    });
  }
}
