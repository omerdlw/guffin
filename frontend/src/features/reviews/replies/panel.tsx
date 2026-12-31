import { usePages, useTask } from "@/lib/feedback";
import { type JSX, useEffect, useRef, useState } from "react";
import { useDockActions } from "@omerdlw/core/dock";
import { useGlobalEvent, useLoad, useStore } from "@omerdlw/core/hooks";
import { globalEvents } from "@omerdlw/core/events";
import {
  createStore,
  report,
  toUserMessage,
  UserError,
} from "@omerdlw/core/utils";
import { Avatar, Button, Input, Select } from "@omerdlw/ui-sdk";
import { useAccount } from "@/features/account/provider";
import { reviewSurface } from "@/features/surfaces/handles";
import { useConfirm } from "@/design/dock/confirm";
import { isUuid } from "@guffin/shared/lib/params";
import {
  deleteReplyAction,
  getMemberReviewAction,
  getReplyThreadAction,
  getReviewRepliesAction,
} from "@/features/reviews/actions";
import { MentionText, type RepliesControl } from "@/features/reviews/controls";
import { useSpoiler } from "@/features/reviews/spoiler";
import {
  describeReplies,
  type MovieReview,
  REPLY_FILTERS,
  REPLY_SORTS,
  type ReplyFilter,
  type ReplyQuery,
  type ReplySort,
  REVIEW_EVENTS,
  type ReviewReply,
} from "@guffin/shared/features/reviews/model";
import { DELETE_REPLY_PROMPT, ReplyRow } from "./row";
import { Icon } from "@/design/primitives/icon";
import { cn } from "@/design/tokens";
import { SidePanel } from "@/design/primitives/side-panel";
import { Presence } from "@/motion";
import { SURFACE_TITLE } from "@/design/dock/surface";
import { Spinner } from "@/design/primitives/spinner";
import { tipProps } from "@/design/primitives/tip";

export interface ReviewedTitle {
  id: number;
  media: "movie" | "series";
}

interface ReplyPanelTarget extends ReviewedTitle {
  focusId?: string;
  review: MovieReview;
}

interface PanelState {
  host: ReviewedTitle | null;
  target: ReplyPanelTarget | null;
}

const EMPTY: PanelState = { host: null, target: null };

const panelStore = createStore<PanelState>(EMPTY, { server: EMPTY });

export const REPLIES_PARAM = "replies";

export const REPLY_PARAM = "reply";

const SEARCH_DELAY_MS = 250;

const LOAD_FAILED = "Couldn't load replies. Please try again";

export function openReplyPanel(target: ReplyPanelTarget): void {
  panelStore.publish((current) => ({ ...current, target }));
}

function closeReplyPanel(): void {
  panelStore.publish((current) => ({ ...current, target: null }));
}

export const isSameTitle = (a: ReviewedTitle | null, b: ReviewedTitle) =>
  a?.id === b.id && a.media === b.media;

export function useReplyPanel(): PanelState {
  return useStore(panelStore);
}

export function useRepliesControl(
  title: ReviewedTitle,
  review: MovieReview,
): RepliesControl {
  const open = useReplyPanel().target?.review.id === review.id;
  return {
    count: review.repliesCount,
    onOpen: () =>
      open ? closeReplyPanel() : openReplyPanel({ ...title, review }),
    open,
  };
}

function useQuery(): [
  ReplyQuery,
  string,
  (patch: Partial<ReplyQuery>) => void,
] {
  const [query, setQuery] = useState<ReplyQuery>({
    filter: "all",
    search: "",
    sort: "oldest",
  });
  const [settled, setSettled] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setSettled(query.search), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query.search]);

  const change = (patch: Partial<ReplyQuery>) =>
    setQuery((current) => ({ ...current, ...patch }));

  return [query, settled, change];
}

function useEndless(
  more: () => void,
  enabled: boolean,
): (node: HTMLLIElement | null) => void {
  const latest = useRef(more);
  useEffect(() => {
    latest.current = more;
  });
  const [node, setNode] = useState<HTMLLIElement | null>(null);

  useEffect(() => {
    if (!node || !enabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) latest.current();
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled, node]);

  return setNode;
}

