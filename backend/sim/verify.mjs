import { existsSync } from "node:fs";
import { openPool } from "./db.mjs";

if (existsSync(".env")) process.loadEnvFile(".env");
const { pool, host, database } = await openPool(process.env.DATABASE_URL, {
  bulk: false,
  max: 2,
});
const q = async (text, values) => (await pool.query(text, values)).rows;
const count = async (text) => Number(Object.values((await q(text))[0])[0]);
let failures = 0;
const check = (name, bad, detail = "") => {
  if (bad > 0) failures += 1;
  console.log(
    `${bad > 0 ? "FAIL" : "ok  "} ${name}${bad > 0 ? `  (${bad}${detail ? `, ${detail}` : ""})` : ""}`,
  );
};

console.log(`${host}/${database}\n`);

const keys = await q(`
  select c.conname, c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent,
         array(select a.attname from unnest(c.conkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n order by k.i)::text[] as child_cols,
         array(select a.attname from unnest(c.confkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.n order by k.i)::text[] as parent_cols
  from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace`);
for (const key of keys) {
  const join = key.child_cols
    .map((col, i) => `p."${key.parent_cols[i]}" = c."${col}"`)
    .join(" and ");
  const present = key.child_cols
    .map((col) => `c."${col}" is not null`)
    .join(" and ");
  check(
    `foreign key ${key.conname}`,
    await count(
      `select count(*) from ${key.child} c where ${present} and not exists (select 1 from ${key.parent} p where ${join})`,
    ),
  );
}

