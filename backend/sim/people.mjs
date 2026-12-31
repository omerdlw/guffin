import { randomUUID } from "node:crypto";
import { LOCALES, drawIdentity, pickLocale } from "./names.mjs";
import { cumulative } from "./random.mjs";
import { ARCHETYPES, ARCHETYPE_KEYS, drawTaste } from "./taste.mjs";
import { drawJoin } from "./time.mjs";
import { DAY, TASTE_GENRES } from "./world.mjs";

export const EMAIL_DOMAIN = "guffin.test";
const FACETS = [
  "anime",
  "classic",
  "documentary",
  "family",
  "indian",
  "korean",
  "retro",
  "turkish",
  "world",
];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function tasteVector(taste) {
  const values = [
    ...TASTE_GENRES.map((id) => Math.log(taste.genre[id])),
    ...FACETS.map((key) => Math.log(taste.facet[key]) * 0.8),
    (taste.tvLean - 0.5) * 2,
    (taste.mainstream - 0.9) * 2,
  ];
  const norm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0)) || 1;
  return Float64Array.from(values, (v) => v / norm);
}

export function drawPeople({ random, clock, count, taken: reserved = [] }) {
  const taken = new Set(reserved);
  const people = [];
  for (let index = 0; index < count; index += 1) {
    const locale = pickLocale(random);
    const kind = random.weightedOne(
      ARCHETYPE_KEYS,
      (key) => ARCHETYPES[key].share,
    );
    const arch = ARCHETYPES[kind];
    const identity = drawIdentity(random, locale, taken);
    const joinedAt = drawJoin(random, clock);
    const churned = random.chance(
      arch.churn * (0.4 + clock.mass(joinedAt, clock.now) * 1.2),
    );
    const activeUntil = churned
      ? Math.min(
          clock.now,
          joinedAt + Math.max(60, random.lognormal(300, 0.7)) * DAY,
        )
      : clock.now;
    const mass = clock.mass(joinedAt, activeUntil);
    const taste = drawTaste(random, { kind, locale });
    const writer = clamp(
      arch.write * Math.exp(random.normal(0, 0.7)),
      0.01,
      0.92,
    );
    const person = {
      activeUntil,
      arch,
      churned,
      cinephile: kind === "cinephile" || kind === "power",
      email: `${identity.username}@${EMAIL_DOMAIN}`,
      id: randomUUID(),
      index,
      isPrivate: random.chance(0.06),
      joinedAt,
      kind,
      language: LOCALES[locale].language,
      likeShare: clamp(random.between(0.25, 0.75), 0.05, 0.95),
      locale,
      mass,
      rateShare: clamp(arch.rate + random.normal(0, 0.1), 0.05, 0.99),
      reactivity: arch.react * Math.exp(random.normal(0, 0.5)),
      replier: clamp(random.lognormal(0.25, 0.9), 0.01, 3),
      rewatchShare: arch.rewatch * random.between(0.4, 1.6),
      scale: Math.pow(mass, 0.62),
      style: random.weightedOne(
        ["plain", "plain", "plain", "lower", "caps"],
        () => 1,
      ),
      tagger: random.chance(0.22)
        ? random.between(0.3, 0.8)
        : random.chance(0.3)
          ? random.between(0.02, 0.1)
          : 0,
      taste,
      vector: tasteVector(taste),
      verbosity: random.weightedOne(
        ["terse", "short", "medium", "long"],
        (v) => ({ terse: 0.3, short: 0.38, medium: 0.24, long: 0.08 })[v],
      ),
      writeShare: writer,
      zone: LOCALES[locale].zone,
      ...identity,
    };
    if (person.cinephile && person.verbosity === "terse" && random.chance(0.5))
      person.verbosity = "medium";
    people.push(person);
  }
  for (const person of people) {
    const pareto = Math.pow(1 - random.next(), -1 / 1.2);
    const voice =
      0.4 +
      person.writeShare * 2.2 +
      (person.verbosity === "long"
        ? 0.6
        : person.verbosity === "medium"
          ? 0.3
          : 0);
    person.fame = Math.min(
      90,
      pareto * person.arch.fame * voice * (0.35 + Math.sqrt(person.mass)),
    );
  }
  return people;
}

const similarity = (a, b) => {
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i];
  return dot;
};

