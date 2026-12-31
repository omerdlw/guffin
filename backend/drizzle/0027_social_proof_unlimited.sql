--> statement-breakpoint
DROP FUNCTION public.get_movie_social_proof(integer, integer);
--> statement-breakpoint
CREATE FUNCTION public.get_movie_social_proof(p_tmdb_id integer) RETURNS TABLE(account_id uuid, username text, display_name text, avatar_url text, watched boolean, liked boolean, watchlisted boolean, reviewed boolean, rating numeric)
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  WITH signals AS (
    SELECT
      a.id,
      a.username,
      a.display_name,
      a.avatar_url,
      w.account_id IS NOT NULL AS watched,
      l.account_id IS NOT NULL AS liked,
      wl.account_id IS NOT NULL AS watchlisted,
      COALESCE(char_length(btrim(r.content)) > 0, false) AS reviewed,
      r.rating,
      GREATEST(w.last_watched_at, l.created_at, wl.created_at, r.updated_at) AS acted_at
    FROM public.account_follows f
    JOIN public.accounts a
      ON a.id = f.following_id AND a.is_active AND a.username IS NOT NULL
    LEFT JOIN public.account_watched w
      ON w.account_id = a.id AND w.tmdb_id = p_tmdb_id
    LEFT JOIN public.account_likes l
      ON l.account_id = a.id AND l.tmdb_id = p_tmdb_id
    LEFT JOIN public.account_watchlist wl
      ON wl.account_id = a.id AND wl.tmdb_id = p_tmdb_id
    LEFT JOIN public.reviews r
      ON r.account_id = a.id AND r.tmdb_id = p_tmdb_id
    WHERE f.follower_id = (SELECT private.viewer_id())
      AND f.status = 'accepted'
      AND NOT private.hides(a.id)
      AND (
        w.account_id IS NOT NULL
        OR l.account_id IS NOT NULL
        OR wl.account_id IS NOT NULL
        OR r.id IS NOT NULL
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
    s.rating
  FROM signals s
  ORDER BY s.acted_at DESC, s.id;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.get_movie_social_proof(integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.get_movie_social_proof(integer) TO anon, authenticated;
--> statement-breakpoint
DROP FUNCTION public.get_series_social_proof(integer, integer);
--> statement-breakpoint
CREATE FUNCTION public.get_series_social_proof(p_tmdb_id integer) RETURNS TABLE(account_id uuid, username text, display_name text, avatar_url text, watched boolean, liked boolean, watchlisted boolean, reviewed boolean, rating numeric)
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
    s.rating
  FROM signals s
  ORDER BY s.acted_at DESC NULLS LAST, s.id;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.get_series_social_proof(integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.get_series_social_proof(integer) TO anon, authenticated;
