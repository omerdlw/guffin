import { useTask } from "@/lib/feedback";
import {
  type FormEvent,
  type JSX,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { globalEvents } from "@omerdlw/core/events";
import { useLoad } from "@omerdlw/core/hooks";
import { Avatar, Button, Textarea } from "@omerdlw/ui-sdk";
import { useOpenSignIn } from "@/features/auth/provider";
import { useAccount } from "@/features/account/provider";
import { useConfirm } from "@/design/dock/confirm";
import { titleHref } from "@guffin/shared/lib/site";
import {
  deleteReplyAction,
  editReplyAction,
  getReplyThreadAction,
  postReplyAction,
  searchMentionsAction,
} from "@/features/reviews/actions";
import {
  describeReplies,
  findMentionQuery,
  getReplyValidationError,
  insertMention,
  type MentionCandidate,
  type MovieReview,
  rankMentions,
  REPLY_COUNTER_FROM,
  REPLY_MAX_LENGTH,
  REVIEW_EVENTS,
  type ReplyFocus,
  type ReplyThread,
} from "@guffin/shared/features/reviews/model";
import {
  DELETE_REPLY_PROMPT,
  isSubmitKey,
  type ReplyAuthor,
  ReplyRow,
  SendingRow,
} from "./row";
import {
  isSameTitle,
  openReplyPanel,
  REPLIES_PARAM,
  REPLY_PARAM,
  type ReviewedTitle,
  useReplyPanel,
} from "./panel";
import { cn } from "@/design/tokens";
import { SURFACE_PANEL, SURFACE_STACK } from "@/design/dock/surface";
import { Icon } from "@/design/primitives/icon";
import { tipProps } from "@/design/primitives/tip";

interface Sending {
  content: string;
  key: string;
}

const MENTION_DELAY_MS = 150;

function useMentionSearch(
  query: string | null,
  enabled: boolean,
): MentionCandidate[] {
  const [found, setFound] = useState<{
    people: MentionCandidate[];
    query: string;
  } | null>(null);

  useEffect(() => {
    if (!enabled || !query) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchMentionsAction(query)
        .then((result) => {
          if (!cancelled && result.success) {
            setFound({ people: result.people, query });
          }
        })
        .catch(() => {});
    }, MENTION_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled, query]);

  return found && found.query === query ? found.people : [];
}

