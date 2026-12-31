CREATE TABLE public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.posts(id) ON DELETE CASCADE,
  root_id uuid REFERENCES public.posts(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '',
  is_spoiler boolean NOT NULL DEFAULT false,
  review_id uuid REFERENCES public.reviews(id) ON DELETE SET NULL,
  series_review_id uuid REFERENCES public.account_series_reviews(id) ON DELETE SET NULL,
  list_id uuid REFERENCES public.lists(id) ON DELETE SET NULL,
  likes_count integer NOT NULL DEFAULT 0,
  replies_count integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  edited_at timestamp with time zone,
  deleted_at timestamp with time zone,
  CONSTRAINT posts_content_check CHECK (char_length(content) <= 500),
  CONSTRAINT posts_parent_check CHECK ((parent_id IS NULL) = (root_id IS NULL)),
  CONSTRAINT posts_attachment_check CHECK (num_nonnulls(review_id, series_review_id, list_id) <= 1),
  CONSTRAINT posts_counts_check CHECK (likes_count >= 0 AND replies_count >= 0)
);
--> statement-breakpoint
CREATE INDEX posts_newest_idx ON public.posts (created_at DESC, id DESC) WHERE parent_id IS NULL AND deleted_at IS NULL;
--> statement-breakpoint
CREATE INDEX posts_account_idx ON public.posts (account_id, created_at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX posts_replies_idx ON public.posts (parent_id, created_at, id) WHERE parent_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX posts_root_idx ON public.posts (root_id) WHERE root_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX posts_review_idx ON public.posts (review_id) WHERE review_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX posts_series_review_idx ON public.posts (series_review_id) WHERE series_review_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX posts_list_idx ON public.posts (list_id) WHERE list_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE public.post_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  post_id uuid REFERENCES public.posts(id) ON DELETE SET NULL,
  position smallint NOT NULL DEFAULT 0,
  key text NOT NULL,
  width integer NOT NULL,
  height integer NOT NULL,
  alt text NOT NULL DEFAULT '',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT post_media_key_key UNIQUE (key),
  CONSTRAINT post_media_size_check CHECK (width > 0 AND height > 0),
  CONSTRAINT post_media_alt_check CHECK (char_length(alt) <= 500)
);
--> statement-breakpoint
CREATE INDEX post_media_post_idx ON public.post_media (post_id, position) WHERE post_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX post_media_account_idx ON public.post_media (account_id);
--> statement-breakpoint
CREATE INDEX post_media_unused_idx ON public.post_media (created_at) WHERE post_id IS NULL;
--> statement-breakpoint
CREATE TABLE public.post_tags (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  kind text NOT NULL,
  tmdb_id integer NOT NULL,
  name text NOT NULL,
  image_path text,
  position smallint NOT NULL DEFAULT 0,
  CONSTRAINT post_tags_pkey PRIMARY KEY (post_id, kind, tmdb_id),
  CONSTRAINT post_tags_kind_check CHECK (kind IN ('movie', 'series', 'person'))
);
--> statement-breakpoint
CREATE INDEX post_tags_subject_idx ON public.post_tags (kind, tmdb_id, post_id);
--> statement-breakpoint
CREATE TABLE public.post_likes (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT post_likes_pkey PRIMARY KEY (post_id, account_id)
);
--> statement-breakpoint
CREATE INDEX post_likes_account_idx ON public.post_likes (account_id);
--> statement-breakpoint
ALTER TABLE public.notifications ADD COLUMN post_id uuid REFERENCES public.posts(id) ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX idx_notifications_post ON public.notifications (post_id) WHERE post_id IS NOT NULL;
--> statement-breakpoint
CREATE FUNCTION private.sees_author_of(p_post_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT private.can_view_account((SELECT p.account_id FROM public.posts p WHERE p.id = p_post_id));
$$;
--> statement-breakpoint
CREATE FUNCTION private.sees_post(p_post_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.posts p
    WHERE p.id = p_post_id
      AND private.can_view_account(p.account_id)
      AND (p.root_id IS NULL OR private.sees_author_of(p.root_id))
  );
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.sees_author_of(uuid), private.sees_post(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION private.sees_author_of(uuid), private.sees_post(uuid) TO anon, authenticated;
--> statement-breakpoint
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.post_tags ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT ON TABLE public.posts, public.post_media, public.post_tags, public.post_likes TO anon, authenticated;
--> statement-breakpoint
GRANT UPDATE (content) ON TABLE public.posts TO authenticated;
--> statement-breakpoint
GRANT INSERT, DELETE ON TABLE public.post_likes TO authenticated;
--> statement-breakpoint
CREATE POLICY posts_select ON public.posts FOR SELECT
  USING (private.can_view_account(account_id) AND (root_id IS NULL OR private.sees_author_of(root_id)));
--> statement-breakpoint
CREATE POLICY posts_update_own ON public.posts FOR UPDATE TO authenticated
  USING (account_id = (SELECT private.viewer_id()) AND deleted_at IS NULL)
  WITH CHECK (account_id = (SELECT private.viewer_id()));
--> statement-breakpoint
CREATE POLICY post_media_select ON public.post_media FOR SELECT
  USING (account_id = (SELECT private.viewer_id()) OR (post_id IS NOT NULL AND private.sees_post(post_id)));
--> statement-breakpoint
CREATE POLICY post_tags_select ON public.post_tags FOR SELECT
  USING (private.sees_post(post_id));
--> statement-breakpoint
CREATE POLICY post_likes_select ON public.post_likes FOR SELECT
  USING (account_id = (SELECT private.viewer_id()) OR private.sees_post(post_id));
--> statement-breakpoint
CREATE POLICY post_likes_insert_own ON public.post_likes FOR INSERT TO authenticated
  WITH CHECK (account_id = (SELECT private.viewer_id()));
--> statement-breakpoint
CREATE POLICY post_likes_delete_own ON public.post_likes FOR DELETE TO authenticated
  USING (account_id = (SELECT private.viewer_id()));
--> statement-breakpoint
DROP FUNCTION private.notify(uuid, uuid, text, jsonb, text, uuid, uuid, uuid);
--> statement-breakpoint
CREATE FUNCTION private.notify(p_user_id uuid, p_actor_id uuid, p_type text, p_payload jsonb, p_dedupe_key text, p_list_id uuid DEFAULT NULL::uuid, p_review_id uuid DEFAULT NULL::uuid, p_series_review_id uuid DEFAULT NULL::uuid, p_post_id uuid DEFAULT NULL::uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  IF p_user_id IS NULL OR p_user_id = p_actor_id THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.account_blocks b
    WHERE (b.blocker_id = p_user_id AND b.blocked_id = p_actor_id)
       OR (b.blocker_id = p_actor_id AND b.blocked_id = p_user_id)
  ) OR EXISTS (
    SELECT 1 FROM public.account_mutes m
    WHERE m.muter_id = p_user_id AND m.muted_id = p_actor_id
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (user_id, actor_id, type, payload, dedupe_key, list_id, review_id, series_review_id, post_id)
  VALUES (p_user_id, p_actor_id, p_type, coalesce(p_payload, '{}'::jsonb), p_dedupe_key, p_list_id, p_review_id, p_series_review_id, p_post_id)
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL
  DO UPDATE SET
    actor_id         = EXCLUDED.actor_id,
    type             = EXCLUDED.type,
    payload          = EXCLUDED.payload,
    list_id          = EXCLUDED.list_id,
    review_id        = EXCLUDED.review_id,
    series_review_id = EXCLUDED.series_review_id,
    post_id          = EXCLUDED.post_id,
    read             = false,
    read_at          = NULL,
    created_at       = now();
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.notify(uuid, uuid, text, jsonb, text, uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION private.posts_before_update() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if NEW.deleted_at is not null or NEW.content is not distinct from OLD.content then
    return NEW;
  end if;
  if btrim(NEW.content) = '' and not exists (
    select 1 from public.post_media m where m.post_id = NEW.id
  ) then
    raise exception 'POST_EMPTY';
  end if;
  NEW.edited_at := now();
  return NEW;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_posts_before_update BEFORE UPDATE OF content ON public.posts FOR EACH ROW EXECUTE FUNCTION private.posts_before_update();
--> statement-breakpoint
CREATE FUNCTION private.posts_count_replies() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if TG_OP = 'INSERT' then
    update public.posts set replies_count = replies_count + 1 where id = NEW.parent_id;
  else
    update public.posts set replies_count = greatest(replies_count - 1, 0) where id = OLD.parent_id;
  end if;
  return null;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_posts_reply_added AFTER INSERT ON public.posts FOR EACH ROW WHEN (NEW.parent_id IS NOT NULL) EXECUTE FUNCTION private.posts_count_replies();
--> statement-breakpoint
CREATE TRIGGER trg_posts_reply_removed AFTER DELETE ON public.posts FOR EACH ROW WHEN (OLD.parent_id IS NOT NULL) EXECUTE FUNCTION private.posts_count_replies();
--> statement-breakpoint
CREATE FUNCTION private.posts_notify() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_parent uuid;
  v_root uuid;
  v_target uuid;
  v_payload jsonb := jsonb_build_object('subjectHref', '/post/' || NEW.id);
begin
  if NEW.deleted_at is not null then
    return null;
  end if;
  select p.account_id into v_parent from public.posts p where p.id = NEW.parent_id;
  select p.account_id into v_root from public.posts p where p.id = NEW.root_id;

  if TG_OP = 'INSERT' and v_parent is not null and private.sees(v_parent, NEW.account_id)
    and (v_root is null or private.sees(v_parent, v_root)) then
    perform private.notify(v_parent, NEW.account_id, 'POST_REPLY',
      v_payload || jsonb_build_object('message', 'Replied to your post'),
      'post-reply:' || NEW.id, p_post_id => NEW.id);
  end if;

  for v_target in
    select t from private.mentioned(NEW.content) t
    except
    select t from private.mentioned(case when TG_OP = 'UPDATE' then OLD.content end) t
  loop
    continue when v_target = v_parent;
    continue when not private.sees(v_target, NEW.account_id);
    continue when v_root is not null and not private.sees(v_target, v_root);
    perform private.notify(v_target, NEW.account_id, 'MENTION',
      v_payload || jsonb_build_object('message', 'Mentioned you', 'subjectTitle', 'a post'),
      'mention:post:' || NEW.id || ':' || v_target, p_post_id => NEW.id);
  end loop;
  return null;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_posts_notify AFTER INSERT OR UPDATE OF content ON public.posts FOR EACH ROW EXECUTE FUNCTION private.posts_notify();
--> statement-breakpoint
CREATE FUNCTION private.post_likes_before_insert() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_author uuid;
begin
  select p.account_id into v_author from public.posts p
  where p.id = NEW.post_id and p.deleted_at is null and private.sees_post(p.id);
  if not found then
    raise exception 'POST_GONE';
  end if;
  if v_author = NEW.account_id then
    raise exception 'You cannot like your own post';
  end if;
  NEW.created_at := now();
  return NEW;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_post_likes_before_insert BEFORE INSERT ON public.post_likes FOR EACH ROW EXECUTE FUNCTION private.post_likes_before_insert();
--> statement-breakpoint
CREATE FUNCTION private.post_likes_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_post_id uuid := coalesce(NEW.post_id, OLD.post_id);
  v_author uuid;
  v_count integer;
  v_latest uuid;
  v_payload jsonb;
begin
  update public.posts
  set likes_count = greatest(likes_count + case when TG_OP = 'INSERT' then 1 else -1 end, 0)
  where id = v_post_id
  returning account_id, likes_count into v_author, v_count;
  if not found then
    return null;
  end if;

  v_payload := jsonb_build_object(
    'count', v_count, 'message', 'Liked your post', 'subjectHref', '/post/' || v_post_id
  );
  if TG_OP = 'INSERT' then
    perform private.notify(v_author, NEW.account_id, 'POST_LIKE', v_payload,
      'post-like:' || v_post_id, p_post_id => v_post_id);
    return null;
  end if;

  select l.account_id into v_latest
  from public.post_likes l
  where l.post_id = v_post_id
    and not exists (
      select 1 from public.account_mutes m
      where m.muter_id = v_author and m.muted_id = l.account_id
    )
    and not exists (
      select 1 from public.account_blocks b
      where (b.blocker_id = v_author and b.blocked_id = l.account_id)
         or (b.blocker_id = l.account_id and b.blocked_id = v_author)
    )
  order by l.created_at desc, l.account_id
  limit 1;
  if v_latest is null then
    perform private.unnotify(v_author, 'post-like:' || v_post_id);
  else
    update public.notifications
    set actor_id = v_latest, payload = v_payload
    where user_id = v_author and dedupe_key = 'post-like:' || v_post_id;
  end if;
  return null;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_post_likes_after_change AFTER INSERT OR DELETE ON public.post_likes FOR EACH ROW EXECUTE FUNCTION private.post_likes_after_change();
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.posts_before_update(), private.posts_count_replies(), private.posts_notify(), private.post_likes_before_insert(), private.post_likes_after_change() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION public.create_post(p_post jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid := private.viewer_id();
  v_id uuid := coalesce((p_post->>'id')::uuid, gen_random_uuid());
  v_parent_id uuid := (p_post->>'parentId')::uuid;
  v_review uuid := (p_post->>'reviewId')::uuid;
  v_series_review uuid := (p_post->>'seriesReviewId')::uuid;
  v_list uuid := (p_post->>'listId')::uuid;
  v_content text := btrim(coalesce(p_post->>'content', ''), E' \t\r\n');
  v_media jsonb := coalesce(p_post->'media', '[]'::jsonb);
  v_tags jsonb := coalesce(p_post->'tags', '[]'::jsonb);
  v_root uuid;
  v_owner uuid;
  v_claimed integer;
begin
  if v_account is null or not exists (
    select 1 from public.accounts a where a.id = v_account and a.is_active
  ) then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('post:' || v_account, 0));

  select p.account_id into v_owner from public.posts p where p.id = v_id;
  if found then
    if v_owner = v_account then
      return v_id;
    end if;
    raise exception 'POST_GONE';
  end if;

  if v_content = '' and jsonb_array_length(v_media) = 0 then
    raise exception 'POST_EMPTY';
  end if;
  if jsonb_array_length(v_media) > 4 or jsonb_array_length(v_tags) > 4 then
    raise exception 'POST_TOO_MUCH';
  end if;

  if v_parent_id is not null then
    select coalesce(p.root_id, p.id) into v_root from public.posts p
    where p.id = v_parent_id and p.deleted_at is null
    for update;
    if not found or not private.sees_post(v_parent_id) then
      raise exception 'POST_GONE';
    end if;
  end if;

  if (v_review is not null and not exists (
      select 1 from public.reviews r
      where r.id = v_review and r.account_id = v_account and r.tmdb_id is not null))
    or (v_series_review is not null and not exists (
      select 1 from public.account_series_reviews r
      where r.id = v_series_review and r.account_id = v_account))
    or (v_list is not null and not exists (
      select 1 from public.lists l where l.id = v_list and l.account_id = v_account))
  then
    raise exception 'POST_ATTACHMENT_GONE';
  end if;

  insert into public.posts (id, account_id, parent_id, root_id, content, is_spoiler, review_id, series_review_id, list_id)
  values (v_id, v_account, v_parent_id, v_root, v_content,
    coalesce((p_post->>'isSpoiler')::boolean, false), v_review, v_series_review, v_list);

  update public.post_media m
  set post_id = v_id, position = given.place, alt = btrim(coalesce(given.item->>'alt', ''))
  from jsonb_array_elements(v_media) with ordinality as given(item, place)
  where m.id = (given.item->>'id')::uuid and m.account_id = v_account and m.post_id is null;
  get diagnostics v_claimed = row_count;
  if v_claimed <> jsonb_array_length(v_media) then
    raise exception 'POST_PICTURE_GONE';
  end if;

  insert into public.post_tags (post_id, kind, tmdb_id, name, image_path, position)
  select v_id, given.item->>'kind', (given.item->>'tmdbId')::integer,
    given.item->>'name', given.item->>'imagePath', given.place
  from jsonb_array_elements(v_tags) with ordinality as given(item, place)
  on conflict do nothing;

  return v_id;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.remove_post(p_post_id uuid) RETURNS text[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_keys text[];
  v_next uuid := p_post_id;
  v_parent uuid;
begin
  perform 1 from public.posts p where p.id = p_post_id for update;

  with gone as (delete from public.post_media m where m.post_id = p_post_id returning m.key)
  select coalesce(array_agg(g.key), '{}') into v_keys from gone g;

  delete from public.post_likes where post_id = p_post_id;
  delete from public.post_tags where post_id = p_post_id;
  delete from public.notifications where post_id = p_post_id;
  update public.posts
  set content = '', is_spoiler = false, review_id = null, series_review_id = null,
    list_id = null, deleted_at = now()
  where id = p_post_id;

  while v_next is not null loop
    v_parent := null;
    delete from public.posts p
    where p.id = v_next and p.deleted_at is not null
      and not exists (select 1 from public.posts r where r.parent_id = p.id)
    returning p.parent_id into v_parent;
    v_next := v_parent;
  end loop;
  return v_keys;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION public.delete_post(p_post_id uuid) RETURNS text[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not exists (
    select 1 from public.posts p
    where p.id = p_post_id and p.account_id = private.viewer_id() and p.deleted_at is null
  ) then
    raise exception 'POST_GONE';
  end if;
  return private.remove_post(p_post_id);
end;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.remove_post(uuid) FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.create_post(jsonb), public.delete_post(uuid) FROM PUBLIC, anon;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.create_post(jsonb), public.delete_post(uuid) TO authenticated;
