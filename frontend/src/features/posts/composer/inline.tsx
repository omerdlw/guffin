import { type JSX, useState, useSyncExternalStore } from "react";
import { Avatar, Button, Textarea } from "@omerdlw/ui-sdk";
import {
  POST_COUNTER_FROM,
  POST_MAX_LENGTH,
  POST_MEDIA_MAX,
  type Post,
  postLength,
} from "@guffin/shared/features/posts/model";
import { Icon } from "@/design/primitives/icon";
import { tipProps } from "@/design/primitives/tip";
import { cn } from "@/design/tokens";
import { useAccount } from "@/features/account/provider";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { TagChips } from "@/features/posts/attachment";
import { FEED_INSET } from "@/features/posts/classes";
import { type ComposerData, type ComposerDraft, emptyDraft } from "./model";
import {
  PicturePicker,
  PictureTray,
  SuggestionList,
  useComposer,
} from "./parts";

const NEW = { kind: "new" } as const;

type InlineData = Exclude<ComposerData, { kind: "edit" }>;

const WORDS = {
  new: {
    join: "Join Guffin to say something",
    label: "Your post",
    name: "New post",
    placeholder: "What’s happening?",
    send: "Post",
  },
  reply: {
    join: "Join Guffin to reply",
    label: "Your reply",
    name: "Reply",
    placeholder: "Post your reply",
    send: "Reply",
  },
} as const;

const REPLY_FIELD = "post-reply";

export function focusReply(): boolean {
  const field = document.getElementById(REPLY_FIELD);
  field?.scrollIntoView({ block: "center" });
  field?.focus({ preventScroll: true });
  return field !== null;
}

const drafts = new Map<string, ComposerDraft>();

const readers = new Set<() => void>();

function subscribe(reader: () => void): () => void {
  readers.add(reader);
  return () => void readers.delete(reader);
}

function draftOf(key: string, data: InlineData): ComposerDraft {
  const draft = drafts.get(key) ?? emptyDraft(data);
  drafts.set(key, draft);
  return draft;
}

function saveDraft(key: string, draft: ComposerDraft): void {
  drafts.set(key, draft);
  for (const read of readers) read();
}

const ROW = `flex gap-3 border-b border-ui-border py-4 ${FEED_INSET}`;

function ToolButton({
  disabled,
  icon,
  label,
  onClick,
  pressed,
}: {
  disabled: boolean;
  icon: string;
  label: string;
  onClick: () => void;
  pressed?: boolean;
}): JSX.Element {
  return (
    <Button
      {...tipProps(label, { kind: "control" })}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(pressed && "text-ui-primary")}
      disabled={disabled}
      icon
      intent="ghost"
      onClick={onClick}
      size="sm"
    >
      <Icon icon={icon} size={18} />
    </Button>
  );
}

function Composer({
  data,
  draftKey,
}: {
  data: InlineData;
  draftKey: string;
}): JSX.Element {
  const words = WORDS[data.kind];
  const { account } = useAccount();
  const read = () => draftOf(draftKey, data);
  const draft = useSyncExternalStore(subscribe, read, read);
  const setDraft = (change: (now: ComposerDraft) => ComposerDraft) =>
    saveDraft(draftKey, change(draftOf(draftKey, data)));
  const [caret, setCaret] = useState(draft.content.length);
  const composer = useComposer({
    caret,
    changed: true,
    data,
    draft,
    onSent: () => {
      saveDraft(draftKey, emptyDraft(data));
      setCaret(0);
    },
    setCaret,
    setDraft,
  });
  const { beginTag, field, picker, pictures, ready, saving } = composer;
  const length = postLength(draft.content);

  return (
    <form {...composer.formProps} aria-label={words.name} className={ROW}>
      <Avatar
        className="size-10 shrink-0"
        name={account?.displayName ?? ""}
        src={account?.avatarUrl ?? null}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="relative">
          <Textarea
            {...composer.fieldProps}
            aria-label={words.label}
            disabled={saving}
            look={{
              box: "rounded-none bg-transparent ring-0 data-focused:bg-transparent data-hovered:bg-transparent",
              control: "px-0 py-2 text-title font-normal",
            }}
            maxRows={14}
            onChange={(event) => composer.write(event.target.value)}
            id={data.kind === "reply" ? REPLY_FIELD : undefined}
            placeholder={words.placeholder}
            ref={field}
            rows={1}
            value={draft.content}
            width="full"
          />
          {composer.showing ? (
            <div className="absolute inset-x-0 top-full z-20 rounded-ui-md bg-ui-background">
              <SuggestionList {...composer.listProps} />
            </div>
          ) : null}
        </div>
        {draft.pictures.length ? (
          <PictureTray
            disabled={saving}
            draft={draft}
            pictures={pictures}
            setDraft={setDraft}
          />
        ) : null}
        {draft.tags.length ? (
          <TagChips
            disabled={saving}
            onRemove={composer.removeTag}
            tags={draft.tags}
          />
        ) : null}
        <div className="-ml-2 flex items-center gap-1">
          <PicturePicker composer={composer} />
          <ToolButton
            disabled={saving || draft.pictures.length >= POST_MEDIA_MAX}
            icon="solar:gallery-add-linear"
            label="Add pictures"
            onClick={() => picker.current?.click()}
          />
          <ToolButton
            disabled={saving}
            icon="solar:mention-circle-linear"
            label="Tag a film, series or person"
            onClick={beginTag}
          />
          <ToolButton
            disabled={saving}
            icon={
              draft.isSpoiler
                ? "solar:eye-closed-bold"
                : "solar:eye-closed-linear"
            }
            label="Contains spoilers"
            onClick={composer.toggleSpoiler}
            pressed={draft.isSpoiler}
          />
          {length >= POST_COUNTER_FROM ? (
            <span
              className={cn(
                "ms-auto text-ui-xs tabular-nums",
                length > POST_MAX_LENGTH
                  ? "text-ui-danger"
                  : "text-ui-foreground-muted",
              )}
            >
              {`${length} / ${POST_MAX_LENGTH}`}
            </span>
          ) : null}
          <Button
            className={length >= POST_COUNTER_FROM ? "ms-3" : "ms-auto"}
            disabled={!ready}
            intent="primary"
            loading={saving}
            size="sm"
            type="submit"
          >
            {words.send}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Invitation({ words }: { words: string }): JSX.Element {
  const openSignIn = useOpenSignIn();
  return (
    <div className={cn(ROW, "items-center justify-between")}>
      <p className="min-w-0 text-ui-lg text-ui-foreground-muted">{words}</p>
      <Button
        className="shrink-0"
        intent="primary"
        onClick={openSignIn}
        size="sm"
      >
        Join
      </Button>
    </div>
  );
}

export function InlineComposer({
  isGuest = false,
  to,
}: {
  isGuest?: boolean;
  to?: Post;
}): JSX.Element {
  const { isReady, user } = useAuth();
  const data: InlineData = to ? { kind: "reply", to } : NEW;
  if (user) {
    const key = `${user.id}:${to?.id ?? ""}`;
    return <Composer data={data} draftKey={key} key={key} />;
  }
  if (isReady || isGuest) return <Invitation words={WORDS[data.kind].join} />;
  return <ComposerSkeleton />;
}

export function ComposerSkeleton(): JSX.Element {
  return (
    <div aria-hidden="true" className={cn(ROW, "min-h-29")}>
      <span className="size-10 shrink-0 rounded-full bg-ui-control" />
    </div>
  );
}
