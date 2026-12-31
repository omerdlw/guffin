import { randomUUID } from "node:crypto";
import { clamp, friendsOf } from "./library.mjs";
import { canSee } from "./people.mjs";
import { commentText, replyText } from "./text.mjs";
import { DAY, HOUR } from "./world.mjs";

export function createNotes() {
  const byUser = new Map();
  return {
    byUser,
    push(user, note) {
      let list = byUser.get(user.index);
      if (!list) byUser.set(user.index, (list = []));
      list.push(note);
    },
  };
}

export function socialPass(ctx, { emit, notes, settings }) {
  const { random, world, people, graph, iso, now } = ctx;
  const filmWatchers = world.movies.map(() => []);
  const seriesWatchers = world.series.map(() => []);
  for (const person of people) {
    for (const idx of person.films.keys()) filmWatchers[idx].push(person);
    for (const idx of person.shows.keys()) seriesWatchers[idx].push(person);
  }

  const notify = (user, actor, type, at, payload, key, extra = {}) => {
    if (!user || user === actor) return;
    if (actor && (graph.isBlocked(user, actor) || graph.isMuted(user, actor)))
      return;
    notes.push(user, {
      actor: actor?.id ?? null,
      at,
      key,
      list: extra.list ?? null,
      payload,
      review: extra.review ?? null,
      seriesReview: extra.seriesReview ?? null,
      type,
    });
  };
  const activity = (who, type, key, at, fields) =>
    emit("account_activity", {
      account_id: who.id,
      created_at: iso(at),
      dedupe_key: key,
      id: randomUUID(),
      list_id: fields.list ?? null,
      payload: fields.payload ?? {},
      review_id: fields.review ?? null,
      target_account_id: fields.target ?? null,
      tmdb_id: fields.tmdb ?? null,
      type,
    });

  const matured = (createdAt) =>
    0.2 + 0.8 * (1 - Math.exp(-((now - createdAt) / DAY) / 30));
  const crowd = Math.pow(people.length / 3000, 0.75);

  function audience(
    author,
    createdAt,
    { watchers, stateOf, felt, language, count, meanDelay },
  ) {
    if (count <= 0) return [];
    const pool = new Map();
    for (const edge of graph.inbound[author.index])
      if (edge.status === "accepted") pool.set(edge.from.index, edge.from);
    if (!author.isPrivate) {
      const sampled =
        watchers.length > 160
          ? Array.from(
              { length: 160 },
              () => watchers[random.int(0, watchers.length - 1)],
            )
          : watchers;
      for (const person of sampled) pool.set(person.index, person);
      for (let i = 0; i < 20; i += 1) {
        const person = people[random.int(0, people.length - 1)];
        pool.set(person.index, person);
      }
    }
    pool.delete(author.index);
    const ranked = random.weighted(
      [...pool.values()],
      (person) => {
        if (!canSee(graph, person, author)) return 0;
        if (person.activeUntil < createdAt) return 0;
        const follower = graph.follows(person, author) ? 4 : 1;
        const state = stateOf(person);
        const seen = state
          ? 2.5 * Math.exp(-Math.abs(state.felt - felt) * 0.8)
          : 0.35;
        const tongue = language === "tr" && person.language !== "tr" ? 0.12 : 1;
        const local = person.locale === author.locale ? 1.4 : 1;
        return person.reactivity * follower * seen * tongue * local;
      },
      Math.min(pool.size, count * 2),
    );
    const chosen = [];
    for (const person of ranked) {
      if (chosen.length >= count) break;
      const at =
        Math.max(createdAt, person.joinedAt) + random.exp(meanDelay) * DAY;
      if (at > Math.min(person.activeUntil, now)) continue;
      chosen.push({ at, person });
    }
    return chosen;
  }

  const replyCounts = { replies: 0, mentions: 0 };
  for (const review of [...ctx.reviews, ...ctx.seriesReviews]) {
    const { author } = review;
    const isSeries = Boolean(review.show);
    const title = isSeries ? review.show : review.film;
    const page = `/${isSeries ? "series" : "movie"}/${title.id}`;
    const reference = isSeries
      ? { seriesReview: review.id }
      : { review: review.id };
    const watchers = (isSeries ? seriesWatchers : filmWatchers)[title.idx];
    const stateOf = (person) =>
      (isSeries ? person.shows : person.films).get(title.idx);
    const expected =
      (isSeries ? 1.45 : 1) *
      (0.2 + 1.2 * Math.pow(author.fame, 0.6)) *
      review.quality *
      (0.5 + 1.5 * title.fame) *
      (review.spoiler ? 0.75 : 1) *
      matured(review.createdAt) *
      crowd;
    const count = clamp(Math.round(random.lognormal(expected, 0.55)), 0, 2500);
    const fans = audience(author, review.createdAt, {
      count,
      felt: review.felt,
      language: review.language,
      meanDelay: 1.3,
      stateOf,
      watchers,
    });
    review.likes = fans.length;
    for (const { at, person } of fans) {
      const key = isSeries
        ? `series-review-like:${author.id}:${title.id}:${person.id}`
        : `review-like:${review.id}:${person.id}`;
      const payload = { poster_path: title.poster, title: title.title };
      if (isSeries) {
        emit("account_series_review_likes", {
          account_id: person.id,
          author_id: author.id,
          created_at: iso(at),
          tmdb_id: title.id,
        });
        activity(person, "SERIES_REVIEW_LIKED", key, at, {
          payload: { ...payload, series_id: title.id },
          target: author.id,
        });
      } else {
        emit("review_likes", {
          account_id: person.id,
          created_at: iso(at),
          review_id: review.id,
        });
        activity(person, "REVIEW_LIKED", key, at, {
          payload,
          review: review.id,
          target: author.id,
          tmdb: title.id,
        });
      }
      notify(
        author,
        person,
        "REVIEW_LIKE",
        at,
        {
          message: "Liked your review",
          reviewId: review.id,
          subjectHref: page,
          subjectTitle: title.title,
        },
        key,
        reference,
      );
    }

    const reviewHref = `${page}?review=${author.username}`;
    for (const target of review.mentions ?? []) {
      if (target === author || !canSee(graph, target, author)) continue;
      notify(
        target,
        author,
        "MENTION",
        review.createdAt,
        {
          message: "Mentioned you",
          replyId: null,
          reviewId: review.id,
          subjectHref: reviewHref,
          subjectTitle: title.title,
        },
        `mention:review:${review.id}:${target.id}`,
        reference,
      );
      replyCounts.mentions += 1;
    }

    const replies = random.poisson(
      Math.min(
        25,
        0.04 + fans.length * 0.11 + (review.length > 400 ? 0.15 : 0),
      ),
    );
    if (replies === 0) continue;
    const repliers = audience(author, review.createdAt, {
      count: replies,
      felt: review.felt,
      language: review.language,
      meanDelay: 0.9,
      stateOf,
      watchers,
    }).sort((a, b) => a.at - b.at);
    const thread = [];
    for (const { at: drawn, person } of repliers) {
      const at = Math.max(
        drawn,
        (thread.at(-1)?.at ?? review.createdAt) + random.exp(2) * HOUR,
      );
      if (at > Math.min(now, person.activeUntil)) continue;
      const state = stateOf(person);
      const language =
        review.language === "tr" && person.language === "tr" ? "tr" : "en";
      let kind;
      let mention = null;
      const question = thread.find(
        (reply) =>
          reply.kind === "question" &&
          reply.person !== person &&
          !reply.answered,
      );
      if (state && question && random.chance(0.6)) {
        kind = "answer";
        mention = question.person;
        question.answered = true;
      } else if (state) {
        const diff = state.felt - review.felt;
        if (Math.abs(diff) <= 1)
          kind =
            review.felt <= 2.5
              ? "agreeLow"
              : random.chance(0.15)
                ? "joke"
                : "agree";
        else if (diff > 0) kind = "disagree";
        else kind = "disagreeLow";
      } else {
        const friends = friendsOf(ctx, person).filter(
          (friend) => !stateOf(friend) && canSee(graph, friend, author),
        );
        if (friends.length > 0 && random.chance(0.45)) {
          kind = "friend";
          mention = random.pick(friends);
        } else kind = random.chance(0.6) ? "question" : "joke";
      }
      const content = replyText(random, {
        friend: mention?.username,
        kind,
        language,
        name: mention?.username,
      });
      const id = randomUUID();
      const edited = random.chance(0.04);
      emit("review_replies", {
        account_id: person.id,
        content,
        created_at: iso(at),
        edited_at: edited
          ? iso(Math.min(now, at + random.exp(0.5) * DAY))
          : null,
        id,
        review_id: isSeries ? null : review.id,
        series_review_id: isSeries ? review.id : null,
      });
      thread.push({ at, kind, person });
      replyCounts.replies += 1;
      notify(
        author,
        person,
        "REVIEW_REPLY",
        at,
        {
          message: "Replied to your review",
          replyId: id,
          reviewId: review.id,
          subjectHref: `${reviewHref}&reply=${id}`,
          subjectTitle: title.title,
        },
        `review-reply:${id}`,
        reference,
      );
      if (
        mention &&
        mention !== author &&
        mention !== person &&
        canSee(graph, mention, author)
      ) {
        notify(
          mention,
          person,
          "MENTION",
          at,
          {
            message: "Mentioned you",
            replyId: id,
            reviewId: review.id,
            subjectHref: `${reviewHref}&reply=${id}`,
            subjectTitle: title.title,
          },
          `mention:reply:${id}:${mention.id}`,
          reference,
        );
        replyCounts.mentions += 1;
      }
    }
  }

  for (const list of ctx.lists) {
    if (list.isPrivate) continue;
    const { owner } = list;
    const expected =
      (0.25 + 1.4 * Math.pow(owner.fame, 0.6)) *
      list.quality *
      matured(list.createdAt) *
      crowd;
    const count = clamp(Math.round(random.lognormal(expected, 0.6)), 0, 2000);
    const sample = list.items.slice(0, 30);
    const overlap = (person) => {
      const index = list.kind === "series" ? person.shows : person.films;
      let hits = 0;
      for (const title of sample) if (index.has(title.idx)) hits += 1;
      return hits / sample.length;
    };
    const watchers =
      list.kind === "series"
        ? seriesWatchers[sample[0].idx]
        : filmWatchers[sample[0].idx];
    const fans = audience(owner, list.createdAt, {
      count,
      felt: 4,
      language: list.language,
      meanDelay: 2.5,
      stateOf: (person) => (overlap(person) > 0.2 ? { felt: 4 } : null),
      watchers,
    });
    const href = `/account/${owner.id}/lists/${list.slug}`;
    for (const { at, person } of fans) {
      const key = `list-like:${list.id}:${person.id}`;
      emit("list_likes", {
        account_id: person.id,
        created_at: iso(at),
        list_id: list.id,
      });
      activity(person, "LIST_LIKED", key, at, {
        list: list.id,
        payload: {
          poster_path: list.poster,
          slug: list.slug,
          title: list.title,
        },
        target: owner.id,
      });
      notify(
        owner,
        person,
        "LIST_LIKE",
        at,
        {
          listId: list.id,
          message: "Liked your list",
          subjectHref: href,
          subjectTitle: list.title,
        },
        key,
        { list: list.id },
      );
      if (!random.chance(0.14)) continue;
      const when = at + random.exp(0.4) * DAY;
      if (when > Math.min(now, person.activeUntil)) continue;
      const id = randomUUID();
      const pick =
        list.items[Math.floor(random.next() * Math.min(list.items.length, 8))];
      const language =
        list.language === "tr" && person.language === "tr" ? "tr" : "en";
      emit("reviews", {
        account_id: person.id,
        backdrop_path: null,
        content: commentText(random, { language, title: pick.title }),
        created_at: iso(when),
        id,
        is_spoiler: false,
        likes_count: 0,
        list_id: list.id,
        poster_path: null,
        rating: null,
        release_date: null,
        title: null,
        tmdb_id: null,
        updated_at: iso(when),
      });
      activity(person, "LIST_COMMENTED", `review:${id}`, when, {
        list: list.id,
        payload: { rating: null, slug: list.slug, title: list.title },
        review: id,
        target: owner.id,
      });
      notify(
        owner,
        person,
        "LIST_COMMENT",
        when,
        {
          listId: list.id,
          message: "Commented on your list",
          reviewId: id,
          subjectHref: href,
          subjectTitle: list.title,
        },
        `list-comment:${id}`,
        { list: list.id, review: id },
      );
    }
  }

  for (const person of people) {
    for (const edge of graph.inbound[person.index]) {
      if (edge.status === "pending") {
        notify(
          person,
          edge.from,
          "FOLLOW_REQUEST",
          edge.at,
          { status: "pending" },
          `follow-request:${edge.from.id}`,
        );
      } else if (edge.respondedAt === null) {
        notify(
          person,
          edge.from,
          "NEW_FOLLOWER",
          edge.at,
          { status: "accepted" },
          `new-follower:${edge.from.id}`,
        );
      }
    }
    for (const edge of graph.outbound[person.index]) {
      if (edge.status === "accepted" && edge.respondedAt !== null) {
        notify(
          person,
          edge.to,
          "FOLLOW_ACCEPTED",
          edge.respondedAt,
          { status: "accepted" },
          `follow-accepted:${edge.to.id}`,
        );
      }
    }
  }

  alerts(ctx, { emit, notify, settings });
  return replyCounts;
}

