CREATE OR REPLACE FUNCTION private.touch_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
BEGIN
  IF NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at THEN
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TABLE private.quick_receipts (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    kind text NOT NULL,
    tmdb_id integer,
    list_id uuid,
    before jsonb DEFAULT '{}'::jsonb NOT NULL,
    after jsonb DEFAULT '{}'::jsonb NOT NULL,
    answer jsonb NOT NULL,
    undone_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT quick_receipts_pkey PRIMARY KEY (id),
    CONSTRAINT quick_receipts_account_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id) ON DELETE CASCADE,
    CONSTRAINT quick_receipts_kind_check CHECK ((kind IN ('film', 'series', 'list', 'list-title')))
);
--> statement-breakpoint
CREATE INDEX idx_quick_receipts_account ON private.quick_receipts USING btree (account_id, created_at);
--> statement-breakpoint
REVOKE ALL ON TABLE private.quick_receipts FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION private.quick_account() RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := private.viewer_id();
begin
  if v_account is null or not exists (
    select 1 from public.accounts a where a.id = v_account and a.is_active
  ) then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('quick:' || v_account, 0));
  return v_account;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.quick_answer(p_id uuid, p_account uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_receipt private.quick_receipts%rowtype;
begin
  delete from private.quick_receipts r
  where r.account_id = p_account and r.created_at < now() - interval '7 days';

  select * into v_receipt from private.quick_receipts r where r.id = p_id;
  if not found then
    return null;
  end if;
  if v_receipt.account_id <> p_account then
    raise exception 'This id is taken' using errcode = '42501';
  end if;
  return v_receipt.answer;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.film_state(p_account uuid, p_tmdb_id integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'watched', (
      select to_jsonb(w) from public.account_watched w
      where w.account_id = p_account and w.tmdb_id = p_tmdb_id
    ),
    'like', (
      select to_jsonb(l) from public.account_likes l
      where l.account_id = p_account and l.tmdb_id = p_tmdb_id
    ),
    'watchlist', (
      select to_jsonb(w) from public.account_watchlist w
      where w.account_id = p_account and w.tmdb_id = p_tmdb_id
    ),
    'review', (
      select jsonb_build_object(
        'id', r.id, 'rating', r.rating, 'updated_at', r.updated_at,
        'has_text', char_length(btrim(r.content)) > 0
      )
      from public.reviews r
      where r.account_id = p_account and r.tmdb_id = p_tmdb_id
    ),
    'diary', coalesce((
      select jsonb_agg(d.id order by d.id) from public.account_diary d
      where d.account_id = p_account and d.tmdb_id = p_tmdb_id
    ), '[]'::jsonb),
    'activity', coalesce((
      select jsonb_object_agg(a.dedupe_key, to_jsonb(a)) from public.account_activity a
      where a.account_id = p_account and a.tmdb_id = p_tmdb_id
    ), '{}'::jsonb)
  );
$$;
--> statement-breakpoint
CREATE FUNCTION public.save_film_parts(p_id uuid, p_film jsonb, p_change jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := private.quick_account();
  v_answer jsonb := private.quick_answer(p_id, v_account);
  v_film record;
  v_before jsonb;
  v_after jsonb;
  v_rating numeric := (p_change ->> 'rating')::numeric;
  v_changed text[];
begin
  if v_answer is not null then
    return v_answer;
  end if;

  select * into v_film from jsonb_to_record(p_film) as f(
    "tmdbId" integer, title text, "posterPath" text, "backdropPath" text,
    "releaseDate" date, payload jsonb
  );
  v_before := private.film_state(v_account, v_film."tmdbId");

  if (p_change ->> 'watchlist')::boolean and v_before ->> 'watched' is not null then
    raise exception 'ALREADY_WATCHED' using errcode = '22023';
  end if;

  if p_change ->> 'watchedOn' is not null then
    insert into public.account_diary
      (account_id, tmdb_id, title, poster_path, backdrop_path, release_date, watched_on, is_rewatch)
    values
      (v_account, v_film."tmdbId", v_film.title, v_film."posterPath", v_film."backdropPath",
       v_film."releaseDate", (p_change ->> 'watchedOn')::date, v_before ->> 'watched' is not null);
  elsif (p_change ->> 'watched')::boolean then
    insert into public.account_watched
      (account_id, tmdb_id, title, poster_path, backdrop_path, release_date)
    values
      (v_account, v_film."tmdbId", v_film.title, v_film."posterPath", v_film."backdropPath",
       v_film."releaseDate")
    on conflict (account_id, tmdb_id) do nothing;
  end if;

  if v_rating is not null then
    insert into public.reviews as r
      (account_id, tmdb_id, title, poster_path, backdrop_path, release_date, rating)
    values
      (v_account, v_film."tmdbId", v_film.title, v_film."posterPath", v_film."backdropPath",
       v_film."releaseDate", v_rating)
    on conflict (account_id, tmdb_id) where tmdb_id is not null do update
    set rating = excluded.rating
    where r.rating is distinct from excluded.rating;
  end if;

  if (p_change ->> 'liked')::boolean then
    insert into public.account_likes
      (account_id, tmdb_id, title, poster_path, backdrop_path, release_date, payload)
    values
      (v_account, v_film."tmdbId", v_film.title, v_film."posterPath", v_film."backdropPath",
       v_film."releaseDate", coalesce(v_film.payload, '{}'::jsonb))
    on conflict (account_id, tmdb_id) do nothing;
  end if;

  if (p_change ->> 'watchlist')::boolean then
    insert into public.account_watchlist
      (account_id, tmdb_id, title, poster_path, backdrop_path, release_date, payload)
    values
      (v_account, v_film."tmdbId", v_film.title, v_film."posterPath", v_film."backdropPath",
       v_film."releaseDate", coalesce(v_film.payload, '{}'::jsonb))
    on conflict (account_id, tmdb_id) do nothing;
  end if;

  if v_before ->> 'watched' is null then
    update public.account_watched
    set payload = coalesce(v_film.payload, '{}'::jsonb)
    where account_id = v_account and tmdb_id = v_film."tmdbId";
  end if;

  v_after := private.film_state(v_account, v_film."tmdbId");
  v_changed := array_remove(array[
    case when (v_before ->> 'watched' is null) <> (v_after ->> 'watched' is null) then 'watched' end,
    case when v_before -> 'diary' <> v_after -> 'diary' then 'diary' end,
    case when v_before #>> '{review,rating}' is distinct from v_after #>> '{review,rating}' then 'rating' end,
    case when (v_before ->> 'like' is null) <> (v_after ->> 'like' is null) then 'like' end,
    case when (v_before ->> 'watchlist' is null) <> (v_after ->> 'watchlist' is null) then 'watchlist' end
  ], null);

  v_answer := jsonb_build_object('changed', to_jsonb(v_changed));
  insert into private.quick_receipts (id, account_id, kind, tmdb_id, before, after, answer)
  values (p_id, v_account, 'film', v_film."tmdbId", v_before, v_after, v_answer);
  return v_answer;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.undo_film(p_receipt private.quick_receipts) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := p_receipt.account_id;
  v_tmdb integer := p_receipt.tmdb_id;
  b jsonb := p_receipt.before;
  a jsonb := p_receipt.after;
  c jsonb := private.film_state(v_account, v_tmdb);
  v_parts jsonb := p_receipt.answer -> 'changed';
  v_key text;
  v_left jsonb;
begin
  if v_parts ? 'diary' and (
    not (c -> 'diary') @> (a -> 'diary')
    or c #>> '{watched,last_watched_at}' is distinct from a #>> '{watched,last_watched_at}'
  ) then
    return false;
  end if;
  if v_parts ? 'rating' and (
    c #>> '{review,id}' is distinct from a #>> '{review,id}'
    or c #>> '{review,rating}' is distinct from a #>> '{review,rating}'
    or (b ->> 'review' is null and (c #>> '{review,has_text}')::boolean)
  ) then
    return false;
  end if;
  if v_parts ? 'like' and c #>> '{like,created_at}' is distinct from a #>> '{like,created_at}' then
    return false;
  end if;
  if v_parts ? 'watchlist'
    and c #>> '{watchlist,created_at}' is distinct from a #>> '{watchlist,created_at}' then
    return false;
  end if;
  if v_parts ? 'watched' and (
    c #>> '{watched,created_at}' is distinct from a #>> '{watched,created_at}'
    or c -> 'diary' <> a -> 'diary'
    or c #>> '{like,created_at}' is distinct from a #>> '{like,created_at}'
    or c #>> '{review,id}' is distinct from a #>> '{review,id}'
  ) then
    return false;
  end if;

  if v_parts ? 'diary' then
    delete from public.account_diary d
    where d.account_id = v_account and d.tmdb_id = v_tmdb
      and (a -> 'diary') ? d.id::text and not (b -> 'diary') ? d.id::text;
    if b ->> 'watched' is not null then
      update public.account_watched w
      set last_watched_at = (b #>> '{watched,last_watched_at}')::timestamptz,
          updated_at = (b #>> '{watched,updated_at}')::timestamptz
      where w.account_id = v_account and w.tmdb_id = v_tmdb;
    end if;
  end if;

  if v_parts ? 'like' then
    delete from public.account_likes l where l.account_id = v_account and l.tmdb_id = v_tmdb;
  end if;

  if v_parts ? 'rating' then
    if b ->> 'review' is null then
      delete from public.reviews r where r.account_id = v_account and r.tmdb_id = v_tmdb;
    else
      update public.reviews r
      set rating = (b #>> '{review,rating}')::numeric,
          updated_at = case
            when r.updated_at = (a #>> '{review,updated_at}')::timestamptz
            then (b #>> '{review,updated_at}')::timestamptz
            else r.updated_at
          end
      where r.account_id = v_account and r.tmdb_id = v_tmdb;
    end if;
  end if;

  if v_parts ? 'watched' then
    delete from public.account_watched w where w.account_id = v_account and w.tmdb_id = v_tmdb;
  end if;

  if v_parts ? 'watchlist' then
    if b ->> 'watchlist' is null then
      delete from public.account_watchlist w where w.account_id = v_account and w.tmdb_id = v_tmdb;
    else
      insert into public.account_watchlist
      select * from jsonb_populate_record(null::public.account_watchlist, b -> 'watchlist');
    end if;
  end if;

  v_left := private.film_state(v_account, v_tmdb) -> 'activity';
  for v_key in
    select k from jsonb_object_keys((b -> 'activity') || (a -> 'activity') || v_left) as k
  loop
    continue when (c -> 'activity' -> v_key) is distinct from (a -> 'activity' -> v_key)
      or (v_left -> v_key) is not distinct from (b -> 'activity' -> v_key);
    delete from public.account_activity x
    where x.account_id = v_account and x.dedupe_key = v_key;
    if (b -> 'activity') ? v_key then
      insert into public.account_activity
      select * from jsonb_populate_record(null::public.account_activity, b -> 'activity' -> v_key);
    end if;
  end loop;
  return true;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.series_state(p_account uuid, p_tmdb_id integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'progress', (
      select to_jsonb(s) from public.account_series s
      where s.account_id = p_account and s.tmdb_id = p_tmdb_id
    ),
    'cursor', (
      select jsonb_build_array(s.cursor_season, s.cursor_episode, s.rewatch_count, s.last_watched_at)
      from public.account_series s
      where s.account_id = p_account and s.tmdb_id = p_tmdb_id
    ),
    'like', (
      select to_jsonb(l) from public.account_series_likes l
      where l.account_id = p_account and l.tmdb_id = p_tmdb_id
    ),
    'watchlist', (
      select to_jsonb(w) from public.account_series_watchlist w
      where w.account_id = p_account and w.tmdb_id = p_tmdb_id
    ),
    'review', (
      select jsonb_build_object(
        'rating', r.rating, 'created_at', r.created_at, 'updated_at', r.updated_at,
        'has_text', char_length(btrim(r.content)) > 0
      )
      from public.account_series_reviews r
      where r.account_id = p_account and r.tmdb_id = p_tmdb_id
    ),
    'ratings', coalesce((
      select jsonb_object_agg(
        r.season_number || 'x' || coalesce(r.episode_number, 0),
        jsonb_build_object('rating', r.rating, 'updated_at', r.updated_at)
      )
      from public.account_series_ratings r
      where r.account_id = p_account and r.tmdb_id = p_tmdb_id
    ), '{}'::jsonb),
    'diary', coalesce((
      select jsonb_agg(d.id order by d.id) from public.account_series_diary d
      where d.account_id = p_account and d.tmdb_id = p_tmdb_id
    ), '[]'::jsonb)
  );
$$;
--> statement-breakpoint
CREATE FUNCTION public.save_series_parts(p_id uuid, p_series jsonb, p_change jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := private.quick_account();
  v_answer jsonb := private.quick_answer(p_id, v_account);
  v_series record;
  v_progress record;
  v_row public.account_series%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_season integer := (p_change #>> '{seasonRating,season}')::integer;
  v_season_rating numeric := (p_change #>> '{seasonRating,rating}')::numeric;
  v_rating numeric := (p_change ->> 'rating')::numeric;
  v_changed text[];
begin
  if v_answer is not null then
    return v_answer;
  end if;

  select * into v_series from jsonb_to_record(p_series) as s(
    "tmdbId" integer, title text, "posterPath" text, "backdropPath" text,
    "firstAirDate" date, payload jsonb
  );
  v_before := private.series_state(v_account, v_series."tmdbId");
  select * into v_row from public.account_series s
  where s.account_id = v_account and s.tmdb_id = v_series."tmdbId";

  if (p_change ->> 'watchlist')::boolean and v_row.cursor_season is not null then
    raise exception 'ALREADY_STARTED' using errcode = '22023';
  end if;

  if p_change ->> 'progress' is not null then
    select * into v_progress from jsonb_to_record(p_change -> 'progress') as p(
      season integer, episode integer, "watchedCount" integer, "airedTotal" integer, completed boolean
    );
    if v_row.cursor_season is null
      or (v_progress.season, v_progress.episode) > (v_row.cursor_season, v_row.cursor_episode) then
      if p_change ->> 'watchedOn' is not null then
        insert into public.account_series_diary
          (account_id, tmdb_id, title, poster_path, backdrop_path, first_air_date,
           season_number, episode_number, watched_on, is_rewatch)
        values
          (v_account, v_series."tmdbId", v_series.title, v_series."posterPath",
           v_series."backdropPath", v_series."firstAirDate", v_progress.season,
           v_progress.episode, (p_change ->> 'watchedOn')::date, coalesce(v_row.rewatch_count, 0) > 0);
      end if;

      insert into public.account_series as s
        (account_id, tmdb_id, title, poster_path, backdrop_path, first_air_date, payload,
         cursor_season, cursor_episode, watched_count, aired_total, started_at,
         last_watched_at, completed_at)
      values
        (v_account, v_series."tmdbId", v_series.title, v_series."posterPath",
         v_series."backdropPath", v_series."firstAirDate", coalesce(v_series.payload, '{}'::jsonb),
         v_progress.season, v_progress.episode, v_progress."watchedCount",
         v_progress."airedTotal", now(), clock_timestamp(), case when v_progress.completed then now() end)
      on conflict (account_id, tmdb_id) do update set
        title = excluded.title,
        poster_path = excluded.poster_path,
        backdrop_path = excluded.backdrop_path,
        first_air_date = excluded.first_air_date,
        payload = excluded.payload,
        cursor_season = excluded.cursor_season,
        cursor_episode = excluded.cursor_episode,
        watched_count = excluded.watched_count,
        aired_total = excluded.aired_total,
        started_at = case when s.watched_count > 0 then s.started_at else excluded.started_at end,
        last_watched_at = excluded.last_watched_at,
        completed_at = excluded.completed_at;

      delete from public.account_series_watchlist w
      where w.account_id = v_account and w.tmdb_id = v_series."tmdbId";
    end if;
  end if;

  if v_season_rating is not null then
    insert into public.account_series_ratings as r
      (account_id, tmdb_id, season_number, rating)
    values (v_account, v_series."tmdbId", v_season, v_season_rating)
    on conflict (account_id, tmdb_id, season_number, (coalesce(episode_number, 0))) do update
    set rating = excluded.rating
    where r.rating is distinct from excluded.rating;
  end if;

  if v_rating is not null then
    insert into public.account_series_reviews as r
      (account_id, tmdb_id, title, poster_path, backdrop_path, first_air_date, rating)
    values
      (v_account, v_series."tmdbId", v_series.title, v_series."posterPath",
       v_series."backdropPath", v_series."firstAirDate", v_rating)
    on conflict (account_id, tmdb_id) do update
    set rating = excluded.rating
    where r.rating is distinct from excluded.rating;
  end if;

  if (p_change ->> 'liked')::boolean then
    insert into public.account_series_likes
      (account_id, tmdb_id, title, poster_path, backdrop_path, first_air_date, payload)
    values
      (v_account, v_series."tmdbId", v_series.title, v_series."posterPath",
       v_series."backdropPath", v_series."firstAirDate", coalesce(v_series.payload, '{}'::jsonb))
    on conflict (account_id, tmdb_id) do nothing;
  end if;

  if (p_change ->> 'watchlist')::boolean then
    insert into public.account_series_watchlist
      (account_id, tmdb_id, title, poster_path, backdrop_path, first_air_date, payload)
    values
      (v_account, v_series."tmdbId", v_series.title, v_series."posterPath",
       v_series."backdropPath", v_series."firstAirDate", coalesce(v_series.payload, '{}'::jsonb))
    on conflict (account_id, tmdb_id) do nothing;
  end if;

  v_after := private.series_state(v_account, v_series."tmdbId");
  v_changed := array_remove(array[
    case when v_before -> 'cursor' is distinct from v_after -> 'cursor' then 'watched' end,
    case when v_before -> 'diary' <> v_after -> 'diary' then 'diary' end,
    case when v_before #>> '{review,rating}' is distinct from v_after #>> '{review,rating}'
      or v_before -> 'ratings' <> v_after -> 'ratings' then 'rating' end,
    case when (v_before ->> 'like' is null) <> (v_after ->> 'like' is null) then 'like' end,
    case when (v_before ->> 'watchlist' is null) <> (v_after ->> 'watchlist' is null) then 'watchlist' end
  ], null);

  v_answer := jsonb_build_object('changed', to_jsonb(v_changed));
  insert into private.quick_receipts (id, account_id, kind, tmdb_id, before, after, answer)
  values (p_id, v_account, 'series', v_series."tmdbId", v_before, v_after, v_answer);
  return v_answer;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.undo_series(p_receipt private.quick_receipts) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := p_receipt.account_id;
  v_tmdb integer := p_receipt.tmdb_id;
  b jsonb := p_receipt.before;
  a jsonb := p_receipt.after;
  c jsonb := private.series_state(v_account, v_tmdb);
  v_parts jsonb := p_receipt.answer -> 'changed';
  v_key text;
begin
  if v_parts ? 'watched' and (
    c -> 'cursor' is distinct from a -> 'cursor' or c -> 'ratings' <> a -> 'ratings'
  ) then
    return false;
  end if;
  if v_parts ? 'diary' and not (c -> 'diary') @> (a -> 'diary') then
    return false;
  end if;
  if v_parts ? 'rating' then
    if b -> 'review' is distinct from a -> 'review' and (
      c #>> '{review,created_at}' is distinct from a #>> '{review,created_at}'
      or c #>> '{review,rating}' is distinct from a #>> '{review,rating}'
      or (b ->> 'review' is null and (c #>> '{review,has_text}')::boolean)
    ) then
      return false;
    end if;
    for v_key in select k from jsonb_object_keys(a -> 'ratings') as k loop
      if (b -> 'ratings' -> v_key) is distinct from (a -> 'ratings' -> v_key)
        and (c -> 'ratings' -> v_key) is distinct from (a -> 'ratings' -> v_key) then
        return false;
      end if;
    end loop;
  end if;
  if v_parts ? 'like' and c #>> '{like,created_at}' is distinct from a #>> '{like,created_at}' then
    return false;
  end if;
  if v_parts ? 'watchlist'
    and c #>> '{watchlist,created_at}' is distinct from a #>> '{watchlist,created_at}' then
    return false;
  end if;

  if v_parts ? 'watched' then
    if b ->> 'progress' is null then
      delete from public.account_series s where s.account_id = v_account and s.tmdb_id = v_tmdb;
    else
      update public.account_series s
      set title = o.title, poster_path = o.poster_path, backdrop_path = o.backdrop_path,
          first_air_date = o.first_air_date, payload = o.payload,
          cursor_season = o.cursor_season, cursor_episode = o.cursor_episode,
          watched_count = o.watched_count, aired_total = o.aired_total,
          started_at = o.started_at, last_watched_at = o.last_watched_at,
          completed_at = o.completed_at, updated_at = o.updated_at
      from jsonb_populate_record(null::public.account_series, b -> 'progress') as o
      where s.account_id = v_account and s.tmdb_id = v_tmdb;
    end if;
  end if;

  if v_parts ? 'diary' then
    delete from public.account_series_diary d
    where d.account_id = v_account and d.tmdb_id = v_tmdb
      and (a -> 'diary') ? d.id::text and not (b -> 'diary') ? d.id::text;
  end if;

  if v_parts ? 'rating' then
    if b -> 'review' is distinct from a -> 'review' then
      if b ->> 'review' is null then
        delete from public.account_series_reviews r
        where r.account_id = v_account and r.tmdb_id = v_tmdb;
      else
        update public.account_series_reviews r
        set rating = (b #>> '{review,rating}')::numeric,
            updated_at = case
              when r.updated_at = (a #>> '{review,updated_at}')::timestamptz
              then (b #>> '{review,updated_at}')::timestamptz
              else r.updated_at
            end
        where r.account_id = v_account and r.tmdb_id = v_tmdb;
      end if;
    end if;
    for v_key in select k from jsonb_object_keys(a -> 'ratings') as k loop
      continue when (b -> 'ratings' -> v_key) is not distinct from (a -> 'ratings' -> v_key);
      if (b -> 'ratings') ? v_key then
        update public.account_series_ratings r
        set rating = (b #>> array['ratings', v_key, 'rating'])::numeric,
            updated_at = (b #>> array['ratings', v_key, 'updated_at'])::timestamptz
        where r.account_id = v_account and r.tmdb_id = v_tmdb
          and r.season_number || 'x' || coalesce(r.episode_number, 0) = v_key;
      else
        delete from public.account_series_ratings r
        where r.account_id = v_account and r.tmdb_id = v_tmdb
          and r.season_number || 'x' || coalesce(r.episode_number, 0) = v_key;
      end if;
    end loop;
  end if;

  if v_parts ? 'like' then
    delete from public.account_series_likes l where l.account_id = v_account and l.tmdb_id = v_tmdb;
  end if;

  if v_parts ? 'watchlist' then
    if b ->> 'watchlist' is null then
      delete from public.account_series_watchlist w
      where w.account_id = v_account and w.tmdb_id = v_tmdb;
    else
      insert into public.account_series_watchlist
      select * from jsonb_populate_record(null::public.account_series_watchlist, b -> 'watchlist');
    end if;
  end if;
  return true;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.list_state(p_list_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select to_jsonb(l) || jsonb_build_object('items', coalesce((
    select jsonb_agg(i.tmdb_id order by i."position", i.tmdb_id)
    from public.list_items i where i.list_id = l.id
  ), '[]'::jsonb))
  from public.lists l where l.id = p_list_id;
$$;
--> statement-breakpoint
CREATE FUNCTION public.create_quick_list(p_id uuid, p_list jsonb, p_items jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := private.quick_account();
  v_answer jsonb := private.quick_answer(p_id, v_account);
  v_slug text;
  v_list uuid;
begin
  if v_answer is not null then
    return v_answer;
  end if;

  v_slug := public.create_titled_list(p_list, p_items);
  select l.id into v_list from public.lists l where l.account_id = v_account and l.slug = v_slug;

  v_answer := jsonb_build_object('id', v_list, 'slug', v_slug);
  insert into private.quick_receipts (id, account_id, kind, list_id, after, answer)
  values (p_id, v_account, 'list', v_list, private.list_state(v_list), v_answer);
  return v_answer;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION public.add_list_title(p_id uuid, p_list_id uuid, p_item jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := private.quick_account();
  v_answer jsonb := private.quick_answer(p_id, v_account);
  v_list public.lists%rowtype;
  v_item public.list_items%rowtype;
begin
  if v_answer is not null then
    return v_answer;
  end if;

  select * into v_list from public.lists l
  where l.id = p_list_id and l.account_id = v_account for update;
  if not found then
    raise exception 'List not found' using errcode = '42501';
  end if;

  insert into public.list_items
    (list_id, tmdb_id, title, poster_path, backdrop_path, release_date, payload, created_at)
  values
    (p_list_id, (p_item ->> 'tmdbId')::integer, p_item ->> 'title', p_item ->> 'posterPath',
     p_item ->> 'backdropPath', (p_item ->> 'releaseDate')::date,
     coalesce(p_item -> 'payload', '{}'::jsonb), clock_timestamp())
  on conflict (list_id, tmdb_id) do nothing
  returning * into v_item;

  v_answer := jsonb_build_object(
    'added', v_item.list_id is not null, 'slug', v_list.slug, 'title', v_list.title
  );
  insert into private.quick_receipts (id, account_id, kind, tmdb_id, list_id, before, after, answer)
  values (
    p_id, v_account, 'list-title', (p_item ->> 'tmdbId')::integer, p_list_id,
    jsonb_build_object('updated_at', v_list.updated_at),
    jsonb_build_object(
      'updated_at', (select l.updated_at from public.lists l where l.id = p_list_id),
      'created_at', v_item.created_at
    ),
    v_answer
  );
  return v_answer;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.undo_list(p_receipt private.quick_receipts) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform 1 from public.lists l where l.id = p_receipt.list_id for update;
  if private.list_state(p_receipt.list_id) is distinct from p_receipt.after then
    return false;
  end if;
  delete from public.lists l
  where l.id = p_receipt.list_id and l.account_id = p_receipt.account_id;
  return true;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.undo_list_title(p_receipt private.quick_receipts) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_list public.lists%rowtype;
begin
  if not (p_receipt.answer ->> 'added')::boolean then
    return true;
  end if;
  select * into v_list from public.lists l
  where l.id = p_receipt.list_id and l.account_id = p_receipt.account_id for update;

  delete from public.list_items i
  where i.list_id = v_list.id and i.tmdb_id = p_receipt.tmdb_id
    and i.created_at = (p_receipt.after ->> 'created_at')::timestamptz;
  if not found then
    return false;
  end if;

  update public.lists l
  set updated_at = case
    when v_list.updated_at = (p_receipt.after ->> 'updated_at')::timestamptz
    then (p_receipt.before ->> 'updated_at')::timestamptz
    else v_list.updated_at
  end
  where l.id = v_list.id;
  return true;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION public.undo_quick_save(p_id uuid) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := private.quick_account();
  v_receipt private.quick_receipts;
  v_undone boolean;
begin
  select * into v_receipt from private.quick_receipts r
  where r.id = p_id and r.account_id = v_account;
  if not found then
    return 'gone';
  end if;
  if v_receipt.undone_at is not null then
    return 'undone';
  end if;

  v_undone := case v_receipt.kind
    when 'film' then private.undo_film(v_receipt)
    when 'series' then private.undo_series(v_receipt)
    when 'list' then private.undo_list(v_receipt)
    when 'list-title' then private.undo_list_title(v_receipt)
  end;
  if not v_undone then
    return 'changed';
  end if;
  update private.quick_receipts set undone_at = now() where id = p_id;
  return 'undone';
end;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.quick_account() FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.quick_answer(p_id uuid, p_account uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.film_state(p_account uuid, p_tmdb_id integer) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.undo_film(p_receipt private.quick_receipts) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.save_film_parts(p_id uuid, p_film jsonb, p_change jsonb) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.save_film_parts(p_id uuid, p_film jsonb, p_change jsonb) TO authenticated;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.undo_quick_save(p_id uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.undo_quick_save(p_id uuid) TO authenticated;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.series_state(p_account uuid, p_tmdb_id integer) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.undo_series(p_receipt private.quick_receipts) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.list_state(p_list_id uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.undo_list(p_receipt private.quick_receipts) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.undo_list_title(p_receipt private.quick_receipts) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.save_series_parts(p_id uuid, p_series jsonb, p_change jsonb) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.save_series_parts(p_id uuid, p_series jsonb, p_change jsonb) TO authenticated;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.create_quick_list(p_id uuid, p_list jsonb, p_items jsonb) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.create_quick_list(p_id uuid, p_list jsonb, p_items jsonb) TO authenticated;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.add_list_title(p_id uuid, p_list_id uuid, p_item jsonb) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.add_list_title(p_id uuid, p_list_id uuid, p_item jsonb) TO authenticated;
