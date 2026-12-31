ALTER TABLE public.account_series_reviews ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid();
--> statement-breakpoint
ALTER TABLE public.account_series_reviews ADD CONSTRAINT account_series_reviews_id_key UNIQUE (id);
--> statement-breakpoint
CREATE TRIGGER trg_account_series_reviews_keys BEFORE UPDATE ON public.account_series_reviews FOR EACH ROW EXECUTE FUNCTION private.forbid_column_change('id', 'account_id', 'tmdb_id');
--> statement-breakpoint
CREATE INDEX idx_account_series_reviews_title ON public.account_series_reviews (tmdb_id, updated_at DESC);
--> statement-breakpoint
CREATE INDEX idx_account_series_reviews_content_trgm ON public.account_series_reviews USING gin (content extensions.gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX idx_account_series_reviews_title_trgm ON public.account_series_reviews USING gin (title extensions.gin_trgm_ops);
--> statement-breakpoint
ALTER TABLE public.review_replies
  ALTER COLUMN review_id DROP NOT NULL,
  ADD COLUMN series_review_id uuid REFERENCES public.account_series_reviews(id) ON DELETE CASCADE,
  ADD CONSTRAINT review_replies_one_review_check CHECK (num_nonnulls(review_id, series_review_id) = 1);
--> statement-breakpoint
CREATE INDEX review_replies_series_review_idx ON public.review_replies (series_review_id, created_at, id) WHERE series_review_id IS NOT NULL;
--> statement-breakpoint
GRANT INSERT (series_review_id) ON TABLE public.review_replies TO authenticated;
--> statement-breakpoint
ALTER TABLE public.notifications ADD COLUMN series_review_id uuid REFERENCES public.account_series_reviews(id) ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX idx_notifications_series_review ON public.notifications (series_review_id) WHERE series_review_id IS NOT NULL;
--> statement-breakpoint
ALTER TABLE public.account_reports ADD COLUMN series_review_id uuid REFERENCES public.account_series_reviews(id) ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX account_reports_series_review_idx ON public.account_reports (series_review_id) WHERE series_review_id IS NOT NULL;
--> statement-breakpoint
DROP POLICY review_replies_select ON public.review_replies;
--> statement-breakpoint
CREATE POLICY review_replies_select ON public.review_replies FOR SELECT
  USING (
    CASE WHEN series_review_id IS NULL
      THEN EXISTS (SELECT 1 FROM public.reviews r WHERE r.id = review_replies.review_id)
      ELSE EXISTS (SELECT 1 FROM public.account_series_reviews r WHERE r.id = review_replies.series_review_id)
    END
  );
--> statement-breakpoint
DROP POLICY review_replies_insert ON public.review_replies;
--> statement-breakpoint
CREATE POLICY review_replies_insert ON public.review_replies FOR INSERT TO authenticated
  WITH CHECK (
    account_id = (SELECT private.viewer_id())
    AND CASE WHEN series_review_id IS NULL
      THEN EXISTS (
        SELECT 1 FROM public.reviews r
        WHERE r.id = review_replies.review_id
          AND r.tmdb_id IS NOT NULL
          AND r.account_id <> (SELECT private.viewer_id())
      )
      ELSE EXISTS (
        SELECT 1 FROM public.account_series_reviews r
        WHERE r.id = review_replies.series_review_id
          AND r.account_id <> (SELECT private.viewer_id())
      )
    END
  );
--> statement-breakpoint
DROP POLICY review_replies_delete ON public.review_replies;
--> statement-breakpoint
CREATE POLICY review_replies_delete ON public.review_replies FOR DELETE TO authenticated
  USING (
    account_id = (SELECT private.viewer_id())
    OR EXISTS (
      SELECT 1 FROM public.reviews r
      WHERE r.id = review_replies.review_id AND r.account_id = (SELECT private.viewer_id())
    )
    OR EXISTS (
      SELECT 1 FROM public.account_series_reviews r
      WHERE r.id = review_replies.series_review_id AND r.account_id = (SELECT private.viewer_id())
    )
  );
--> statement-breakpoint
CREATE OR REPLACE FUNCTION private.review_replies_before_write() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  NEW.content := btrim(NEW.content);
  if TG_OP = 'INSERT' then
    NEW.created_at := now();
    NEW.edited_at := null;
    return NEW;
  end if;

  NEW.id := OLD.id;
  NEW.review_id := OLD.review_id;
  NEW.series_review_id := OLD.series_review_id;
  NEW.account_id := OLD.account_id;
  NEW.created_at := OLD.created_at;
  if NEW.content is distinct from OLD.content then
    NEW.edited_at := now();
  else
    NEW.edited_at := OLD.edited_at;
  end if;
  return NEW;
end;
$$;
--> statement-breakpoint
DROP FUNCTION private.notify(uuid, uuid, text, jsonb, text, uuid, uuid);
--> statement-breakpoint
CREATE FUNCTION private.notify(p_user_id uuid, p_actor_id uuid, p_type text, p_payload jsonb, p_dedupe_key text, p_list_id uuid DEFAULT NULL::uuid, p_review_id uuid DEFAULT NULL::uuid, p_series_review_id uuid DEFAULT NULL::uuid) RETURNS void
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

  INSERT INTO public.notifications (user_id, actor_id, type, payload, dedupe_key, list_id, review_id, series_review_id)
  VALUES (p_user_id, p_actor_id, p_type, coalesce(p_payload, '{}'::jsonb), p_dedupe_key, p_list_id, p_review_id, p_series_review_id)
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL
  DO UPDATE SET
    actor_id         = EXCLUDED.actor_id,
    type             = EXCLUDED.type,
    payload          = EXCLUDED.payload,
    list_id          = EXCLUDED.list_id,
    review_id        = EXCLUDED.review_id,
    series_review_id = EXCLUDED.series_review_id,
    read             = false,
    read_at          = NULL,
    created_at       = now();
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.notify(uuid, uuid, text, jsonb, text, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION private.title_review(p_id uuid) RETURNS TABLE(review_id uuid, series_review_id uuid, account_id uuid, title text, href text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT r.id, NULL::uuid, r.account_id, r.title,
         '/movie/' || r.tmdb_id || '?review=' || coalesce(a.username, a.id::text)
  FROM public.reviews r
  JOIN public.accounts a ON a.id = r.account_id
  WHERE r.id = p_id AND r.tmdb_id IS NOT NULL
  UNION ALL
  SELECT NULL::uuid, r.id, r.account_id, r.title,
         '/series/' || r.tmdb_id || '?review=' || coalesce(a.username, a.id::text)
  FROM public.account_series_reviews r
  JOIN public.accounts a ON a.id = r.account_id
  WHERE r.id = p_id;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.title_review(uuid) FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION private.notify_mentions(p_actor_id uuid, p_review_id uuid, p_source text, p_content text, p_previous text, p_skip_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_review record;
  v_list public.lists%rowtype;
  v_owner text;
  v_href text;
  v_target uuid;
  v_reply text;
begin
  select * into v_review from private.title_review(p_review_id);
  if found then
    v_href := v_review.href;
    if p_source like 'reply:%' then
      v_reply := substr(p_source, 7);
      v_href := v_href || '&reply=' || v_reply;
    end if;
  else
    select l.* into v_list
    from public.reviews r join public.lists l on l.id = r.list_id
    where r.id = p_review_id;
    if not found then
      return;
    end if;
    select r.id as review_id, null::uuid as series_review_id, r.account_id,
           v_list.title as title, null::text as href
    into v_review
    from public.reviews r where r.id = p_review_id;
    select coalesce(a.username, a.id::text) into v_owner from public.accounts a where a.id = v_list.account_id;
    v_href := '/account/' || v_owner || '/lists/' || v_list.slug;
  end if;

  for v_target in
    select t from private.mentioned(p_content) t
    except
    select t from private.mentioned(p_previous) t
  loop
    continue when v_target = p_skip_id;
    continue when not private.sees(v_target, v_review.account_id);
    continue when v_list.id is not null and not (
      private.sees(v_target, v_list.account_id)
      and (not v_list.is_private or v_target = v_list.account_id)
    );

    perform private.notify(v_target, p_actor_id, 'MENTION',
      jsonb_build_object(
        'message', 'Mentioned you',
        'subjectTitle', v_review.title,
        'subjectHref', v_href,
        'reviewId', p_review_id,
        'replyId', v_reply
      ),
      'mention:' || p_source || ':' || v_target, v_list.id, v_review.review_id, v_review.series_review_id);
  end loop;
end;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION private.review_replies_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_id uuid := case when TG_OP = 'DELETE'
    then coalesce(OLD.review_id, OLD.series_review_id)
    else coalesce(NEW.review_id, NEW.series_review_id) end;
  v_review record;
  v_target uuid;
begin
  select * into v_review from private.title_review(v_id);

  if TG_OP = 'DELETE' then
    if found then
      perform private.unnotify(v_review.account_id, 'review-reply:' || OLD.id);
    end if;
    for v_target in select t from private.mentioned(OLD.content) t loop
      perform private.unnotify(v_target, 'mention:reply:' || OLD.id || ':' || v_target);
    end loop;
    return null;
  end if;

  if not found then
    return null;
  end if;

  if TG_OP = 'UPDATE' then
    if NEW.content is not distinct from OLD.content then
      return null;
    end if;
    for v_target in
      select t from private.mentioned(OLD.content) t
      except
      select t from private.mentioned(NEW.content) t
    loop
      perform private.unnotify(v_target, 'mention:reply:' || NEW.id || ':' || v_target);
    end loop;
    perform private.notify_mentions(
      NEW.account_id, v_id, 'reply:' || NEW.id, NEW.content, OLD.content, v_review.account_id
    );
    return null;
  end if;

  perform private.notify(v_review.account_id, NEW.account_id, 'REVIEW_REPLY',
    jsonb_build_object(
      'message', 'Replied to your review',
      'subjectTitle', v_review.title,
      'subjectHref', v_review.href || '&reply=' || NEW.id,
      'reviewId', v_id,
      'replyId', NEW.id
    ),
    'review-reply:' || NEW.id, null, v_review.review_id, v_review.series_review_id);

  perform private.notify_mentions(
    NEW.account_id, v_id, 'reply:' || NEW.id, NEW.content, null, v_review.account_id
  );
  return null;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.series_reviews_mentions() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform private.notify_mentions(
    NEW.account_id, NEW.id, 'review:' || NEW.id, NEW.content,
    case when TG_OP = 'UPDATE' then OLD.content end, null
  );
  return null;
end;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.series_reviews_mentions() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE TRIGGER trg_account_series_reviews_mentions AFTER INSERT OR UPDATE OF content ON public.account_series_reviews FOR EACH ROW EXECUTE FUNCTION private.series_reviews_mentions();
