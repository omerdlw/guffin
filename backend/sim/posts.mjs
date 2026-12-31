import { randomUUID } from "node:crypto";
import { clamp } from "./library.mjs";
import { canSee } from "./people.mjs";
import { ANSWERS, POSTS } from "./posts.text.mjs";
import { genreWord } from "./text.mjs";
import { DAY } from "./world.mjs";

const STILL = { height: 439, width: 780 };

const SHARES = {
  joke: 0.15,
  list: 0.05,
  picture: 0.16,
  question: 0.18,
  review: 0.1,
  thought: 0.12,
  title: 0.24,
};

const fill = (text, slots) =>
  text.replace(/\{(\w+)\}/g, (whole, name) => slots[name] ?? whole);

const byId = (list, idOf) => {
  const groups = new Map();
  for (const item of list) {
    const id = idOf(item);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  return groups;
};

export function postsPass(ctx, { emit, notes, pictures: picturesMax = 0 }) {
  const { graph, iso, now, people, random, world } = ctx;
  const counts = { likes: 0, pictures: [], posts: 0, replies: 0 };
  const reviews = byId(
    [...ctx.reviews, ...ctx.seriesReviews].filter(({ spoiler }) => !spoiler),
    ({ author }) => author.id,
  );
  const lists = byId(
    ctx.lists.filter(({ isPrivate }) => !isPrivate),
    ({ owner }) => owner.id,
  );
  const crowd = Math.pow(people.length / 3000, 0.6);
  const languageOf = (person) => (person.language === "tr" ? "tr" : "en");

  const said = new Map();
  const words = (bank, key) => {
    const recent = said.get(bank) ?? [];
    const free = bank.filter((line) => !recent.includes(line));
    const line = random.pick(free);
    recent.push(line);
    if (recent.length > bank.length * 0.7) recent.shift();
    said.set(bank, recent);
    return { key, line };
  };

  const notify = (user, actor, type, at, id, message, key, more = {}) => {
    if (user === actor) return;
    if (graph.isBlocked(user, actor) || graph.isMuted(user, actor)) return;
    notes.push(user, {
      actor: actor.id,
      at,
      key,
      list: null,
      payload: { message, subjectHref: `/post/${id}`, ...more },
      post: id,
      review: null,
      seriesReview: null,
      type,
    });
  };

  const titleOf = (person) => {
    const seen = [
      ...[...person.films.keys()].map((idx) => world.movies[idx]),
      ...[...person.shows.keys()].map((idx) => world.series[idx]),
    ];
    return seen.length ? random.pick(seen) : random.pick(world.movies);
  };

  const readersOf = (author) => {
    const pool = new Set(
      graph.inbound[author.index]
        .filter(({ status }) => status === "accepted")
        .map(({ from }) => from),
    );
    if (!author.isPrivate)
      for (let i = 0; i < 60; i += 1) pool.add(random.pick(people));
    pool.delete(author);
    return [...pool].filter((person) => canSee(graph, person, author));
  };

  const come = (pool, count, after, delay) => {
    if (count <= 0) return [];
    return random
      .weighted(
        pool,
        ({ reactivity }) => reactivity,
        Math.min(pool.length, count),
      )
      .map((person) => ({
        at: Math.max(after, person.joinedAt) + random.exp(delay) * DAY,
        person,
      }))
      .filter(({ at, person }) => at < Math.min(now, person.activeUntil))
      .sort((a, b) => a.at - b.at);
  };

  const write = (post) => {
    emit("posts", {
      account_id: post.author.id,
      content: post.content,
      created_at: iso(post.at),
      deleted_at: null,
      edited_at: null,
      id: post.id,
      is_spoiler: false,
      likes_count: post.likes,
      list_id: post.list ?? null,
      parent_id: post.parent?.id ?? null,
      replies_count: post.replies,
      review_id: post.review ?? null,
      root_id: post.root?.id ?? null,
      series_review_id: post.seriesReview ?? null,
    });
  };

  const like = (post, pool, expected) => {
    const count = clamp(Math.round(random.lognormal(expected, 0.8)), 0, 400);
    const fans = come(pool, count, post.at, 0.5);
    post.likes = fans.length;
    counts.likes += fans.length;
    for (const { at, person } of fans)
      emit("post_likes", {
        account_id: person.id,
        created_at: iso(at),
        post_id: post.id,
      });
    const last = fans.findLast(
      ({ person }) =>
        !graph.isBlocked(post.author, person) &&
        !graph.isMuted(post.author, person),
    );
    if (last)
      notify(
        post.author,
        last.person,
        "POST_LIKE",
        last.at,
        post.id,
        "Liked your post",
        `post-like:${post.id}`,
        { count: fans.length },
      );
  };

  const answer = (parent, root, person, at, language, kind) => {
    const { line } = words(ANSWERS[language][kind], kind);
    const reply = {
      at,
      author: person,
      content: fill(line, { pick: titleOf(person).title }),
      id: randomUUID(),
      likes: 0,
      parent,
      replies: 0,
      root,
    };
    parent.replies += 1;
    counts.replies += 1;
    notify(
      parent.author,
      person,
      "POST_REPLY",
      at,
      reply.id,
      "Replied to your post",
      `post-reply:${reply.id}`,
    );
    return reply;
  };

  const drafts = [];
  const voices = people.filter(
    ({ activeUntil }) => activeUntil > now - 90 * DAY,
  );
  const total = Math.round(people.length * 2.2);
  for (let i = 0; i < total; i += 1) {
    const at = now - 90_000 - random.exp(22) * DAY;
    const author = random.weightedOne(
      voices,
      ({ reactivity, writeShare }) => 0.05 + reactivity * (0.2 + writeShare),
    );
    if (at < author.joinedAt || at > author.activeUntil) continue;
    drafts.push({ at, author });
  }
  drafts.sort((a, b) => a.at - b.at);
  const lateFrom = Math.max(0, drafts.length - picturesMax * 8);

  drafts.forEach(({ at, author }, index) => {
    const language = languageOf(author);
    const canShow = index >= lateFrom && counts.pictures.length < picturesMax;
    let kind = random.weightedOne(Object.keys(SHARES), (key) => SHARES[key]);
    const review = reviews
      .get(author.id)
      ?.findLast(({ createdAt }) => createdAt < at);
    const list = lists
      .get(author.id)
      ?.findLast(({ createdAt }) => createdAt < at);
    if (kind === "review" && !review) kind = "title";
    if (kind === "list" && !list) kind = "question";
    let title =
      kind === "review" ? (review.show ?? review.film) : titleOf(author);
    if (kind === "picture" && !(canShow && title.backdrop)) kind = "joke";

    const { line } = words(POSTS[language][kind], kind);
    const about =
      line.includes("{title}") || kind === "picture" || kind === "review";
    if (!about) title = null;
    const talks = ["question", "thought", "title"].includes(kind);
    const more =
      talks && !line.endsWith("?") && random.chance(0.15)
        ? ` ${random.pick(POSTS[language].more)}`
        : "";
    const stop = more && !/[.!?]$/.test(line) ? "." : "";
    const post = {
      at,
      author,
      content:
        fill(line, {
          genre: genreWord(language, random.pick(author.taste.loves)),
          title: title?.title,
        }) +
        stop +
        more,
      id: randomUUID(),
      likes: 0,
      list: kind === "list" ? list.id : null,
      replies: 0,
      review: kind === "review" && review.film ? review.id : null,
      seriesReview: kind === "review" && review.show ? review.id : null,
    };
    counts.posts += 1;

    if (title)
      emit("post_tags", {
        image_path: title.poster,
        kind: title.kind,
        name: title.title,
        position: 1,
        post_id: post.id,
        tmdb_id: title.id,
      });
    if (kind === "picture") {
      const id = randomUUID();
      const key = `post/${author.id}/${id}.webp`;
      emit("post_media", {
        account_id: author.id,
        alt: `A still from ${title.title}`,
        created_at: iso(at),
        id,
        key,
        position: 1,
        post_id: post.id,
        ...STILL,
      });
      counts.pictures.push({ key, path: title.backdrop, ...STILL });
    }

    const pool = readersOf(author);
    const draw =
      (0.6 + 3 * Math.pow(author.fame, 0.5)) *
      (kind === "picture" || kind === "joke" ? 1.6 : 1) *
      crowd;
    like(post, pool, draw);

    const answers = random.poisson(
      Math.min(12, draw * (kind === "question" ? 0.6 : 0.2)),
    );
    const speakers = pool.filter(
      (person) => language === "en" || languageOf(person) === "tr",
    );
    const talk = [];
    for (const { at: when, person } of come(speakers, answers, at, 0.3)) {
      const reply = answer(post, post, person, when, language, kind);
      talk.push(reply);
      if (!random.chance(0.3) || !canSee(graph, author, person)) continue;
      const back = when + random.exp(0.08) * DAY;
      if (back >= Math.min(now, author.activeUntil)) continue;
      talk.push(answer(reply, post, author, back, language, "back"));
    }
    write(post);
    for (const reply of talk) {
      if (random.chance(0.4))
        like(
          reply,
          pool.filter(
            (person) =>
              person !== reply.author && canSee(graph, person, reply.author),
          ),
          draw * 0.15,
        );
      write(reply);
    }
  });
  return counts;
}