const rules = [
  [
    "account_series_reviews.likes_count matches its likes",
    "select count(*) from account_series_reviews r where r.likes_count <> (select count(*) from account_series_review_likes l where l.author_id = r.account_id and l.tmdb_id = r.tmdb_id)",
  ],
  [
    "reviews.likes_count matches review_likes",
    "select count(*) from reviews r where r.likes_count <> (select count(*) from review_likes l where l.review_id = r.id)",
  ],
  [
    "lists counters match their rows",
    "select count(*) from lists l where l.items_count <> (select count(*) from list_items i where i.list_id = l.id) or l.likes_count <> (select count(*) from list_likes x where x.list_id = l.id) or l.reviews_count <> (select count(*) from reviews r where r.list_id = l.id)",
  ],
  [
    "account_stats match their rows",
    "select count(*) from account_stats s where s.watched_count <> (select count(*) from account_watched w where w.account_id = s.account_id) or s.followers_count <> (select count(*) from account_follows f where f.following_id = s.account_id and f.status = 'accepted') or s.diary_count <> (select count(*) from account_diary d where d.account_id = s.account_id) or s.reviews_count <> (select count(*) from reviews r where r.account_id = s.account_id and r.tmdb_id is not null)",
  ],
  [
    "every account has stats",
    "select count(*) from accounts a where not exists (select 1 from account_stats s where s.account_id = a.id)",
  ],
  [
    "diary, likes and reviews imply a watched row",
    "select (select count(*) from account_diary d where not exists (select 1 from account_watched w where w.account_id = d.account_id and w.tmdb_id = d.tmdb_id)) + (select count(*) from account_likes d where not exists (select 1 from account_watched w where w.account_id = d.account_id and w.tmdb_id = d.tmdb_id)) + (select count(*) from reviews d where d.tmdb_id is not null and not exists (select 1 from account_watched w where w.account_id = d.account_id and w.tmdb_id = d.tmdb_id))",
  ],
  [
    "nothing watched is still on the watchlist",
    "select count(*) from account_watchlist l where exists (select 1 from account_watched w where w.account_id = l.account_id and w.tmdb_id = l.tmdb_id)",
  ],
  [
    "no started series on the series watchlist",
    "select count(*) from account_series_watchlist l where exists (select 1 from account_series s where s.account_id = l.account_id and s.tmdb_id = l.tmdb_id)",
  ],
  [
    "series diary and ratings belong to a logged series",
    "select (select count(*) from account_series_diary d where not exists (select 1 from account_series s where s.account_id = d.account_id and s.tmdb_id = d.tmdb_id)) + (select count(*) from account_series_ratings d where not exists (select 1 from account_series s where s.account_id = d.account_id and s.tmdb_id = d.tmdb_id))",
  ],
  [
    "series cursors stay within what aired",
    "select count(*) from account_series where watched_count > aired_total or (completed_at is not null and watched_count < aired_total)",
  ],
  [
    "no diary dates in the future",
    "select (select count(*) from account_diary where watched_on > current_date + 1 or watched_at > now()) + (select count(*) from account_series_diary where watched_on > current_date + 1 or watched_at > now())",
  ],
  [
    "diary rewatches come after a first watch",
    "select count(*) from account_diary d where d.is_rewatch = false and exists (select 1 from account_diary e where e.account_id = d.account_id and e.tmdb_id = d.tmdb_id and e.watched_on < d.watched_on)",
  ],
  [
    "nothing happens before an account joined",
    "select count(*) from account_activity a join accounts x on x.id = a.account_id where a.created_at < x.created_at - interval '1 minute'",
  ],
  [
    "nothing happens in the future",
    "select (select count(*) from account_activity where created_at > now()) + (select count(*) from notifications where created_at > now()) + (select count(*) from review_replies where created_at > now())",
  ],
  [
    "replies only on film and series reviews",
    "select count(*) from review_replies rr join reviews r on r.id = rr.review_id where r.tmdb_id is null",
  ],
  [
    "nobody replies to their own review",
    "select count(*) from review_replies rr join (select id, account_id, created_at, content from reviews where tmdb_id is not null union all select id, account_id, created_at, content from account_series_reviews) r on r.id = coalesce(rr.review_id, rr.series_review_id) where r.account_id = rr.account_id",
  ],
  [
    "replies come after their review",
    "select count(*) from review_replies rr join (select id, account_id, created_at, content from reviews where tmdb_id is not null union all select id, account_id, created_at, content from account_series_reviews) r on r.id = coalesce(rr.review_id, rr.series_review_id) where rr.created_at < r.created_at",
  ],
  [
    "nobody likes their own review",
    "select (select count(*) from review_likes l join reviews r on r.id = l.review_id where r.account_id = l.account_id) + (select count(*) from account_series_review_likes where author_id = account_id)",
  ],
  [
    "nobody comments on or likes their own list",
    "select (select count(*) from reviews r join lists l on l.id = r.list_id where l.account_id = r.account_id) + (select count(*) from list_likes x join lists l on l.id = x.list_id where l.account_id = x.account_id)",
  ],
  [
    "private lists have no likes or comments",
    "select count(*) from lists where is_private and (likes_count > 0 or reviews_count > 0)",
  ],
  [
    "reactions to private accounts come from accepted followers",
    "select count(*) from review_likes l join reviews r on r.id = l.review_id join accounts a on a.id = r.account_id where a.is_private and not exists (select 1 from account_follows f where f.follower_id = l.account_id and f.following_id = a.id and f.status = 'accepted')",
  ],
  [
    "no interaction across a block",
    "select count(*) from account_blocks b where exists (select 1 from account_follows f where (f.follower_id = b.blocker_id and f.following_id = b.blocked_id) or (f.follower_id = b.blocked_id and f.following_id = b.blocker_id)) or exists (select 1 from notifications n where (n.user_id = b.blocker_id and n.actor_id = b.blocked_id) or (n.user_id = b.blocked_id and n.actor_id = b.blocker_id))",
  ],
  [
    "no notification from a muted account",
    "select count(*) from account_mutes m join notifications n on n.user_id = m.muter_id and n.actor_id = m.muted_id",
  ],
  [
    "reply notifications point at a real reply",
    "select count(*) from notifications n where n.type in ('REVIEW_REPLY', 'MENTION') and n.payload->>'replyId' is not null and not exists (select 1 from review_replies r where r.id::text = n.payload->>'replyId')",
  ],
  [
    "every reply notified its review's author",
    "select count(*) from review_replies rr join (select id, account_id, created_at, content from reviews where tmdb_id is not null union all select id, account_id, created_at, content from account_series_reviews) r on r.id = coalesce(rr.review_id, rr.series_review_id) where rr.created_at > now() - interval '60 days' and not exists (select 1 from notifications n where n.user_id = r.account_id and n.dedupe_key = 'review-reply:' || rr.id) and not exists (select 1 from account_mutes m where m.muter_id = r.account_id and m.muted_id = rr.account_id)",
  ],
  [
    "mentions name the person they notify",
    "select count(*) from notifications n join accounts a on a.id = n.user_id where n.type = 'MENTION' and not exists (select 1 from review_replies rr where rr.id::text = n.payload->>'replyId' and rr.content ilike '%@' || a.username || '%') and not exists (select 1 from (select id, content from reviews union all select id, content from account_series_reviews) r where r.id = coalesce(n.review_id, n.series_review_id) and n.payload->>'replyId' is null and r.content ilike '%@' || a.username || '%')",
  ],
  [
    "posts count their answers and likes",
    "select count(*) from posts p where p.replies_count <> (select count(*) from posts r where r.parent_id = p.id) or p.likes_count <> (select count(*) from post_likes l where l.post_id = p.id)",
  ],
  [
    "answers come after what they answer, in the same talk",
    "select count(*) from posts r join posts p on p.id = r.parent_id where r.created_at < p.created_at or r.root_id <> coalesce(p.root_id, p.id)",
  ],
  [
    "nobody likes their own post",
    "select count(*) from post_likes l join posts p on p.id = l.post_id where p.account_id = l.account_id",
  ],
  [
    "posts share only what is the author's own",
    "select count(*) from posts p where (p.review_id is not null and not exists (select 1 from reviews r where r.id = p.review_id and r.account_id = p.account_id)) or (p.series_review_id is not null and not exists (select 1 from account_series_reviews r where r.id = p.series_review_id and r.account_id = p.account_id)) or (p.list_id is not null and not exists (select 1 from lists l where l.id = p.list_id and l.account_id = p.account_id and not l.is_private))",
  ],
  [
    "film favourites are liked films",
    "select count(*) from account_favorites f where not exists (select 1 from account_likes l where l.account_id = f.account_id and l.tmdb_id = f.tmdb_id)",
  ],
  [
    "every activity type is one the feed knows",
    "select count(*) from account_activity where type not in ('WATCHED_ADDED','WATCHLIST_ADDED','LIKED_ADDED','WATCH_DIARY_LOGGED','WATCH_DIARY_REWATCHED','REVIEW_PUBLISHED','RATING_LOGGED','REVIEW_LIKED','LIST_CREATED','LIST_LIKED','LIST_COMMENTED','SERIES_DIARY_LOGGED','SERIES_DIARY_REWATCHED','SERIES_COMPLETED','SERIES_LIKED_ADDED','SERIES_WATCHLIST_ADDED','SERIES_REVIEW_PUBLISHED','SERIES_REVIEW_LIKED','SERIES_RATING_LOGGED','SERIES_SEASON_RATED')",
  ],
  [
    "review activity matches its review",
    "select count(*) from account_activity a where a.type in ('REVIEW_PUBLISHED','RATING_LOGGED') and not exists (select 1 from reviews r where r.id = a.review_id and r.account_id = a.account_id)",
  ],
  [
    "no list activity for private lists",
    "select count(*) from account_activity a join lists l on l.id = a.list_id where l.is_private",
  ],
  [
    "film stats are complete",
    "select count(*) from (select tmdb_id, count(*) n from account_watched group by 1) w left join film_stats s using (tmdb_id) where s.watched_count is distinct from w.n",
  ],
];
for (const [name, sql] of rules) check(name, await count(sql));