export function buildGraph({ random, clock, people }) {
  const fame = cumulative(
    people.map((person) => Math.pow(person.fame, 1.05) + 0.03),
  );
  const inbound = people.map(() => []);
  const outbound = people.map(() => []);
  const edges = new Map();
  const rows = [];

  const add = (from, to, notBefore = 0) => {
    if (from === to) return false;
    const key = from.index * 10_000_000 + to.index;
    if (edges.has(key)) return false;
    const base = Math.max(from.joinedAt, to.joinedAt, notBefore) + 60_000;
    const until = Math.min(from.activeUntil, clock.now - 60_000);
    if (base >= until) return false;
    const early = random.chance(0.5);
    let at = early
      ? base + random.exp(4) * DAY
      : base + random.next() * (until - base);
    at = Math.min(at, until);
    let status = "accepted";
    let respondedAt = null;
    if (to.isPrivate) {
      if (random.chance(0.2) || to.activeUntil < at) status = "pending";
      else respondedAt = Math.min(clock.now, at + random.exp(1.2) * DAY);
    }
    const edge = { at, from, respondedAt, status, to };
    edges.set(key, edge);
    inbound[to.index].push(edge);
    outbound[from.index].push(edge);
    rows.push({
      created_at: new Date(at).toISOString(),
      follower_id: from.id,
      following_id: to.id,
      id: randomUUID(),
      responded_at:
        respondedAt === null ? null : new Date(respondedAt).toISOString(),
      status,
      updated_at: new Date(respondedAt ?? at).toISOString(),
    });
    return true;
  };

  for (const person of people) {
    const wanted = clamp(
      Math.round(
        random.lognormal(
          person.arch.follows * (0.35 + 0.65 * Math.sqrt(person.mass)),
          0.5,
        ),
      ),
      0,
      Math.min(people.length - 1, 900),
    );
    if (wanted === 0) continue;
    const pool = new Map();
    for (let i = 0; i < wanted * 6 + 20; i += 1) {
      const candidate = people[fame.draw(random)];
      if (candidate !== person) pool.set(candidate.index, candidate);
    }
    for (let i = 0; i < Math.min(60, wanted * 2); i += 1) {
      const candidate = people[random.int(0, people.length - 1)];
      if (candidate !== person) pool.set(candidate.index, candidate);
    }
    const chosen = random.weighted(
      [...pool.values()],
      (candidate) => {
        const local =
          candidate.locale === person.locale
            ? 4
            : LOCALES[candidate.locale].language ===
                LOCALES[person.locale].language
              ? 1.4
              : 1;
        return (
          Math.pow(candidate.fame + 0.05, 0.85) *
          local *
          Math.exp(2.4 * similarity(person.vector, candidate.vector))
        );
      },
      wanted,
    );
    for (const target of chosen) {
      if (!add(person, target)) continue;
      const local = target.locale === person.locale;
      const back =
        0.16 +
        (local ? 0.3 : 0) +
        Math.min(0.25, target.reactivity * 0.06) +
        Math.max(0, similarity(person.vector, target.vector)) * 0.25;
      if (
        random.chance(
          Math.min(0.85, back) * (target.fame > person.fame * 6 ? 0.35 : 1),
        )
      ) {
        add(target, person, person.joinedAt);
      }
    }
  }

  const follows = (a, b) => {
    const edge = edges.get(a.index * 10_000_000 + b.index);
    return edge?.status === "accepted" ? edge : null;
  };
  const blocked = new Set();
  const muted = new Set();
  const blocks = [];
  const mutes = [];
  for (const person of people) {
    if (person.mass < 0.02) continue;
    if (random.chance(0.012)) {
      for (let i = 0; i < random.int(1, 2); i += 1) {
        const target = people[fame.draw(random)];
        if (
          target === person ||
          edges.has(person.index * 10_000_000 + target.index) ||
          edges.has(target.index * 10_000_000 + person.index)
        )
          continue;
        const key = `${person.index}:${target.index}`;
        if (blocked.has(key) || blocked.has(`${target.index}:${person.index}`))
          continue;
        blocked.add(key);
        blocks.push({
          at:
            person.joinedAt +
            random.next() * (person.activeUntil - person.joinedAt),
          blocked: target,
          blocker: person,
        });
      }
    }
    if (random.chance(0.03) && outbound[person.index].length > 3) {
      for (const edge of random.sample(
        outbound[person.index],
        random.int(1, 2),
      )) {
        const key = `${person.index}:${edge.to.index}`;
        if (muted.has(key)) continue;
        muted.add(key);
        mutes.push({
          at:
            edge.at + random.next() * Math.max(0, person.activeUntil - edge.at),
          muted: edge.to,
          muter: person,
        });
      }
    }
  }

  return {
    blocks,
    follows,
    inbound,
    isBlocked: (a, b) =>
      blocked.has(`${a.index}:${b.index}`) ||
      blocked.has(`${b.index}:${a.index}`),
    isMuted: (muter, actor) => muted.has(`${muter.index}:${actor.index}`),
    mutes,
    outbound,
    rows,
  };
}

export function canSee(graph, viewer, owner) {
  if (viewer === owner) return true;
  if (graph.isBlocked(viewer, owner)) return false;
  return !owner.isPrivate || graph.follows(viewer, owner) !== null;
}