function alerts(ctx, { emit, notify, settings }) {
  const { world, people, now } = ctx;
  const horizon = now - 75 * DAY;
  const followers = world.series.map(() => []);
  for (const person of people) {
    if (settings.get(person.index)?.episode_alerts === false) continue;
    for (const [idx, state] of person.shows)
      followers[idx].push({ person, since: state.startedAt });
    for (const show of person.seriesWishes ?? [])
      followers[show.idx].push({ person, since: person.joinedAt });
  }
  for (const show of world.series) {
    const { episodes } = show.plan;
    const last = episodes.at(-1);
    if (!last) continue;
    if (show.plan.airing || last.at > now - 400 * DAY) {
      emit("series_airing", {
        checked_at: new Date(now - ctx.random.next() * 6 * HOUR).toISOString(),
        last_air_date: new Date(last.at).toISOString().slice(0, 10),
        last_episode: last.episode,
        last_season: last.season,
        tmdb_id: show.id,
      });
    }
    const drops = new Map();
    for (const episode of episodes) {
      if (episode.at < horizon) continue;
      const day = new Date(episode.at).toISOString().slice(0, 10);
      drops.set(day, episode);
    }
    for (const episode of drops.values()) {
      const message =
        episode.episode === 1
          ? `Season ${episode.season} has started`
          : `Season ${episode.season}, episode ${episode.episode} is out`;
      const at = episode.at + 3 * HOUR;
      if (at > now) continue;
      for (const { person, since } of followers[show.idx]) {
        if (since > at || person.activeUntil < at - 30 * DAY) continue;
        notify(
          person,
          null,
          "NEW_EPISODE",
          at,
          {
            message,
            posterPath: show.poster,
            subjectHref: `/series/${show.id}`,
            title: show.title,
          },
          `episode:${show.id}:${episode.season}:${episode.episode}`,
        );
      }
    }
  }
  for (const person of people) {
    if (settings.get(person.index)?.release_alerts === false) continue;
    for (const wish of person.movieWishes ?? []) {
      const at = wish.film.releasedMs + 7 * HOUR;
      if (at < horizon || at > now || wish.at > at) continue;
      notify(
        person,
        null,
        "RELEASE",
        at,
        {
          message: "Out today, from your watchlist",
          posterPath: wish.film.poster,
          subjectHref: `/movie/${wish.film.id}`,
          title: wish.film.title,
        },
        `release:movie:${wish.film.id}`,
      );
    }
  }
}

export function flushNotes(ctx, { emit, notes }) {
  const { random, people, iso, now } = ctx;
  let written = 0;
  for (const [index, list] of notes.byUser) {
    const user = people[index];
    const seen = new Set();
    list.sort((a, b) => b.at - a.at);
    for (const note of list) {
      if (seen.has(note.key)) continue;
      seen.add(note.key);
      const old = note.at < now - 2 * DAY;
      const read =
        old && random.chance(user.activeUntil < now - 7 * DAY ? 0.4 : 0.88);
      const follow =
        note.type === "FOLLOW_REQUEST" || note.type === "FOLLOW_ACCEPTED";
      if (read && note.at < now - 90 * DAY && !follow) continue;
      emit("notifications", {
        actor_id: note.actor,
        created_at: iso(note.at),
        dedupe_key: note.key,
        id: randomUUID(),
        list_id: note.list,
        payload: note.payload,
        post_id: note.post ?? null,
        read,
        read_at: read
          ? iso(Math.min(now, note.at + random.next() * 36 * HOUR))
          : null,
        review_id: note.review,
        series_review_id: note.seriesReview,
        type: note.type,
        user_id: user.id,
      });
      written += 1;
    }
  }
  return written;
}
