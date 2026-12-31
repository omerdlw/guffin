CREATE TABLE public.moderators (
  account_id uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE public.account_suspensions (
  account_id uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  moderator_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT account_suspensions_reason_check CHECK (char_length(reason) <= 1000)
);
--> statement-breakpoint
CREATE INDEX account_suspensions_moderator_idx ON public.account_suspensions (moderator_id);
--> statement-breakpoint
CREATE TABLE public.moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  moderator_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  account_id uuid REFERENCES public.accounts(id) ON DELETE CASCADE,
  post_id uuid,
  report_id uuid REFERENCES public.account_reports(id) ON DELETE SET NULL,
  action text NOT NULL,
  note text NOT NULL DEFAULT '',
  content text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT moderation_actions_action_check CHECK (action IN ('dismiss', 'remove', 'suspend', 'restore')),
  CONSTRAINT moderation_actions_note_check CHECK (char_length(note) <= 1000)
);
--> statement-breakpoint
CREATE INDEX moderation_actions_account_idx ON public.moderation_actions (account_id, created_at DESC);
--> statement-breakpoint
CREATE INDEX moderation_actions_moderator_idx ON public.moderation_actions (moderator_id);
--> statement-breakpoint
CREATE INDEX moderation_actions_report_idx ON public.moderation_actions (report_id);
--> statement-breakpoint
ALTER TABLE public.moderators ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.account_suspensions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE public.moderators, public.account_suspensions, public.moderation_actions FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
ALTER TABLE public.account_reports ADD COLUMN post_id uuid REFERENCES public.posts(id) ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX account_reports_post_idx ON public.account_reports (post_id) WHERE post_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX account_reports_waiting_idx ON public.account_reports (created_at) WHERE status = 'open';
--> statement-breakpoint
ALTER TABLE public.account_reports DROP CONSTRAINT account_reports_reason_check;
--> statement-breakpoint
ALTER TABLE public.account_reports ADD CONSTRAINT account_reports_reason_check CHECK (reason = ANY (ARRAY['spam', 'harassment', 'hate', 'spoilers', 'impersonation', 'explicit', 'copyright', 'other']));
--> statement-breakpoint
CREATE FUNCTION private.may_post(p_account_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.account_suspensions s WHERE s.account_id = p_account_id);
$$;
--> statement-breakpoint
CREATE FUNCTION private.check_may_post() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not private.may_post(NEW.account_id) then
    raise exception 'SUSPENDED';
  end if;
  return NEW;
end;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_posts_may_post BEFORE INSERT ON public.posts FOR EACH ROW EXECUTE FUNCTION private.check_may_post();
--> statement-breakpoint
CREATE TRIGGER trg_posts_may_edit BEFORE UPDATE OF content ON public.posts FOR EACH ROW WHEN (NEW.deleted_at IS NULL) EXECUTE FUNCTION private.check_may_post();
--> statement-breakpoint
CREATE TRIGGER trg_post_likes_may_post BEFORE INSERT ON public.post_likes FOR EACH ROW EXECUTE FUNCTION private.check_may_post();
--> statement-breakpoint
CREATE TRIGGER trg_post_media_may_post BEFORE INSERT ON public.post_media FOR EACH ROW EXECUTE FUNCTION private.check_may_post();
--> statement-breakpoint
CREATE FUNCTION private.require_moderator(p_moderator_id uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not exists (select 1 from public.moderators m where m.account_id = p_moderator_id) then
    raise exception 'NOT_MODERATOR';
  end if;
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.dismiss_report(p_moderator_id uuid, p_report_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_report public.account_reports;
begin
  perform private.require_moderator(p_moderator_id);
  update public.account_reports r
  set status = 'dismissed', resolved_at = now()
  where r.id = p_report_id and r.status = 'open'
  returning r.* into v_report;
  if not found then
    return;
  end if;
  insert into public.moderation_actions (moderator_id, account_id, post_id, report_id, action)
  values (p_moderator_id, v_report.account_id, v_report.post_id, v_report.id, 'dismiss');
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.moderate_post(p_moderator_id uuid, p_post_id uuid, p_note text) RETURNS text[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_account uuid;
  v_content text;
begin
  perform private.require_moderator(p_moderator_id);
  select p.account_id, p.content into v_account, v_content from public.posts p
  where p.id = p_post_id and p.deleted_at is null
  for update;
  if not found then
    raise exception 'POST_GONE';
  end if;

  insert into public.moderation_actions (moderator_id, account_id, post_id, action, note, content)
  values (p_moderator_id, v_account, p_post_id, 'remove', p_note, v_content);
  update public.account_reports
  set status = 'resolved', resolved_at = now()
  where post_id = p_post_id and status = 'open';
  perform private.notify(v_account, null, 'POST_REMOVED',
    jsonb_build_object('title', 'Your post was removed', 'message', 'It broke the rules of Guffin'),
    'post-removed:' || p_post_id);
  return private.remove_post(p_post_id);
end;
$$;
--> statement-breakpoint
CREATE FUNCTION private.set_suspended(p_moderator_id uuid, p_account_id uuid, p_suspended boolean, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform private.require_moderator(p_moderator_id);
  if not p_suspended then
    delete from public.account_suspensions where account_id = p_account_id;
  else
    if exists (select 1 from public.moderators m where m.account_id = p_account_id) then
      raise exception 'MODERATOR_SUSPENDED';
    end if;
    insert into public.account_suspensions (account_id, moderator_id, reason)
    values (p_account_id, p_moderator_id, p_reason)
    on conflict do nothing;
  end if;
  if not found then
    return;
  end if;
  insert into public.moderation_actions (moderator_id, account_id, action, note)
  values (p_moderator_id, p_account_id, case when p_suspended then 'suspend' else 'restore' end, p_reason);
end;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.may_post(uuid), private.check_may_post(), private.require_moderator(uuid), private.dismiss_report(uuid, uuid), private.moderate_post(uuid, uuid, text), private.set_suspended(uuid, uuid, boolean, text) FROM PUBLIC, anon, authenticated;
