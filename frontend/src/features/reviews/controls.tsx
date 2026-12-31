import {
  type JSX,
  useEffect,
  useEffectEvent,
  useState,
  useTransition,
} from "react";
import { usePathname, useRouter } from "@/lib/router";
import { globalEvents } from "@omerdlw/core/events";
import { report, toUserMessage, UserError } from "@omerdlw/core/utils";
import { useConfirmedAction } from "@/design/dock/confirm";
import { useOpenSignIn } from "@/features/auth/provider";
import { deleteReviewAction, setReviewLikeAction } from "./actions";
import {
  describeReplies,
  REVIEW_EVENTS,
  REVIEW_ICON,
  REVIEW_ICON_LINEAR,
  splitMentions,
} from "@guffin/shared/features/reviews/model";
import { createStore } from "@omerdlw/core/utils";
import { useStore } from "@omerdlw/core/hooks";
import { useDockActions } from "@omerdlw/core/dock";
import { Button, Segmented, toast } from "@omerdlw/ui-sdk";
import {
  accountHref,
  parseReviewHref,
  REVIEW_LINK_PARAMS,
} from "@guffin/shared/lib/site";
import { reviewSurface } from "@/features/surfaces/handles";
import type { ReviewTarget } from "./review.surface";
import { useSpoiler } from "./spoiler";
import { Icon } from "@/design/primitives/icon";
import { segment } from "@/design/primitives/segment";
import { DockLink } from "@/design/dock/link";
import { cn } from "@/design/tokens";
import { tipProps } from "@/design/primitives/tip";

export function useLikeToggle({
  count: initialCount,
  liked: initialLiked,
  name,
  save,
  signedIn,
}: {
  count: number;
  liked: boolean;
  name: string;
  save: (liked: boolean) => Promise<{ error?: string; success: boolean }>;
  signedIn: boolean;
}) {
  const router = useRouter();
  const openSignIn = useOpenSignIn();
  const [busy, startTransition] = useTransition();
  const [seen, setSeen] = useState({
    count: initialCount,
    liked: initialLiked,
  });
  const [{ count, liked }, setState] = useState(seen);
  if (seen.count !== initialCount || seen.liked !== initialLiked) {
    const props = { count: initialCount, liked: initialLiked };
    setSeen(props);
    setState(props);
  }

  const toggle = () => {
    if (!signedIn) {
      openSignIn();
      return;
    }
    const previous = { count, liked };
    const next = !liked;
    setState({ count: Math.max(0, count + (next ? 1 : -1)), liked: next });
    startTransition(async () => {
      try {
        const result = await save(next);
        if (!result.success) throw new UserError(result.error ?? "");
        router.refresh();
      } catch (error) {
        setState(previous);
        report(name, error);
        toast(
          toUserMessage(error, {
            fallback: "Couldn't update your like. Please try again",
          }),
        );
      }
    });
  };

  return { busy, count, liked, toggle };
}

export function MentionText({ text }: { text: string }): JSX.Element {
  return (
    <>
      {splitMentions(text).map((part, index) =>
        typeof part === "string" ? (
          part
        ) : (
          <DockLink
            className="font-semibold text-ui-foreground"
            href={accountHref(part.username)}
            key={index}
            variant="reveal"
          >
            @{part.username}
          </DockLink>
        ),
      )}
    </>
  );
}

export function ReviewBody({
  content,
  id,
  isSpoiler,
}: {
  content: string;
  id: string;
  isSpoiler: boolean;
}): JSX.Element {
  const { hidden, reveal } = useSpoiler(id, isSpoiler);

  if (hidden) {
    return (
      <Button className="w-fit" size="sm" onClick={reveal}>
        <Icon icon="solar:eye-closed-bold" size={14} />
        Contains spoilers, show anyway
      </Button>
    );
  }

  return (
    <p className="text-ui-md leading-6 whitespace-pre-line text-ui-foreground-muted">
      <MentionText text={content} />
    </p>
  );
}

