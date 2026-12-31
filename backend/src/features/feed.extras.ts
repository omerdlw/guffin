import { eq, sql } from "drizzle-orm";
import type {
  HomeReview,
  Media,
  Member,
} from "@guffin/shared/features/home/model";
import type {
  FeedExtras,
  FriendsTitle,
} from "@guffin/shared/features/posts/model";
import { yearOf } from "@guffin/shared/lib/format";
import { getPopularReviews, orFallback } from "#features/home";
import type { Reader } from "#features/posts.taste";
import { accounts } from "#lib/schema";

const FRIENDS_MAX = 6;

const TOPICS_MAX = 5;

const TOPICS_MIN = 3;

const REVIEWS_MAX = 6;

async function readFriends({
  session,
  viewerId,
}: Reader): Promise<FriendsTitle[]> {
  if (!viewerId) return [];
  const { rows } = await session.db.execute<{
    backdrop_path: string | null;
    faces: Member[];
    friends: number;
    id: number;
    media: Media;
    poster_path: string | null;
    release_date: string | null;
    title: string;
  }>(sql`
    with seen as (
      select ae.account_id, ae.created_at, ae.payload,
             case when ae.type like 'SERIES%' then 'series' else 'movie' end as media,
             case when ae.type like 'SERIES%' then (ae.payload->>'series_id')::integer else ae.tmdb_id end as id
      from public.account_follows f
      join public.account_activity ae on ae.account_id = f.following_id
      where f.follower_id = ${viewerId}::uuid and f.status = 'accepted'
        and not private.hides(ae.account_id)
        and ae.created_at > now() - interval '7 days'
        and ae.type in (
          'WATCHED_ADDED', 'WATCH_DIARY_LOGGED', 'WATCH_DIARY_REWATCHED',
          'SERIES_DIARY_LOGGED', 'SERIES_DIARY_REWATCHED', 'SERIES_COMPLETED'
        )
    ),
    once as (
      select distinct on (s.media, s.id, s.account_id)
             s.media, s.id, s.created_at as at, s.payload,
             a.username, a.avatar_url, a.display_name
      from seen s
      join public.accounts a on a.id = s.account_id and a.username is not null
      where s.id is not null and s.payload->>'title' is not null
      order by s.media, s.id, s.account_id, s.created_at desc
    )
    select media, id, count(*)::integer as friends,
           max(payload->>'title') as title,
           max(payload->>'poster_path') as poster_path,
           max(payload->>'backdrop_path') as backdrop_path,
           max(coalesce(payload->>'release_date', payload->>'first_air_date')) as release_date,
           (jsonb_agg(jsonb_build_object(
             'avatarUrl', avatar_url,
             'displayName', coalesce(nullif(trim(display_name), ''), username),
             'username', username
           ) order by at desc, username)) as faces
    from once
    group by media, id
    having count(*) >= 2
    order by count(*) desc, max(at) desc, media, id
    limit ${FRIENDS_MAX}::integer
  `);
  return rows.map((row) => ({
    backdropPath: row.backdrop_path,
    faces: row.faces.slice(0, 3),
    friends: row.friends,
    id: row.id,
    media: row.media,
    posterPath: row.poster_path,
    title: row.title,
    year: yearOf(row.release_date),
  }));
}

async function readTopics({ session }: Reader): Promise<FeedExtras["topics"]> {
  const { rows } = await session.db.execute<{
    id: number;
    image_path: string | null;
    media: Media;
    name: string;
    today: number;
    week: number;
  }>(sql`
    select t.kind as media, t.tmdb_id as id, max(t.name) as name,
           max(t.image_path) as image_path,
           count(distinct p.account_id)::integer as week,
           (count(distinct p.account_id) filter (
             where p.created_at > now() - interval '1 day'
           ))::integer as today
    from public.posts p
    join public.accounts a on a.id = p.account_id
    join public.post_tags t on t.post_id = p.id
    where p.deleted_at is null and p.created_at > now() - interval '7 days'
      and t.kind in ('movie', 'series')
      and a.username is not null and not a.is_private
      and not private.hides(p.account_id)
      and not exists (
        select 1 from public.posts r join public.accounts o on o.id = r.account_id
        where r.id = p.root_id and o.is_private
      )
    group by t.kind, t.tmdb_id
    having count(distinct p.account_id) >= 2
  `);
  const today = rows.filter((row) => row.today >= 2);
  const period = today.length >= TOPICS_MIN ? "today" : "week";
  const titles = (period === "today" ? today : rows)
    .sort((a, b) => b[period] - a[period] || b.week - a.week || a.id - b.id)
    .slice(0, TOPICS_MAX)
    .map((row) => ({
      backdropPath: null,
      id: row.id,
      media: row.media,
      people: row[period],
      posterPath: row.image_path,
      title: row.name,
      year: null,
    }));
  return { period, titles };
}

async function readReviews({
  session,
  viewerId,
}: Reader): Promise<HomeReview[]> {
  const [reviews, [own]] = await Promise.all([
    getPopularReviews(),
    viewerId
      ? session.db
          .select({ username: accounts.username })
          .from(accounts)
          .where(eq(accounts.id, viewerId))
      : [],
  ]);
  return reviews
    .filter(({ author }) => author.username !== own?.username)
    .slice(0, REVIEWS_MAX);
}

export async function readFeedExtras(reader: Reader): Promise<FeedExtras> {
  const [friends, reviews, topics] = await Promise.all([
    orFallback("Feed friends read", [], () => readFriends(reader)),
    orFallback("Feed reviews read", [], () => readReviews(reader)),
    orFallback(
      "Feed topics read",
      { period: "week", titles: [] } satisfies FeedExtras["topics"],
      () => readTopics(reader),
    ),
  ]);
  return { friends, reviews, topics };
}