function useLinkedReply(
  reviewId: string,
  focusId: string | undefined,
): ReviewReply | null {
  const loaded = useLoad(
    focusId ? `${reviewId}:${focusId}` : null,
    () =>
      getReplyThreadAction(reviewId, {
        from: null,
        replyId: focusId ?? null,
      }),
    { fallback: LOAD_FAILED, name: "Reply panel link", stale: true },
  );
  return loaded.status === "ready" ? loaded.data.focus : null;
}

function PanelHeader({ review }: { review: MovieReview }): JSX.Element {
  const { hidden } = useSpoiler(review.id, review.isSpoiler);
  return (
    <header className="flex items-start gap-3 border-b border-ui-border p-4">
      <Avatar
        className="size-9"
        name={review.author.displayName}
        src={review.author.avatarUrl}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={SURFACE_TITLE}>{review.author.displayName}</span>
        <p className="line-clamp-3 text-ui-lg text-ui-foreground-muted">
          {hidden ? "Contains spoilers" : <MentionText text={review.content} />}
        </p>
      </div>
      <Button
        {...tipProps("Close", { kind: "control" })}
        aria-label="Close replies"
        className="text-ui-foreground-muted"
        icon
        intent="ghost"
        size="sm"
        onClick={closeReplyPanel}
      >
        <Icon icon="solar:close-bold" size={14} />
      </Button>
    </header>
  );
}

function ReplyPanel({
  focusId,
  id: titleId,
  media,
  review,
  viewerId,
}: ReplyPanelTarget & { viewerId: string | null }): JSX.Element {
  const { openSurface } = useDockActions();
  const confirm = useConfirm();
  const removal = useTask({
    fallback: "Couldn't delete this reply. Please try again",
    name: "Reply panel delete",
  });
  const viewerSignedIn = viewerId !== null;
  const [query, search, change] = useQuery();
  const key = `${review.id}:${query.sort}:${query.filter}:${search.trim()}`;
  const pages = usePages<ReviewReply, string>({
    fallback: "Couldn't load more replies. Please try again",
    id: (reply) => reply.id,
    key,
    load: async (cursor) => {
      const result = await getReviewRepliesAction(review.id, {
        after: cursor,
        filter: query.filter,
        search,
        sort: query.sort,
      });
      if (!result.success) throw new UserError(result.error);
      return { items: result.items, next: result.next, total: result.total };
    },
    name: "Reply panel",
  });
  const sentinel = useEndless(pages.more, pages.hasMore && !pages.pending);
  const linkedReply = useLinkedReply(review.id, focusId);
  const [unpinned, setUnpinned] = useState<string | null>(null);
  const linked =
    linkedReply && linkedReply.id !== unpinned ? linkedReply : null;
  const filtered = query.filter !== "all" || search.trim().length > 0;

  useGlobalEvent<{ from?: string; reason?: string; reviewId?: string }>(
    REVIEW_EVENTS.CHANGE,
    (payload) => {
      if (
        payload?.reason === "reply" &&
        payload.from !== "panel" &&
        payload.reviewId === review.id
      ) {
        pages.reload();
      }
    },
  );

  const remove = async (id: string) => {
    if (!(await confirm(DELETE_REPLY_PROMPT))) return;
    const restore = pages.drop((item) => item.id === id);
    const result = await removal.run(() => deleteReplyAction(id), { key: id });
    if (!result) {
      restore();
      return;
    }
    if (id === linked?.id) setUnpinned(id);
    globalEvents.emit(REVIEW_EVENTS.CHANGE, {
      from: "panel",
      reason: "reply",
      reviewId: review.id,
    });
  };

  const canDelete = (reply: ReviewReply) =>
    viewerId !== null &&
    (reply.author.id === viewerId || review.author.id === viewerId);

  const row = (reply: ReviewReply, highlight: boolean) => (
    <ReplyRow
      deleting={removal.busy(reply.id)}
      highlight={highlight}
      key={reply.id}
      onDelete={canDelete(reply) ? () => void remove(reply.id) : undefined}
      reply={reply}
    />
  );

  const write = () =>
    void reviewSurface
      .open(openSurface, {
        target: { media, tmdbId: titleId, username: review.author.username },
      })
      .catch((error) => report("Reply panel write", error));

  const total = pages.total;
  const filters = viewerSignedIn
    ? REPLY_FILTERS
    : REPLY_FILTERS.filter((option) => option.value === "all");

  return (
    <SidePanel
      label={`Replies to ${review.author.displayName}`}
      onClose={closeReplyPanel}
    >
      <PanelHeader review={review} />
      <div className="flex flex-col gap-2 border-b border-ui-border p-4">
        <Input
          aria-label="Search replies"
          onChange={(event) => change({ search: event.target.value })}
          placeholder="Search replies or people"
          type="search"
          value={query.search}
          width="full"
        />
        <div className="grid grid-cols-2 gap-2">
          <Select<ReplySort>
            aria-label="Sort replies"
            className="min-w-0"
            onChange={(value) => change({ sort: value })}
            items={REPLY_SORTS}
            value={query.sort}
          />
          <Select<ReplyFilter>
            aria-label="Filter replies"
            className="min-w-0"
            disabled={!viewerSignedIn}
            onChange={(value) => change({ filter: value })}
            items={filters}
            value={query.filter}
          />
        </div>
        <span
          aria-live="polite"
          className="text-ui-sm text-ui-foreground-muted"
        >
          {total === null
            ? "\u00a0"
            : filtered
              ? `${total} ${total === 1 ? "match" : "matches"}`
              : describeReplies(total)}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {linked ? (
          <section
            aria-label="Linked reply"
            className="border-b border-ui-border pt-3"
          >
            <span className="px-4 text-ui-sm font-semibold text-ui-foreground-muted">
              From your notification
            </span>
            <ul className="flex flex-col">{row(linked, true)}</ul>
          </section>
        ) : null}
        {pages.loading ? (
          <div className="center py-10 text-ui-foreground-muted">
            <Spinner />
          </div>
        ) : pages.error && pages.items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <p className="text-ui-sm text-ui-foreground-muted">
              {toUserMessage(pages.error, { fallback: LOAD_FAILED })}
            </p>
            <Button intent="ghost" size="sm" onClick={pages.reload}>
              Try again
            </Button>
          </div>
        ) : pages.items.length === 0 ? (
          <p className="px-4 py-10 text-center text-ui-sm text-ui-foreground-muted">
            {filtered ? "No replies match" : "No replies yet. Be the first."}
          </p>
        ) : (
          <ul className={cn("flex flex-col py-2", pages.pending && "pb-0")}>
            {pages.items.map((reply) => row(reply, reply.id === linked?.id))}
            {pages.hasMore ? (
              <li
                className="center py-4 text-ui-foreground-muted"
                ref={sentinel}
              >
                {pages.pending ? <Spinner /> : null}
              </li>
            ) : null}
          </ul>
        )}
      </div>
      {review.author.id === viewerId ? null : (
        <footer className="border-t border-ui-border p-4 pb-32 lg:pb-4">
          <Button className="w-full" intent="primary" size="sm" onClick={write}>
            Write a reply
          </Button>
        </footer>
      )}
    </SidePanel>
  );
}

