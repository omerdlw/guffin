ALTER TABLE public.account_activity DROP CONSTRAINT IF EXISTS account_activity_type_check;
--> statement-breakpoint
ALTER TABLE public.account_activity ADD CONSTRAINT account_activity_type_check CHECK ((type = ANY (ARRAY[
    'WATCHED_ADDED'::text, 'WATCHLIST_ADDED'::text, 'LIKED_ADDED'::text,
    'WATCH_DIARY_LOGGED'::text, 'WATCH_DIARY_REWATCHED'::text,
    'REVIEW_PUBLISHED'::text, 'RATING_LOGGED'::text, 'REVIEW_LIKED'::text,
    'LIST_CREATED'::text, 'LIST_LIKED'::text, 'LIST_COMMENTED'::text,
    'SERIES_DIARY_LOGGED'::text, 'SERIES_DIARY_REWATCHED'::text,
    'SERIES_COMPLETED'::text, 'SERIES_LIKED_ADDED'::text,
    'SERIES_WATCHLIST_ADDED'::text, 'SERIES_REVIEW_PUBLISHED'::text,
    'SERIES_RATING_LOGGED'::text, 'SERIES_SEASON_RATED'::text,
    'SERIES_REVIEW_LIKED'::text
])));
--> statement-breakpoint
CREATE FUNCTION private.record_series_activity(p_account_id uuid, p_type text, p_dedupe_key text, p_tmdb_id integer, p_title text, p_poster_path text, p_extra jsonb DEFAULT '{}'::jsonb, p_target_account_id uuid DEFAULT NULL::uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT private.record_activity(
    p_account_id, p_type, p_dedupe_key, NULL, NULL, p_target_account_id,
    jsonb_build_object('series_id', p_tmdb_id, 'title', p_title, 'poster_path', p_poster_path) || p_extra
  );
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.record_series_activity(uuid, text, text, integer, text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION private.series_reviews_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_key text := 'series-review:' || coalesce(NEW.tmdb_id, OLD.tmdb_id);
  v_type text;
  v_written boolean;
begin
  if TG_OP = 'DELETE' then
    perform private.remove_activity(OLD.account_id, v_key);
    return null;
  end if;

  v_written := char_length(btrim(NEW.content)) > 0;
  v_type := case when v_written then 'SERIES_REVIEW_PUBLISHED' else 'SERIES_RATING_LOGGED' end;

  if TG_OP = 'UPDATE' then
    if (NEW.content, NEW.rating) is not distinct from (OLD.content, OLD.rating) then
      return null;
    end if;
    if not (v_written and char_length(btrim(OLD.content)) = 0) and private.edit_activity(
      NEW.account_id, v_key, v_type,
      jsonb_build_object(
        'series_id', NEW.tmdb_id, 'title', NEW.title,
        'poster_path', NEW.poster_path, 'rating', NEW.rating
      )
    ) then
      return null;
    end if;
  end if;

  perform private.record_series_activity(
    NEW.account_id, v_type, v_key, NEW.tmdb_id, NEW.title, NEW.poster_path,
    jsonb_build_object('rating', NEW.rating)
  );
  return null;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_account_series_reviews_after_change AFTER INSERT OR DELETE OR UPDATE OF content, rating ON public.account_series_reviews FOR EACH ROW EXECUTE FUNCTION private.series_reviews_after_change();
--> statement-breakpoint
CREATE FUNCTION private.series_review_likes_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_review public.account_series_reviews%rowtype;
  v_key text;
begin
  if TG_OP = 'DELETE' then
    v_key := 'series-review-like:' || OLD.author_id || ':' || OLD.tmdb_id || ':' || OLD.account_id;
    perform private.unnotify(OLD.author_id, v_key);
    perform private.remove_activity(OLD.account_id, v_key);
    return null;
  end if;

  select * into v_review from public.account_series_reviews r
  where r.account_id = NEW.author_id and r.tmdb_id = NEW.tmdb_id;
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
CREATE TRIGGER trg_series_review_likes_after_change AFTER INSERT OR DELETE ON public.account_series_review_likes FOR EACH ROW EXECUTE FUNCTION private.series_review_likes_after_change();
--> statement-breakpoint
CREATE FUNCTION private.series_diary_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if TG_OP = 'DELETE' then
    perform private.remove_activity(OLD.account_id, 'series-diary:' || OLD.id);
    return null;
  end if;
  perform private.record_series_activity(
    NEW.account_id,
    case when NEW.is_rewatch then 'SERIES_DIARY_REWATCHED' else 'SERIES_DIARY_LOGGED' end,
    'series-diary:' || NEW.id, NEW.tmdb_id, NEW.title, NEW.poster_path,
    jsonb_build_object(
      'season', NEW.season_number, 'episode', NEW.episode_number,
      'watched_on', NEW.watched_on, 'is_rewatch', NEW.is_rewatch
    )
  );
  return null;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_account_series_diary_after_change AFTER INSERT OR DELETE ON public.account_series_diary FOR EACH ROW EXECUTE FUNCTION private.series_diary_after_change();
--> statement-breakpoint
CREATE FUNCTION private.series_shelf_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if TG_OP = 'DELETE' then
    perform private.remove_activity(OLD.account_id, TG_ARGV[1] || ':' || OLD.tmdb_id);
    return null;
  end if;
  perform private.record_series_activity(
    NEW.account_id, TG_ARGV[0], TG_ARGV[1] || ':' || NEW.tmdb_id,
    NEW.tmdb_id, NEW.title, NEW.poster_path
  );
  return null;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_account_series_likes_after_change AFTER INSERT OR DELETE ON public.account_series_likes FOR EACH ROW EXECUTE FUNCTION private.series_shelf_after_change('SERIES_LIKED_ADDED', 'series-like');
--> statement-breakpoint
CREATE TRIGGER trg_account_series_watchlist_after_change AFTER INSERT OR DELETE ON public.account_series_watchlist FOR EACH ROW EXECUTE FUNCTION private.series_shelf_after_change('SERIES_WATCHLIST_ADDED', 'series-watchlist');
--> statement-breakpoint
CREATE FUNCTION private.series_completed_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if TG_OP = 'DELETE' then
    perform private.remove_activity(OLD.account_id, 'series-done:' || OLD.tmdb_id);
    return null;
  end if;
  if NEW.completed_at is null then
    if TG_OP = 'UPDATE' and OLD.completed_at is not null
      and NEW.watched_count < OLD.watched_count
      and NEW.rewatch_count <= OLD.rewatch_count then
      perform private.remove_activity(NEW.account_id, 'series-done:' || NEW.tmdb_id);
    end if;
    return null;
  end if;
  if TG_OP = 'UPDATE' and OLD.completed_at is not null then
    return null;
  end if;
  perform private.record_series_activity(
    NEW.account_id, 'SERIES_COMPLETED', 'series-done:' || NEW.tmdb_id,
    NEW.tmdb_id, NEW.title, NEW.poster_path,
    jsonb_build_object('episodes', NEW.aired_total)
  );
  return null;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_account_series_completed AFTER INSERT OR DELETE OR UPDATE OF completed_at ON public.account_series FOR EACH ROW EXECUTE FUNCTION private.series_completed_after_change();
--> statement-breakpoint
CREATE FUNCTION private.series_ratings_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_row public.account_series_ratings%rowtype;
  v_key text;
  v_title text;
  v_poster text;
  v_extra jsonb;
begin
  if TG_OP = 'DELETE' then v_row := OLD; else v_row := NEW; end if;
  v_key := 'series-rating:' || v_row.tmdb_id || ':' || v_row.season_number || ':' || coalesce(v_row.episode_number, 0);
  if TG_OP = 'DELETE' then
    perform private.remove_activity(OLD.account_id, v_key);
    return null;
  end if;
  if TG_OP = 'UPDATE' and NEW.rating is not distinct from OLD.rating then
    return null;
  end if;

  select s.title, s.poster_path into v_title, v_poster
  from (
    select s.title, s.poster_path, 0 as rank from public.account_series s
    where s.account_id = NEW.account_id and s.tmdb_id = NEW.tmdb_id
    union all
    select r.title, r.poster_path, 1 from public.account_series_reviews r
    where r.account_id = NEW.account_id and r.tmdb_id = NEW.tmdb_id
    union all
    (select s.title, s.poster_path, 2 from public.account_series s
     where s.tmdb_id = NEW.tmdb_id and s.watched_count > 0 limit 1)
  ) s
  order by s.rank
  limit 1;

  v_extra := jsonb_build_object(
    'season', NEW.season_number, 'episode', NEW.episode_number, 'rating', NEW.rating
  );
  if TG_OP = 'UPDATE' and private.edit_activity(
    NEW.account_id, v_key, 'SERIES_SEASON_RATED',
    jsonb_build_object('series_id', NEW.tmdb_id, 'title', v_title, 'poster_path', v_poster) || v_extra
  ) then
    return null;
  end if;
  perform private.record_series_activity(
    NEW.account_id, 'SERIES_SEASON_RATED', v_key, NEW.tmdb_id, v_title, v_poster, v_extra
  );
  return null;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_account_series_ratings_after_change AFTER INSERT OR DELETE OR UPDATE OF rating ON public.account_series_ratings FOR EACH ROW EXECUTE FUNCTION private.series_ratings_after_change();
--> statement-breakpoint
REVOKE ALL ON FUNCTION
  private.series_reviews_after_change(),
  private.series_review_likes_after_change(),
  private.series_diary_after_change(),
  private.series_shelf_after_change(),
  private.series_completed_after_change(),
  private.series_ratings_after_change()
FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION private.series_activity(p_account uuid, p_tmdb_id integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT coalesce(jsonb_object_agg(a.dedupe_key, to_jsonb(a)), '{}'::jsonb)
  FROM public.account_activity a
  WHERE a.account_id = p_account
    AND a.type LIKE 'SERIES\_%'
    AND a.type <> 'SERIES_REVIEW_LIKED'
    AND a.payload ->> 'series_id' = p_tmdb_id::text;
$$;
--> statement-breakpoint
ALTER FUNCTION private.series_state(uuid, integer) RENAME TO series_log_state;
--> statement-breakpoint
CREATE FUNCTION private.series_state(p_account uuid, p_tmdb_id integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT private.series_log_state(p_account, p_tmdb_id)
    || jsonb_build_object('activity', private.series_activity(p_account, p_tmdb_id));
$$;
--> statement-breakpoint
ALTER FUNCTION private.undo_series(private.quick_receipts) RENAME TO undo_series_log;
--> statement-breakpoint
CREATE FUNCTION private.undo_series(p_receipt private.quick_receipts) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := p_receipt.account_id;
  v_tmdb integer := p_receipt.tmdb_id;
  b jsonb := p_receipt.before -> 'activity';
  a jsonb := p_receipt.after -> 'activity';
  c jsonb := private.series_activity(v_account, v_tmdb);
  v_left jsonb;
  v_key text;
begin
  if not private.undo_series_log(p_receipt) then
    return false;
  end if;
  if a is null then
    return true;
  end if;

  v_left := private.series_activity(v_account, v_tmdb);
  for v_key in select k from jsonb_object_keys(b || a || v_left) as k loop
    continue when (c -> v_key) is distinct from (a -> v_key)
      or (v_left -> v_key) is not distinct from (b -> v_key);
    delete from public.account_activity x
    where x.account_id = v_account and x.dedupe_key = v_key;
    if b ? v_key then
      insert into public.account_activity
      select * from jsonb_populate_record(null::public.account_activity, b -> v_key);
    end if;
  end loop;
  return true;
end;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION
  private.series_activity(uuid, integer),
  private.series_state(uuid, integer),
  private.undo_series(private.quick_receipts)
FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION public.get_series_social_proof(p_tmdb_id integer, p_limit integer DEFAULT 100) RETURNS TABLE(account_id uuid, username text, display_name text, avatar_url text, watched boolean, liked boolean, watchlisted boolean, reviewed boolean, rating numeric, total bigint)
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  WITH signals AS (
    SELECT
      a.id,
      a.username,
      a.display_name,
      a.avatar_url,
      s.account_id IS NOT NULL AS watched,
      l.account_id IS NOT NULL AS liked,
      wl.account_id IS NOT NULL AS watchlisted,
      COALESCE(char_length(btrim(r.content)) > 0, false) AS reviewed,
      r.rating,
      GREATEST(s.last_watched_at, l.created_at, wl.created_at, r.updated_at) AS acted_at
    FROM public.account_follows f
    JOIN public.accounts a
      ON a.id = f.following_id AND a.is_active AND a.username IS NOT NULL
    LEFT JOIN public.account_series s
      ON s.account_id = a.id AND s.tmdb_id = p_tmdb_id AND s.watched_count > 0
    LEFT JOIN public.account_series_likes l
      ON l.account_id = a.id AND l.tmdb_id = p_tmdb_id
    LEFT JOIN public.account_series_watchlist wl
      ON wl.account_id = a.id AND wl.tmdb_id = p_tmdb_id
    LEFT JOIN public.account_series_reviews r
      ON r.account_id = a.id AND r.tmdb_id = p_tmdb_id
    WHERE f.follower_id = (SELECT private.viewer_id())
      AND f.status = 'accepted'
      AND NOT private.hides(a.id)
      AND (
        s.account_id IS NOT NULL
        OR l.account_id IS NOT NULL
        OR wl.account_id IS NOT NULL
        OR r.account_id IS NOT NULL
      )
  )
  SELECT
    s.id,
    s.username,
    s.display_name,
    s.avatar_url,
    s.watched,
    s.liked,
    s.watchlisted,
    s.reviewed,
    s.rating,
    count(*) OVER () AS total
  FROM signals s
  ORDER BY s.acted_at DESC NULLS LAST, s.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.get_series_social_proof(integer, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.get_series_social_proof(integer, integer) TO anon, authenticated;
--> statement-breakpoint
DROP FUNCTION public.search_reviews(text, integer);
--> statement-breakpoint
CREATE FUNCTION public.search_reviews(p_query text, p_limit integer DEFAULT 40) RETURNS TABLE(id uuid, content text, is_spoiler boolean, rating numeric, likes_count integer, tmdb_id integer, title text, poster_path text, release_date date, author_username text, author_display_name text, author_avatar_url text, media text)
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
    select r.id, r.content, r.is_spoiler, r.rating, l.likes, r.tmdb_id,
           r.title, r.poster_path::text as poster, r.first_air_date as released,
           a.username, a.display_name, a.avatar_url::text as avatar, r.updated_at,
           'series'::text as kind
    from public.account_series_reviews r
    join public.accounts a on a.id = r.account_id
    cross join lateral (
      select count(*)::integer as likes from public.account_series_review_likes l
      where l.author_id = r.account_id and l.tmdb_id = r.tmdb_id
    ) l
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
    order by l.likes desc, r.updated_at desc, r.id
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
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.search_reviews(text, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.search_reviews(text, integer) TO anon, authenticated;