function MentionList({
  active,
  id,
  onPick,
  people,
}: {
  active: number;
  id: string;
  onPick: (person: MentionCandidate) => void;
  people: MentionCandidate[];
}): JSX.Element {
  return (
    <ul
      aria-label="People to mention"
      className={cn(SURFACE_PANEL, "flex flex-col overflow-hidden py-1.5")}
      id={id}
      role="listbox"
    >
      {people.map((person, index) => (
        <li
          aria-selected={index === active}
          className={cn(
            "flex cursor-pointer items-center gap-2 px-4 py-1.5",
            index === active && "bg-ui-control",
          )}
          id={`${id}-${index}`}
          key={person.id}
          role="option"
          onMouseDown={(event) => {
            event.preventDefault();
            onPick(person);
          }}
        >
          <Avatar
            className="size-5"
            name={person.displayName}
            src={person.avatarUrl}
          />
          <span className="truncate text-ui-lg text-ui-foreground">
            {person.displayName}
          </span>
          <span className="truncate text-ui-sm text-ui-foreground-muted">
            @{person.username}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ReplyComposer({
  caret,
  author,
  content,
  end,
  field,
  onCaret,
  onInsert,
  onSubmit,
  onType,
  participants,
  signedIn,
  start,
  viewerId,
}: {
  author: string;
  caret: number;
  content: string;
  end: ReactNode;
  field: RefObject<HTMLTextAreaElement | null>;
  onCaret: (caret: number) => void;
  onInsert: (content: string, caret: number) => void;
  onSubmit: () => void;
  onType: (content: string, caret: number) => void;
  participants: MentionCandidate[];
  signedIn: boolean;
  start: ReactNode;
  viewerId: string | null;
}): JSX.Element {
  const openSignIn = useOpenSignIn();
  const listId = useId();
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [picked, setPicked] = useState({ index: 0, query: "" });
  const mention = signedIn ? findMentionQuery(content, caret) : null;
  const open = mention !== null && mention.start !== dismissed;
  const remote = useMentionSearch(
    open && mention ? mention.query : null,
    signedIn,
  );
  const people =
    open && mention
      ? rankMentions(mention.query, [...participants, ...remote], {
          exclude: viewerId,
        })
      : [];
  const showing = mention !== null && people.length > 0;
  const active =
    showing && mention && picked.query === mention.query
      ? Math.min(picked.index, people.length - 1)
      : 0;
  const problem = getReplyValidationError(content);
  const left = REPLY_MAX_LENGTH - content.trim().length;

  const pick = (person: MentionCandidate) => {
    if (!mention) return;
    const next = insertMention(content, mention, person.username);
    onInsert(next.text, next.caret);
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!signedIn) {
      openSignIn();
      return;
    }
    if (problem) return;
    onSubmit();
  };

  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (showing && mention && !isSubmitKey(event)) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setPicked({
          index: (active + step + people.length) % people.length,
          query: mention.query,
        });
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pick(people[active]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setDismissed(mention.start);
        return;
      }
    }
    if (isSubmitKey(event)) {
      event.preventDefault();
      submit();
    }
  };

  const track = (target: HTMLTextAreaElement) =>
    onCaret(target.selectionStart ?? target.value.length);

  return (
    <>
      {showing ? (
        <MentionList
          active={active}
          id={listId}
          onPick={pick}
          people={people}
        />
      ) : null}
      <form
        className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-2.5"
        onSubmit={submit}
      >
        <span className="flex">{start}</span>
        <Textarea
          aria-activedescendant={showing ? `${listId}-${active}` : undefined}
          aria-autocomplete="list"
          aria-controls={showing ? listId : undefined}
          aria-expanded={showing}
          aria-label="Reply"
          maxLength={REPLY_MAX_LENGTH}
          maxRows={6}
          onBlur={() => setDismissed(mention ? mention.start : null)}
          onChange={(event) =>
            onType(
              event.target.value,
              event.target.selectionStart ?? event.target.value.length,
            )
          }
          onClick={(event) => track(event.currentTarget)}
          onFocus={() => setDismissed(null)}
          onKeyDown={keyDown}
          onKeyUp={(event) => {
            if (!showing && event.key.startsWith("Arrow")) {
              track(event.currentTarget);
            }
          }}
          placeholder={`Reply to ${author}`}
          ref={field}
          role="combobox"
          rows={1}
          value={content}
          width="full"
        />
        <span className="flex flex-col items-center gap-1">
          {REPLY_MAX_LENGTH - left >= REPLY_COUNTER_FROM ? (
            <span
              aria-live="polite"
              className="text-ui-xs text-ui-foreground-muted tabular-nums"
            >
              {left}
            </span>
          ) : null}
          {content.trim() || !end ? (
            <Button
              {...tipProps("Send", { kind: "control" })}
              aria-label="Send reply"
              disabled={signedIn && Boolean(problem)}
              icon
              intent={content.trim() ? "primary" : "neutral"}
              type="submit"
            >
              <Icon icon="solar:arrow-up-linear" size={18} />
            </Button>
          ) : (
            end
          )}
        </span>
      </form>
    </>
  );
}

export function ReviewReplies({
  end,
  focus,
  review,
  start,
  subject,
  viewerId,
}: {
  end: ReactNode;
  focus: ReplyFocus;
  review: MovieReview;
  start: ReactNode;
  subject: ReviewedTitle;
  viewerId: string | null;
}): JSX.Element {
  const confirm = useConfirm();
  const { account } = useAccount();
  const { host } = useReplyPanel();
  const field = useRef<HTMLTextAreaElement | null>(null);
  const placeCaret = useRef<number | null>(null);
  const [content, setContent] = useState("");
  const [caret, setCaret] = useState(0);
  const [sending, setSending] = useState<Sending[]>([]);
  const [local, setLocal] = useState<ReplyThread | null>(null);
  const loaded = useLoad(
    `${review.id}:${focus.replyId ?? ""}:${focus.from ?? ""}`,
    () => getReplyThreadAction(review.id, focus),
    {
      fallback: "Couldn't load replies. Please try again",
      name: "Reply thread",
      stale: true,
    },
  );
  const posting = useTask({
    fallback: "Couldn't post your reply. Please try again",
    name: "ReviewReplies post",
  });
  const editing = useTask({
    fallback: "Couldn't save your reply. Please try again",
    name: "ReviewReplies edit",
  });
  const removal = useTask({
    fallback: "Couldn't delete this reply. Please try again",
    name: "ReviewReplies delete",
  });

  useLayoutEffect(() => {
    const at = placeCaret.current;
    const element = field.current;
    if (at === null || !element) return;
    placeCaret.current = null;
    element.focus();
    element.setSelectionRange(at, at);
  });

  const served = loaded.status === "ready" ? loaded.data : null;
  const thread: ReplyThread | null =
    local ??
    (served
      ? { focus: served.focus, mine: served.mine, total: served.total }
      : null);
  const mine = thread?.mine ?? null;
  const linked = thread?.focus ?? null;
  const total = thread?.total ?? 0;
  const isOwner = viewerId !== null && viewerId === review.author.id;

  const me: ReplyAuthor = {
    avatarUrl: account?.avatarUrl ?? null,
    displayName: account?.displayName || account?.username || "You",
    id: viewerId ?? "",
    username: account?.username ?? "",
  };

  const { avatarUrl, displayName, id, username } = review.author;
  const participants: MentionCandidate[] = [
    { avatarUrl, displayName, id, username },
  ];

  const announce = () =>
    globalEvents.emit(REVIEW_EVENTS.CHANGE, {
      reason: "reply",
      reviewId: review.id,
    });

  const write = (next: string, at: number) => {
    setContent(next);
    setCaret(at);
  };

  const insert = (next: string, at: number) => {
    write(next, at);
    placeCaret.current = at;
  };

  const post = async () => {
    const text = content.trim();
    const key = `${Date.now()}:${sending.length}`;
    setSending((current) => [...current, { content: text, key }]);
    write("", 0);
    const result = await posting.run(() => postReplyAction(review.id, text), {
      key,
    });
    setSending((current) => current.filter((item) => item.key !== key));
    if (!result) {
      setContent((current) => (current.trim() ? current : text));
      return;
    }
    setLocal({ focus: linked, mine: result.reply, total: total + 1 });
    announce();
  };

  const save = async (next: string): Promise<boolean> => {
    if (!mine) return false;
    const result = await editing.run(() => editReplyAction(mine.id, next), {
      key: mine.id,
    });
    if (!result) return false;
    setLocal({ focus: linked, mine: result.reply, total });
    announce();
    return true;
  };

  const discard = async (id: string): Promise<boolean> => {
    if (!(await confirm(DELETE_REPLY_PROMPT))) return false;
    const result = await removal.run(() => deleteReplyAction(id), { key: id });
    return Boolean(result);
  };

  const remove = async () => {
    if (!mine || !(await discard(mine.id))) return;
    setLocal({
      focus: linked?.id === mine.id ? null : linked,
      mine: null,
      total: Math.max(0, total - 1),
    });
    announce();
    const fresh = await getReplyThreadAction(review.id, focus).catch(
      () => null,
    );
    if (fresh?.success) {
      setLocal({ focus: fresh.focus, mine: fresh.mine, total: fresh.total });
    }
  };

  const removeLinked = async () => {
    if (!linked || !(await discard(linked.id))) return;
    setLocal({ focus: null, mine, total: Math.max(0, total - 1) });
    announce();
  };

  const showAll = isSameTitle(host, subject);
  const allHref = `${titleHref(subject.media, subject.id)}?${REPLIES_PARAM}=${encodeURIComponent(username)}${linked ? `&${REPLY_PARAM}=${linked.id}` : ""}`;
  const showLinked = linked !== null && linked.id !== mine?.id;

  return (
    <section aria-label="Replies" className={SURFACE_STACK}>
      {total > 0 || loaded.status === "error" ? (
        <div className="flex min-h-ui-sm items-center justify-between gap-3 px-2">
          <span className="text-ui-sm font-semibold text-ui-foreground-muted">
            {loaded.status === "error" && !thread
              ? loaded.error
              : describeReplies(total)}
          </span>
          {total > 0 ? (
            showAll ? (
              <Button
                className="text-ui-foreground-muted"
                intent="ghost"
                size="sm"
                onClick={() =>
                  openReplyPanel({ ...subject, focusId: linked?.id, review })
                }
              >
                See all
              </Button>
            ) : (
              <Button
                className="text-ui-foreground-muted"
                href={allHref}
                intent="ghost"
                size="sm"
              >
                See all
              </Button>
            )
          ) : null}
        </div>
      ) : null}
      {mine || showLinked || sending.length > 0 ? (
        <ul
          aria-live="polite"
          className="flex flex-col [&>li]:rounded-ui-md [&>li]:px-2"
        >
          {showLinked && linked ? (
            <ReplyRow
              deleting={removal.busy(linked.id)}
              highlight
              key={linked.id}
              onDelete={
                isOwner || linked.author.id === viewerId
                  ? () => void removeLinked()
                  : undefined
              }
              reply={linked}
            />
          ) : null}
          {mine ? (
            <ReplyRow
              deleting={removal.busy(mine.id)}
              key={mine.id}
              onDelete={() => void remove()}
              onSave={save}
              reply={mine}
              saving={editing.busy(mine.id)}
            />
          ) : null}
          {sending.map((item) => (
            <SendingRow author={me} content={item.content} key={item.key} />
          ))}
        </ul>
      ) : null}
      {isOwner ? null : (
        <ReplyComposer
          author={displayName}
          end={end}
          start={start}
          caret={caret}
          content={content}
          field={field}
          onCaret={setCaret}
          onInsert={insert}
          onSubmit={() => void post()}
          onType={write}
          participants={participants}
          signedIn={viewerId !== null}
          viewerId={viewerId}
        />
      )}
    </section>
  );
}