export function ReplyPanelHost({ id, media }: ReviewedTitle): JSX.Element {
  const { target } = useReplyPanel();
  const { account } = useAccount();
  const open = isSameTitle(target, { id, media });

  useEffect(() => {
    panelStore.publish({ host: { id, media }, target: null });
    return () => {
      panelStore.publish(EMPTY);
    };
  }, [id, media]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const username = url.searchParams.get(REPLIES_PARAM);
    if (!username) return;
    const reply = url.searchParams.get(REPLY_PARAM);
    const focusId = reply && isUuid(reply) ? reply.toLowerCase() : undefined;
    url.searchParams.delete(REPLIES_PARAM);
    url.searchParams.delete(REPLY_PARAM);
    window.history.replaceState(window.history.state, "", url);
    let cancelled = false;
    getMemberReviewAction(media, id, username)
      .then((result) => {
        if (cancelled || !result.success || !result.review) return;
        openReplyPanel({ focusId, id, media, review: result.review });
      })
      .catch((error) => report("Reply panel open", error));
    return () => {
      cancelled = true;
    };
  }, [id, media]);

  return (
    <Presence>
      {open && target ? (
        <ReplyPanel
          focusId={target.focusId}
          key={`${target.review.id}:${target.focusId ?? ""}`}
          id={id}
          media={media}
          review={target.review}
          viewerId={account?.id ?? null}
        />
      ) : null}
    </Presence>
  );
}
