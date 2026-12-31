import { type FormEvent, type JSX, type KeyboardEvent, useState } from "react";
import { Avatar, Button, Textarea } from "@omerdlw/ui-sdk";
import { accountTip } from "@/design/primitives/tip";
import { formatShortDate } from "@guffin/shared/lib/format";
import { accountHref } from "@guffin/shared/lib/site";
import { MentionText } from "@/features/reviews/controls";
import {
  getReplyValidationError,
  type MovieReview,
  REPLY_MAX_LENGTH,
  type ReviewReply,
} from "@guffin/shared/features/reviews/model";
import { Icon } from "@/design/primitives/icon";
import { DockLink } from "@/design/dock/link";
import { cn } from "@/design/tokens";
import { SURFACE_TITLE } from "@/design/dock/surface";
import { tipProps } from "@/design/primitives/tip";

export type ReplyAuthor = MovieReview["author"];

const QUIET = "text-ui-foreground-muted";

export const DELETE_REPLY_PROMPT = {
  description: "The reply is removed for good",
  title: "Delete this reply?",
};

export function isSubmitKey(
  event: KeyboardEvent<HTMLTextAreaElement>,
): boolean {
  return event.key === "Enter" && (event.metaKey || event.ctrlKey);
}

function ReplyEditor({
  initial,
  onCancel,
  onSave,
  saving,
}: {
  initial: string;
  onCancel: () => void;
  onSave: (content: string) => void;
  saving: boolean;
}): JSX.Element {
  const [draft, setDraft] = useState(initial);
  const problem = getReplyValidationError(draft);

  const save = (event?: FormEvent) => {
    event?.preventDefault();
    if (problem || saving) return;
    if (draft.trim() === initial.trim()) onCancel();
    else onSave(draft.trim());
  };

  return (
    <form className="flex flex-col gap-2 pt-1" onSubmit={save}>
      <Textarea
        aria-label="Edit your reply"
        autoFocus
        disabled={saving}
        maxLength={REPLY_MAX_LENGTH}
        maxRows={6}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onCancel();
          } else if (isSubmitKey(event)) {
            event.preventDefault();
            save();
          }
        }}
        rows={2}
        size="sm"
        value={draft}
        width="full"
      />
      <span className="flex items-center justify-end gap-1.5">
        <Button
          disabled={saving}
          intent="ghost"
          size="sm"
          type="button"
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          disabled={Boolean(problem)}
          intent="primary"
          loading={saving}
          size="sm"
          type="submit"
        >
          Save
        </Button>
      </span>
    </form>
  );
}

export function ReplyRow({
  deleting = false,
  highlight = false,
  onDelete,
  onSave,
  reply,
  saving = false,
}: {
  deleting?: boolean;
  highlight?: boolean;
  onDelete?: () => void;
  onSave?: (content: string) => Promise<boolean>;
  reply: ReviewReply;
  saving?: boolean;
}): JSX.Element {
  const [editing, setEditing] = useState(false);
  const profile = accountHref(reply.author.username);

  const save = async (content: string) => {
    if (onSave && (await onSave(content))) setEditing(false);
  };

  return (
    <li
      aria-current={highlight || undefined}
      className={cn("flex gap-3 px-4 py-3", highlight && "bg-ui-control")}
      data-reply={reply.id}
    >
      <DockLink
        className="flex shrink-0 self-start"
        href={profile}
        {...accountTip(reply.author.username)}
      >
        <Avatar
          className="size-7"
          name={reply.author.displayName}
          src={reply.author.avatarUrl}
        />
      </DockLink>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-baseline gap-2">
          <DockLink
            className={cn(SURFACE_TITLE, "text-ui-lg")}
            href={profile}
            variant="reveal"
          >
            {reply.author.displayName}
          </DockLink>
          <time
            className="text-ui-sm text-ui-foreground-muted tabular-nums"
            dateTime={reply.createdAt}
          >
            {formatShortDate(reply.createdAt)}
          </time>
          {reply.editedAt ? (
            <span
              className="text-ui-sm text-ui-foreground-muted"
              title={`Edited ${formatShortDate(reply.editedAt)}`}
            >
              edited
            </span>
          ) : null}
        </span>
        {editing ? (
          <ReplyEditor
            initial={reply.content}
            onCancel={() => setEditing(false)}
            onSave={(content) => void save(content)}
            saving={saving}
          />
        ) : (
          <p className="text-ui-lg leading-6 whitespace-pre-line text-ui-foreground-muted select-text wrap-anywhere">
            <MentionText text={reply.content} />
          </p>
        )}
      </div>
      {editing || (!onSave && !onDelete) ? null : (
        <span className="flex shrink-0 items-center self-start">
          {onSave ? (
            <Button
              {...tipProps("Edit", { kind: "control" })}
              aria-label="Edit this reply"
              className={QUIET}
              disabled={deleting}
              icon
              intent="ghost"
              size="sm"
              onClick={() => setEditing(true)}
            >
              <Icon icon="solar:pen-bold" size={14} />
            </Button>
          ) : null}
          {onDelete ? (
            <Button
              {...tipProps("Delete", { kind: "control" })}
              aria-label="Delete this reply"
              className={QUIET}
              icon
              intent="ghost"
              loading={deleting}
              size="sm"
              onClick={onDelete}
            >
              <Icon icon="solar:trash-bin-trash-bold" size={14} />
            </Button>
          ) : null}
        </span>
      )}
    </li>
  );
}

export function SendingRow({
  author,
  content,
}: {
  author: ReplyAuthor;
  content: string;
}): JSX.Element {
  return (
    <li aria-busy="true" className="flex gap-3 px-4 py-3 opacity-60">
      <Avatar
        className="self-start size-7"
        name={author.displayName}
        src={author.avatarUrl}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className={cn(SURFACE_TITLE, "text-ui-lg")}>
            {author.displayName}
          </span>
          <span className="text-ui-sm text-ui-foreground-muted">Sending…</span>
        </span>
        <p className="text-ui-lg leading-6 whitespace-pre-line text-ui-foreground-muted wrap-anywhere">
          <MentionText text={content} />
        </p>
      </div>
    </li>
  );
}
