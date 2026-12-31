ALTER TABLE public.review_replies ADD COLUMN edited_at timestamp with time zone;
--> statement-breakpoint
REVOKE INSERT ON TABLE public.review_replies FROM authenticated;
--> statement-breakpoint
GRANT INSERT ON TABLE public.review_replies TO authenticated;
--> statement-breakpoint
GRANT UPDATE (content) ON TABLE public.review_replies TO authenticated;
--> statement-breakpoint
CREATE FUNCTION private.review_replies_before_write() RETURNS trigger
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
REVOKE ALL ON FUNCTION private.review_replies_before_write() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE TRIGGER trg_review_replies_before_write BEFORE INSERT OR UPDATE ON public.review_replies FOR EACH ROW EXECUTE FUNCTION private.review_replies_before_write();
--> statement-breakpoint
CREATE POLICY review_replies_update ON public.review_replies FOR UPDATE TO authenticated
  USING (account_id = (SELECT private.viewer_id()))
  WITH CHECK (account_id = (SELECT private.viewer_id()));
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
      'subjectHref', '/movie/' || v_review.tmdb_id || '?review=' || v_author,
      'reviewId', v_review.id
    ),
    'review-reply:' || NEW.id, null, v_review.id);

  perform private.notify_mentions(
    NEW.account_id, NEW.review_id, 'reply:' || NEW.id, NEW.content, null, v_review.account_id
  );
  return null;
end;
$$;
--> statement-breakpoint
DROP TRIGGER trg_review_replies_after_change ON public.review_replies;
--> statement-breakpoint
CREATE TRIGGER trg_review_replies_after_change AFTER INSERT OR DELETE OR UPDATE OF content ON public.review_replies FOR EACH ROW EXECUTE FUNCTION private.review_replies_after_change();