export interface RepliesControl {
  count: number;
  href?: string;
  onOpen?: () => void;
  open?: boolean;
}

export function LikeCount({ count }: { count: number }): JSX.Element | null {
  if (count === 0) return null;
  return (
    <span
      aria-label={`${count} ${count === 1 ? "like" : "likes"}`}
      className="inline-flex h-ui-sm items-center gap-1.5 px-2 text-ui-sm font-semibold text-ui-foreground-muted tabular-nums"
      role="img"
    >
      <Icon icon="solar:heart-bold" size={14} />
      {count}
    </span>
  );
}

function LikeToggle({
  compact,
  count,
  disabled,
  liked,
  onToggle,
}: {
  compact: boolean;
  count: number;
  disabled: boolean;
  liked: boolean;
  onToggle: () => void;
}): JSX.Element {
  return (
    <Button
      {...tipProps(liked ? "Unlike" : "Like", { kind: "control" })}
      aria-label={liked ? "Unlike this review" : "Like this review"}
      aria-pressed={liked}
      className={cn(liked && "text-ui-primary")}
      disabled={disabled}
      icon={compact}
      intent="ghost"
      onClick={onToggle}
      size="sm"
    >
      <Icon
        icon={liked ? "solar:heart-bold" : "solar:heart-linear"}
        size={14}
      />
      {compact ? null : count}
    </Button>
  );
}

export function useReviewLike({
  id,
  liked,
  likesCount,
  signedIn,
}: {
  id: string;
  liked: boolean;
  likesCount: number;
  signedIn: boolean;
}) {
  return useLikeToggle({
    count: likesCount,
    liked,
    name: "ReviewActions like",
    save: async (next) => {
      const result = await setReviewLikeAction(id, next);
      if (result.success) {
        globalEvents.emit(REVIEW_EVENTS.CHANGE, { reason: "like" });
      }
      return result;
    },
    signedIn,
  });
}

export function useReviewRemoval(id: string) {
  const router = useRouter();
  const { busy, confirmThen } = useConfirmedAction({
    fallback: "Couldn't delete this review. Please try again",
    name: "ReviewActions delete",
    onSuccess: () => {
      router.refresh();
      globalEvents.emit(REVIEW_EVENTS.CHANGE, { reason: "delete" });
    },
  });
  const remove = () =>
    void confirmThen(
      {
        description: "Your review is removed for good",
        title: "Delete this review?",
      },
      () => deleteReviewAction(id),
    );
  return { busy, remove };
}

export function ReviewActions({
  id,
  isOwner,
  liked: initialLiked,
  likesCount,
  onEdit,
  onPost,
  quietZero = false,
  replies,
  signedIn,
}: {
  id: string;
  isOwner: boolean;
  quietZero?: boolean;
  onEdit?: () => void;
  onPost?: () => void;
  liked: boolean;
  likesCount: number;
  replies?: RepliesControl;
  signedIn: boolean;
}): JSX.Element {
  const { busy, remove } = useReviewRemoval(id);
  const likes = useReviewLike({
    id,
    liked: initialLiked,
    likesCount,
    signedIn,
  });
  const { count, liked } = likes;

  return (
    <div className="flex items-center gap-1.5">
      {isOwner ? (
        <LikeCount count={count} />
      ) : (
        <LikeToggle
          compact={quietZero && count === 0}
          count={count}
          disabled={busy || likes.busy}
          liked={liked}
          onToggle={likes.toggle}
        />
      )}
      {replies ? (
        <RepliesButton quietZero={quietZero} replies={replies} />
      ) : null}
      {isOwner && onPost ? (
        <Button
          {...tipProps("Post this", { kind: "control" })}
          aria-label="Post this review"
          disabled={busy || likes.busy}
          icon
          intent="ghost"
          onClick={onPost}
          size="sm"
        >
          <Icon icon="solar:pen-new-square-linear" size={14} />
        </Button>
      ) : null}
      {isOwner && onEdit ? (
        <Button
          {...tipProps("Edit", { kind: "control" })}
          aria-label="Edit this review"
          icon
          intent="ghost"
          size="sm"
          disabled={busy || likes.busy}
          onClick={onEdit}
        >
          <Icon icon="solar:pen-bold" size={14} />
        </Button>
      ) : null}
      {isOwner ? (
        <Button
          {...tipProps("Delete", { kind: "control" })}
          aria-label="Delete this review"
          icon
          intent="ghost"
          size="sm"
          disabled={busy || likes.busy}
          loading={busy}
          onClick={remove}
        >
          <Icon icon="solar:trash-bin-trash-bold" size={14} />
        </Button>
      ) : null}
    </div>
  );
}

