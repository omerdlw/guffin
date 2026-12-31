CREATE OR REPLACE FUNCTION public.get_series_stats(p_tmdb_id integer)
 RETURNS TABLE(watched bigint, liked bigint, listed bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as materialized (
    select private.viewer_id() as id
  ),

  blocked as materialized (
    select case when b.blocker_id = me.id then b.blocked_id else b.blocker_id end as id
    from public.account_blocks b, me
    where b.blocker_id = me.id or b.blocked_id = me.id
  ),

  followed as materialized (
    select f.following_id as id
    from public.account_follows f, me
    where f.follower_id = me.id and f.status = 'accepted'
  ),

  audience as (
    select 'watched' as kind, s.account_id
    from public.account_series s
    where s.tmdb_id = p_tmdb_id and s.watched_count > 0
    union all
    select 'liked', l.account_id
    from public.account_series_likes l
    where l.tmdb_id = p_tmdb_id
    union all
    select 'listed', l.account_id
    from public.list_items i
    join public.lists l on l.id = i.list_id
    where i.tmdb_id = p_tmdb_id and l.kind = 'series' and not l.is_private
  )

  select
    count(*) filter (where t.kind = 'watched'),
    count(*) filter (where t.kind = 'liked'),
    count(*) filter (where t.kind = 'listed')
  from audience t
  join public.accounts a on a.id = t.account_id
  where a.id = (select me.id from me)
     or (
       a.is_active
       and a.id not in (select b.id from blocked b)
       and (not a.is_private or a.id in (select f.id from followed f))
     );
$function$;
--> statement-breakpoint
CREATE INDEX idx_account_series_title ON public.account_series USING btree (tmdb_id) WHERE watched_count > 0;
--> statement-breakpoint
CREATE INDEX idx_account_series_likes_title ON public.account_series_likes USING btree (tmdb_id);
