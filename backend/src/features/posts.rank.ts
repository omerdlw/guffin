export type Interest = "liked" | "watched" | "watchlist";

export interface Candidate {
  answerers: number;
  authorId: string;
  createdAt: string;
  followed: boolean;
  id: string;
  isNewMember: boolean;
  isSpoiler: boolean;
  likes: number;
  subjects: readonly { key: string; name: string }[];
}

export interface Taste {
  authors: ReadonlyMap<string, number>;
  titles: ReadonlyMap<string, Interest>;
}

const HOUR_MS = 3_600_000;

const ANSWER_WEIGHT = 3;

const FOLLOWED = 2;

const PER_CONTACT = 0.5;

const CONTACT_MAX = 2;

const NEWCOMER = 1;

const INTEREST: Record<Interest, number> = {
  liked: 1.5,
  watched: 1,
  watchlist: 1,
};

const FRESH_HOURS = 12;

const SINKING = 1.5;

const REPEATED = 0.6;

function tasteOf({ isSpoiler, subjects }: Candidate, taste: Taste): number {
  const found = subjects.flatMap(({ key }) => taste.titles.get(key) ?? []);
  if (isSpoiler && found.includes("watchlist")) return 0;
  return Math.max(0, ...found.map((interest) => INTEREST[interest]));
}

export function scoreOf(post: Candidate, taste: Taste, now: number): number {
  const interest = Math.log2(1 + post.likes + ANSWER_WEIGHT * post.answerers);
  const contact = PER_CONTACT * (taste.authors.get(post.authorId) ?? 0);
  const closeness =
    (post.followed ? FOLLOWED : 0) + Math.min(CONTACT_MAX, contact);
  const worth =
    1 +
    interest +
    closeness +
    tasteOf(post, taste) +
    (post.isNewMember ? NEWCOMER : 0);
  const hours = Math.max(0, now - Date.parse(post.createdAt)) / HOUR_MS;
  return worth * (1 + hours / FRESH_HOURS) ** -SINKING;
}

export function rankPosts(
  posts: readonly Candidate[],
  taste: Taste,
  now: number,
): string[] {
  const left = posts
    .map((post) => ({
      at: Date.parse(post.createdAt),
      post,
      score: scoreOf(post, taste, now),
    }))
    .sort(
      (a, b) =>
        b.score - a.score || b.at - a.at || (a.post.id < b.post.id ? -1 : 1),
    );
  const taken = new Map<string, number>();
  const order: string[] = [];
  let last: string | null = null;
  while (left.length > 0) {
    let best = -1;
    let bestScore = -1;
    left.forEach(({ post, score }, index) => {
      if (post.authorId === last) return;
      const worth = score * REPEATED ** (taken.get(post.authorId) ?? 0);
      if (worth <= bestScore) return;
      best = index;
      bestScore = worth;
    });
    const [{ post }] = left.splice(Math.max(0, best), 1) as [
      (typeof left)[number],
    ];
    order.push(post.id);
    taken.set(post.authorId, (taken.get(post.authorId) ?? 0) + 1);
    last = post.authorId;
  }
  return order;
}

const REASONS: [Interest, (name: string) => string][] = [
  ["liked", (name) => `Because you liked ${name}`],
  ["watched", (name) => `Because you watched ${name}`],
  ["watchlist", (name) => `${name} is on your watchlist`],
];

export function reasonOf(
  { followed, subjects }: Pick<Candidate, "followed" | "subjects">,
  titles: Taste["titles"],
): string | null {
  if (followed) return null;
  for (const [interest, say] of REASONS) {
    const subject = subjects.find(({ key }) => titles.get(key) === interest);
    if (subject) return say(subject.name);
  }
  return null;
}