function RepliesButton({
  quietZero,
  replies,
}: {
  quietZero: boolean;
  replies: RepliesControl;
}): JSX.Element {
  const silent = quietZero && replies.count === 0;
  const look = {
    ...tipProps("Replies", { kind: "control" }),
    "aria-label": describeReplies(replies.count),
    className: cn(replies.open && "text-ui-primary"),
    icon: silent,
    intent: "ghost" as const,
    size: "sm" as const,
  };
  const body = (
    <>
      <Icon icon={replies.open ? REVIEW_ICON : REVIEW_ICON_LINEAR} size={14} />
      {silent ? null : replies.count}
    </>
  );
  if (replies.onOpen) {
    return (
      <Button
        {...look}
        aria-pressed={replies.open ?? false}
        onClick={replies.onOpen}
      >
        {body}
      </Button>
    );
  }
  return (
    <Button {...look} href={replies.href ?? "#"}>
      {body}
    </Button>
  );
}

export interface ReviewsPager {
  left: number;
  loading: boolean;
  more: () => void;
  stats: { average: number | null; rated: number; total: number };
}

export function describeReviewStats({
  average,
  rated,
  total,
}: ReviewsPager["stats"]): string {
  const reviews = `${total} ${total === 1 ? "review" : "reviews"}`;
  return average === null
    ? reviews
    : `★ ${average}/5 (${rated} rated) · ${reviews}`;
}

const pagerStore = createStore<ReviewsPager | null>(null, {
  server: null,
});

export function setReviewsPager(next: ReviewsPager | null): void {
  pagerStore.publish(next);
}

export function useReviewsPager(): ReviewsPager | null {
  return useStore(pagerStore);
}

interface ReviewsSwitch {
  choose: (key: string) => void;
  items: readonly { icon: string; key: string; label: string }[];
  value: string;
}

const switchStore = createStore<ReviewsSwitch | null>(null, {
  server: null,
});

export function setReviewsSwitch(next: ReviewsSwitch | null): void {
  switchStore.publish(next);
}

export function useReviewsSwitch(): JSX.Element | null {
  const shown = useStore(switchStore);
  if (!shown) return null;
  return (
    <Segmented
      aria-label="Which reviews"
      items={shown.items.map(segment)}
      onChange={shown.choose}
      value={shown.value}
      width="full"
    />
  );
}

export function ReviewLinks(): null {
  const { openSurface } = useDockActions();
  const pathname = usePathname();

  const show = useEffectEvent((target: ReviewTarget) => {
    reviewSurface
      .open(openSurface, { target })
      .catch((error) => report("Review surface open", error));
  });

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (!anchor || anchor.target === "_blank") return;
      const url = new URL(anchor.href);
      if (url.origin !== window.location.origin) return;
      const target = parseReviewHref(url.href);
      if (!target) return;
      show(target);
      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener("click", onClick, { capture: true });
    return () =>
      document.removeEventListener("click", onClick, { capture: true });
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("review")) return;
    const target = parseReviewHref(url);
    if (!target) return;
    for (const param of REVIEW_LINK_PARAMS) url.searchParams.delete(param);
    window.history.replaceState(window.history.state, "", url);
    show(target);
  }, [pathname]);

  return null;
}
