CREATE FUNCTION public.create_titled_list(p_list jsonb, p_items jsonb) RETURNS text
    LANGUAGE plpgsql
    SECURITY INVOKER
    SET search_path TO ''
    AS $$
declare
  v_viewer uuid := (select private.viewer_id());
  v_id uuid;
  v_slug text;
begin
  if v_viewer is null then
    raise exception 'Sign in to create a list' using errcode = '42501';
  end if;

  insert into public.lists (account_id, title, description, is_private, is_ranked, kind)
  values (
    v_viewer,
    p_list ->> 'title',
    coalesce(p_list ->> 'description', ''),
    coalesce((p_list ->> 'isPrivate')::boolean, false),
    coalesce((p_list ->> 'isRanked')::boolean, false),
    coalesce(p_list ->> 'kind', 'movie')
  )
  returning id, slug into v_id, v_slug;

  insert into public.list_items (list_id, tmdb_id, title, poster_path, backdrop_path, release_date, payload, "position")
  select
    v_id,
    (o.item ->> 'tmdbId')::integer,
    o.item ->> 'title',
    o.item ->> 'posterPath',
    o.item ->> 'backdropPath',
    (o.item ->> 'releaseDate')::date,
    coalesce(o.item -> 'payload', '{}'::jsonb),
    o.place::integer
  from jsonb_array_elements(p_items) with ordinality as o(item, place)
  order by o.place;

  return v_slug;
end;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.create_titled_list(p_list jsonb, p_items jsonb) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.create_titled_list(p_list jsonb, p_items jsonb) TO authenticated;
