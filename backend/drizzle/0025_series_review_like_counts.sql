ALTER TABLE public.account_series_reviews ADD COLUMN likes_count integer NOT NULL DEFAULT 0;
--> statement-breakpoint
DROP TRIGGER trg_account_series_reviews_updated_at ON public.account_series_reviews;
--> statement-breakpoint
CREATE TRIGGER trg_account_series_reviews_updated_at BEFORE UPDATE ON public.account_series_reviews FOR EACH ROW WHEN (NEW.likes_count IS NOT DISTINCT FROM OLD.likes_count) EXECUTE FUNCTION private.touch_updated_at();
--> statement-breakpoint
UPDATE public.account_series_reviews r
SET likes_count = l.likes
FROM (
  SELECT author_id, tmdb_id, count(*)::integer AS likes
  FROM public.account_series_review_likes
  GROUP BY author_id, tmdb_id
) l
WHERE r.account_id = l.author_id AND r.tmdb_id = l.tmdb_id;
--> statement-breakpoint
CREATE INDEX idx_account_series_reviews_likes ON public.account_series_reviews (likes_count DESC, updated_at DESC, id);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION private.series_review_likes_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_review public.account_series_reviews%rowtype;
  v_key text;
begin
  if TG_OP = 'DELETE' then
    v_key := 'series-review-like:' || OLD.author_id || ':' || OLD.tmdb_id || ':' || OLD.account_id;
    update public.account_series_reviews r
    set likes_count = greatest(0, r.likes_count - 1)
    where r.account_id = OLD.author_id and r.tmdb_id = OLD.tmdb_id;
    perform private.unnotify(OLD.author_id, v_key);
    perform private.remove_activity(OLD.account_id, v_key);
    return null;
  end if;

  update public.account_series_reviews r
  set likes_count = r.likes_count + 1
  where r.account_id = NEW.author_id and r.tmdb_id = NEW.tmdb_id
  returning * into v_review;
  v_key := 'series-review-like:' || NEW.author_id || ':' || NEW.tmdb_id || ':' || NEW.account_id;

  perform private.notify(NEW.author_id, NEW.account_id, 'REVIEW_LIKE',
    jsonb_build_object(
      'message', 'Liked your review',
      'subjectTitle', v_review.title,
      'subjectHref', '/series/' || NEW.tmdb_id,
      'reviewId', v_review.id
    ),
    v_key, null, null, v_review.id);
  perform private.record_series_activity(
    NEW.account_id, 'SERIES_REVIEW_LIKED', v_key, NEW.tmdb_id, v_review.title,
    v_review.poster_path, '{}'::jsonb, NEW.author_id
  );
  return null;
end;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.search_reviews(p_query text, p_limit integer DEFAULT 40) RETURNS TABLE(id uuid, content text, is_spoiler boolean, rating numeric, likes_count integer, tmdb_id integer, title text, poster_path text, release_date date, author_username text, author_display_name text, author_avatar_url text, media text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    SET plan_cache_mode TO 'force_custom_plan'
    AS $$
declare
  v_text text := btrim(p_query);
  v_viewer uuid := private.viewer_id();
  v_limit integer := least(greatest(coalesce(p_limit, 40), 1), 100);
  v_contains text;
begin
  if v_text is null or char_length(v_text) not between 2 and 100 then
    return;
  end if;
  v_contains := '%' || private.like_escape(v_text) || '%';

  return query
  with films as (
    select r.id, r.content, r.is_spoiler, r.rating, r.likes_count as likes, r.tmdb_id,
           r.title, r.poster_path::text as poster, r.release_date as released,
           a.username, a.display_name, a.avatar_url::text as avatar, r.updated_at,
           'movie'::text as kind
    from public.reviews r
    join public.accounts a on a.id = r.account_id
    where r.tmdb_id is not null
      and (r.title ilike v_contains or r.content ilike v_contains)
      and a.username is not null
      and not private.hides(r.account_id)
      and (
        r.account_id = v_viewer
        or (a.is_active and (not a.is_private or exists (
          select 1 from public.account_follows f
          where f.follower_id = v_viewer
            and f.following_id = a.id
            and f.status = 'accepted'
        )))
      )
    order by r.likes_count desc, r.updated_at desc, r.id
    limit v_limit
  ),
  shows as (
    select r.id, r.content, r.is_spoiler, r.rating, r.likes_count as likes, r.tmdb_id,
           r.title, r.poster_path::text as poster, r.first_air_date as released,
           a.username, a.display_name, a.avatar_url::text as avatar, r.updated_at,
           'series'::text as kind
    from public.account_series_reviews r
    join public.accounts a on a.id = r.account_id
    where (r.title ilike v_contains or r.content ilike v_contains)
      and a.username is not null
      and not private.hides(r.account_id)
      and (
        r.account_id = v_viewer
        or (a.is_active and (not a.is_private or exists (
          select 1 from public.account_follows f
          where f.follower_id = v_viewer
            and f.following_id = a.id
            and f.status = 'accepted'
        )))
      )
    order by r.likes_count desc, r.updated_at desc, r.id
    limit v_limit
  ),
  found as (select * from films union all select * from shows)
  select x.id, x.content, x.is_spoiler, x.rating, x.likes, x.tmdb_id, x.title,
         x.poster, x.released, x.username, x.display_name, x.avatar, x.kind
  from found x
  order by x.likes desc, x.updated_at desc, x.id
  limit v_limit;
end;
$$;
