DROP POLICY review_replies_insert ON public.review_replies;
--> statement-breakpoint
CREATE POLICY review_replies_insert ON public.review_replies FOR INSERT TO authenticated
  WITH CHECK (
    account_id = (SELECT private.viewer_id())
    AND EXISTS (
      SELECT 1 FROM public.reviews r
      WHERE r.id = review_replies.review_id
        AND r.tmdb_id IS NOT NULL
        AND r.account_id <> (SELECT private.viewer_id())
    )
  );
--> statement-breakpoint
CREATE OR REPLACE FUNCTION private.notify_mentions(p_actor_id uuid, p_review_id uuid, p_source text, p_content text, p_previous text, p_skip_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_review public.reviews%rowtype;
  v_list public.lists%rowtype;
  v_author text;
  v_owner text;
  v_href text;
  v_title text;
  v_target uuid;
  v_reply text;
begin
  select * into v_review from public.reviews where id = p_review_id;
  if not found then
    return;
  end if;

  select coalesce(a.username, a.id::text) into v_author from public.accounts a where a.id = v_review.account_id;
  if v_review.tmdb_id is not null then
    v_title := v_review.title;
    v_href := '/movie/' || v_review.tmdb_id || '?review=' || v_author;
    if p_source like 'reply:%' then
      v_reply := substr(p_source, 7);
      v_href := v_href || '&reply=' || v_reply;
    end if;
  else
    select * into v_list from public.lists where id = v_review.list_id;
    select coalesce(a.username, a.id::text) into v_owner from public.accounts a where a.id = v_list.account_id;
    v_title := v_list.title;
    v_href := '/account/' || v_owner || '/lists/' || v_list.slug;
  end if;

  for v_target in
    select t from private.mentioned(p_content) t
    except
    select t from private.mentioned(p_previous) t
  loop
    continue when v_target = p_skip_id;
    continue when not private.sees(v_target, v_review.account_id);
    continue when v_review.list_id is not null and not (
      private.sees(v_target, v_list.account_id)
      and (not v_list.is_private or v_target = v_list.account_id)
    );

    perform private.notify(v_target, p_actor_id, 'MENTION',
      jsonb_build_object(
        'message', 'Mentioned you',
        'subjectTitle', v_title,
        'subjectHref', v_href,
        'reviewId', v_review.id,
        'replyId', v_reply
      ),
      'mention:' || p_source || ':' || v_target, v_review.list_id, v_review.id);
  end loop;
end;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION private.review_replies_after_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_review public.reviews%rowtype;
  v_author text;
  v_target uuid;
begin
  if TG_OP = 'DELETE' then
    select account_id into v_target from public.reviews where id = OLD.review_id;
    if found then
      perform private.unnotify(v_target, 'review-reply:' || OLD.id);
    end if;
    for v_target in select t from private.mentioned(OLD.content) t loop
      perform private.unnotify(v_target, 'mention:reply:' || OLD.id || ':' || v_target);
    end loop;
    return null;
  end if;

  select * into v_review from public.reviews where id = NEW.review_id;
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
      NEW.account_id, NEW.review_id, 'reply:' || NEW.id, NEW.content, OLD.content, v_review.account_id
    );
    return null;
  end if;

  select coalesce(a.username, a.id::text) into v_author from public.accounts a where a.id = v_review.account_id;

  perform private.notify(v_review.account_id, NEW.account_id, 'REVIEW_REPLY',
    jsonb_build_object(
      'message', 'Replied to your review',
      'subjectTitle', v_review.title,
      'subjectHref', '/movie/' || v_review.tmdb_id || '?review=' || v_author || '&reply=' || NEW.id,
      'reviewId', v_review.id,
      'replyId', NEW.id
    ),
    'review-reply:' || NEW.id, null, v_review.id);

  perform private.notify_mentions(
    NEW.account_id, NEW.review_id, 'reply:' || NEW.id, NEW.content, null, v_review.account_id
  );
  return null;
end;
$$;
