import type { JSX } from "react";
import { useDockActionClass, useDockActions } from "@omerdlw/core/dock";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { useLikeToggle } from "@/features/reviews/controls";
import type { SafetyTarget } from "@guffin/shared/features/safety/model";
import {
  reviewEditorSurface,
  safetySurface,
} from "@/features/surfaces/handles";
import { setListLikeAction } from "./actions";
import { ActionIcon, ActionLabel } from "@/design/dock/action";
import { useSurfacePreload } from "@omerdlw/core/dock";
interface ListCommentTarget {
  content: string | null;
  href: string;
  listId: string;
  title: string;
}

export function ListCommentAction({
  target,
}: {
  target: ListCommentTarget;
}): JSX.Element | null {
  const auth = useAuth();
  const actionClass = useDockActionClass();
  const { openSurface } = useDockActions();
  useSurfacePreload(reviewEditorSurface);
  const openSignIn = useOpenSignIn();
  if (!auth.isReady) return null;

  const editing = target.content !== null;

  const open = () => {
    if (!auth.isAuthenticated) {
      openSignIn();
      return;
    }
    void reviewEditorSurface.open(openSurface, {
      data: {
        href: target.href,
        kind: "list",
        listId: target.listId,
        review: editing ? { content: target.content ?? "" } : null,
        title: target.title,
      },
    });
  };

  return (
    <button
      className={actionClass({ className: "w-full" })}
      onClick={open}
      type="button"
    >
      <ActionIcon icon={editing ? "solar:pen-bold" : "solar:chat-round-bold"} />
      <ActionLabel>{editing ? "Edit Comment" : "Add Comment"}</ActionLabel>
    </button>
  );
}

export function ListLikeButton({
  liked: initialLiked,
  listId,
  likesCount,
  signedIn,
}: {
  liked: boolean;
  likesCount: number;
  listId: string;
  signedIn: boolean;
}): JSX.Element {
  const actionClass = useDockActionClass();
  const { busy, count, liked, toggle } = useLikeToggle({
    count: likesCount,
    liked: initialLiked,
    name: "ListLikeButton",
    save: (next) => setListLikeAction(listId, next),
    signedIn,
  });

  return (
    <button
      aria-label={liked ? "Unlike this list" : "Like this list"}
      aria-pressed={liked}
      className={actionClass({
        className: "w-auto shrink-0 gap-1.5 px-3.5 disabled:cursor-wait",
      })}
      disabled={busy}
      onClick={toggle}
      type="button"
    >
      <ActionIcon
        className={liked ? "center text-liked" : "center"}
        icon={liked ? "solar:heart-bold" : "solar:heart-linear"}
      />
      <ActionLabel className="tabular-nums">{String(count)}</ActionLabel>
    </button>
  );
}

export function ListReportButton({
  target,
}: {
  target: SafetyTarget;
}): JSX.Element {
  const actionClass = useDockActionClass();
  const { openSurface } = useDockActions();

  return (
    <button
      aria-label="Report list"
      className={actionClass({ className: "w-auto shrink-0 px-3.5" })}
      onClick={() => void safetySurface.open(openSurface, { target })}
      type="button"
    >
      <ActionIcon className="center" icon="solar:danger-triangle-bold" />
    </button>
  );
}