const pulse = await q(
  "select media, jsonb_typeof(data) as kind, (select count(*) from jsonb_object_keys(data)) as parts from home_pulse order by media",
);
check("home pulse built for films and series", 2 - pulse.length);
check(
  "taste neighbours built",
  (await count("select count(*) from taste_neighbors")) > 0 ? 0 : 1,
);

const share = await q(`
  with movie as (
    select tmdb_id, count(*) n from account_watched group by 1 order by 2 desc limit 50
  ), series as (
    select tmdb_id, count(*) n from account_series group by 1 order by 2 desc limit 50
  )
  select
    (select round(avg(n)) from movie) as movie_watchers,
    (select round(avg(n)) from series) as series_watchers,
    (select count(*) from reviews where tmdb_id is not null and content <> '') as movie_reviews,
    (select count(*) from account_series_reviews where content <> '') as series_reviews,
    (select count(*) from account_likes) as movie_likes,
    (select count(*) from account_series_likes) as series_likes,
    (select count(*) from lists where kind = 'movie') as movie_lists,
    (select count(*) from lists where kind = 'series') as series_lists,
    (select count(*) from review_likes) as movie_review_likes,
    (select count(*) from account_series_review_likes) as series_review_likes,
    (select round(avg(rating), 2) from reviews where rating is not null) as movie_rating,
    (select round(avg(rating), 2) from account_series_reviews where rating is not null) as series_rating`);
const s = share[0];
console.log("\nfilms vs series");
console.log(
  `  avg watchers, top 50 titles  ${s.movie_watchers} / ${s.series_watchers}`,
);
console.log(
  `  written reviews              ${s.movie_reviews} / ${s.series_reviews}`,
);
console.log(
  `  likes                        ${s.movie_likes} / ${s.series_likes}`,
);
console.log(
  `  lists                        ${s.movie_lists} / ${s.series_lists}`,
);
console.log(
  `  review likes                 ${s.movie_review_likes} / ${s.series_review_likes}`,
);
console.log(
  `  average rating               ${s.movie_rating} / ${s.series_rating}`,
);

const notes = await q(
  "select type, count(*)::int n from notifications group by 1 order by 2 desc",
);
console.log(
  `\nnotifications: ${notes.map((row) => `${row.type} ${row.n}`).join(", ")}`,
);
const replies = await q(
  "select count(*)::int n, count(distinct coalesce(review_id, series_review_id))::int reviews from review_replies",
);
console.log(`replies: ${replies[0].n} on ${replies[0].reviews} reviews`);

await pool.end();
console.log(
  failures === 0 ? "\nall checks passed" : `\n${failures} check(s) failed`,
);
process.exit(failures === 0 ? 0 : 1);
