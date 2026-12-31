import {
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type JSX,
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { report } from "@omerdlw/core/utils";
import { Avatar, Input, toast } from "@omerdlw/ui-sdk";
import {
  POST_ALT_MAX,
  POST_MEDIA_MAX,
  type PostTag,
} from "@guffin/shared/features/posts/model";
import {
  insertMention,
  type MentionCandidate,
  rankMentions,
} from "@guffin/shared/features/reviews/model";
import { SURFACE_PANEL, SURFACE_STACK } from "@/design/dock/surface";
import { Icon } from "@/design/primitives/icon";
import { Spinner } from "@/design/primitives/spinner";
import { cn } from "@/design/tokens";
import { useAuth } from "@/features/auth/provider";
import { searchMentionsAction } from "@/features/reviews/actions";
import { useTask } from "@/lib/feedback";
import { createPostAction, editPostAction } from "@/features/posts/actions";
import { findTags, TAG_QUERY_MIN, uploadPicture } from "@/features/posts/api";
import { TagFace } from "@/features/posts/attachment";
import {
  addTag,
  canSend,
  changePicture,
  type ComposerData,
  type ComposerDraft,
  type ComposerPicture,
  findTagQuery,
  isPosted,
  loseFiles,
  PICTURES_FULL,
  suggest,
  type Suggestion,
  toPostDraft,
} from "./model";
import { tellPosts } from "@/features/posts/events";

const SEARCH_DELAY_MS = 150;

const MEMBERS_MAX = 3;

const HANDLE = /^[a-z0-9_-]{1,30}$/i;

const files = new Map<string, File>();

type SetDraft = (change: (draft: ComposerDraft) => ComposerDraft) => void;

function forget({ id, preview }: ComposerPicture): void {
  files.delete(id);
  if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
}

function usePictures(draft: ComposerDraft, setDraft: SetDraft) {
  const send = (id: string) => {
    const file = files.get(id);
    if (!file) return;
    uploadPicture(file).then(
      (picture) =>
        setDraft((now) =>
          changePicture(now, id, {
            picture,
            preview: picture.url,
            state: "ready",
          }),
        ),
      (error: unknown) => {
        report("Post picture", error);
        setDraft((now) => changePicture(now, id, { state: "failed" }));
      },
    );
  };

  const dropLost = useEffectEvent(() => {
    const kept = loseFiles(draft, (id) => files.has(id));
    if (kept.pictures.length === draft.pictures.length) return;
    setDraft((now) => loseFiles(now, (id) => files.has(id)));
    toast("A picture didn't finish uploading. Add it again");
  });
  useEffect(() => dropLost(), []);

  const add = (chosen: readonly File[]) => {
    const images = chosen.filter(({ type }) => type.startsWith("image/"));
    const room = POST_MEDIA_MAX - draft.pictures.length;
    if (images.length > room) toast(PICTURES_FULL);
    const added = images.slice(0, Math.max(0, room)).map((file) => {
      const id = crypto.randomUUID();
      files.set(id, file);
      return {
        alt: "",
        id,
        picture: null,
        preview: URL.createObjectURL(file),
        state: "sending",
      } satisfies ComposerPicture;
    });
    if (added.length === 0) return;
    setDraft((now) => ({ ...now, pictures: [...now.pictures, ...added] }));
    for (const { id } of added) send(id);
  };

  return {
    add,
    remove: (picture: ComposerPicture) => {
      forget(picture);
      setDraft((now) => ({
        ...now,
        pictures: now.pictures.filter(({ id }) => id !== picture.id),
      }));
    },
    retry: (id: string) => {
      setDraft((now) => changePicture(now, id, { state: "sending" }));
      send(id);
    },
  };
}

function PictureTile({
  chosen,
  disabled,
  onChoose,
  onRemove,
  onRetry,
  picture,
}: {
  chosen: boolean;
  disabled: boolean;
  onChoose: () => void;
  onRemove: () => void;
  onRetry: () => void;
  picture: ComposerPicture;
}): JSX.Element {
  const { alt, preview, state } = picture;
  const failed = state === "failed";
  return (
    <li className="relative aspect-square min-w-0">
      <button
        aria-busy={state === "sending" || undefined}
        aria-label={
          failed
            ? "This picture didn't upload. Try again"
            : alt
              ? `Change the description: ${alt}`
              : "Describe this picture"
        }
        aria-pressed={failed ? undefined : chosen}
        className={cn(
          "relative block size-full cursor-pointer overflow-hidden rounded-ui-md bg-ui-control",
          chosen && "ring-2 ring-ui-primary",
        )}
        disabled={disabled}
        onClick={failed ? onRetry : onChoose}
        type="button"
      >
        <img
          alt=""
          className={cn(
            "size-full object-cover",
            state !== "ready" && "opacity-40",
          )}
          src={preview}
        />
        {state === "ready" ? null : (
          <span className="center absolute inset-0 flex-col gap-1 text-ui-xs font-medium text-ui-foreground">
            {failed ? (
              <>
                <Icon icon="solar:refresh-bold" size={18} />
                Try again
              </>
            ) : (
              <Spinner size={18} />
            )}
          </span>
        )}
      </button>
      <button
        aria-label="Remove this picture"
        className="center absolute top-1.5 right-1.5 size-6 cursor-pointer rounded-full bg-ui-background text-ui-foreground"
        disabled={disabled}
        onClick={onRemove}
        type="button"
      >
        <Icon icon="solar:close-circle-bold" size={16} />
      </button>
    </li>
  );
}

export function PictureTray({
  disabled,
  draft,
  pictures,
  setDraft,
}: {
  disabled: boolean;
  draft: ComposerDraft;
  pictures: ReturnType<typeof usePictures>;
  setDraft: SetDraft;
}): JSX.Element {
  const [chosen, setChosen] = useState<string | null>(null);
  const described = draft.pictures.find(({ id }) => id === chosen);
  return (
    <div className={SURFACE_STACK}>
      <ul aria-label="Pictures" className="grid grid-cols-4 gap-2.5">
        {draft.pictures.map((picture) => (
          <PictureTile
            chosen={picture.id === chosen}
            disabled={disabled}
            key={picture.id}
            onChoose={() =>
              setChosen(picture.id === chosen ? null : picture.id)
            }
            onRemove={() => pictures.remove(picture)}
            onRetry={() => pictures.retry(picture.id)}
            picture={picture}
          />
        ))}
      </ul>
      {described ? (
        <Input
          aria-label="Description of the picture"
          autoFocus
          disabled={disabled}
          key={described.id}
          maxLength={POST_ALT_MAX}
          onChange={(event) => {
            const alt = event.target.value;
            setDraft((now) => changePicture(now, described.id, { alt }));
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            setChosen(null);
          }}
          placeholder="Describe it for those who can't see it"
          value={described.alt}
          width="full"
        />
      ) : null}
    </div>
  );
}

function useFound(query: string | null): {
  people: MentionCandidate[];
  tags: PostTag[];
} {
  const { user } = useAuth();
  const [found, setFound] = useState<{
    people: MentionCandidate[];
    query: string;
    tags: PostTag[];
  } | null>(null);

  useEffect(() => {
    if (!query) return;
    const control = new AbortController();
    const show = (part: { people: MentionCandidate[] } | { tags: PostTag[] }) =>
      setFound((now) =>
        control.signal.aborted
          ? now
          : {
              ...(now?.query === query ? now : { people: [], query, tags: [] }),
              ...part,
            },
      );
    const timer = setTimeout(() => {
      if (HANDLE.test(query))
        searchMentionsAction(query)
          .then((read) => read.success && show({ people: read.people }))
          .catch(() => {});
      if (query.trim().length >= TAG_QUERY_MIN)
        findTags(query.trim(), control.signal)
          .then((tags) => show({ tags }))
          .catch(() => {});
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  }, [query]);

  if (!query || found?.query !== query) return { people: [], tags: [] };
  return {
    people: rankMentions(query, found.people, {
      exclude: user?.id,
      limit: MEMBERS_MAX,
    }),
    tags: found.tags,
  };
}

const KIND = { movie: "Film", person: "Person", series: "Series" } as const;

const nameOf = (suggestion: Suggestion): string =>
  suggestion.kind === "member"
    ? `member:${suggestion.person.id}`
    : `${suggestion.tag.kind}:${suggestion.tag.id}`;

export function SuggestionList({
  active,
  id,
  onPick,
  suggestions,
}: {
  active: number;
  id: string;
  onPick: (suggestion: Suggestion) => void;
  suggestions: readonly Suggestion[];
}): JSX.Element {
  return (
    <ul
      aria-label="Members, films, series and people"
      className={cn(
        SURFACE_PANEL,
        "flex w-full flex-col overflow-hidden py-1.5",
      )}
      id={id}
      role="listbox"
    >
      {suggestions.map((suggestion, index) => (
        <li
          aria-selected={index === active}
          className={cn(
            "flex min-w-0 cursor-pointer items-center gap-2 px-4 py-1.5 text-ui-md text-ui-foreground",
            index === active && "bg-ui-control",
          )}
          id={`${id}-${index}`}
          key={nameOf(suggestion)}
          onMouseDown={(event) => {
            event.preventDefault();
            onPick(suggestion);
          }}
          role="option"
        >
          {suggestion.kind === "member" ? (
            <>
              <Avatar
                className="size-5"
                name={suggestion.person.displayName}
                src={suggestion.person.avatarUrl}
              />
              <span className="truncate">{suggestion.person.displayName}</span>
            </>
          ) : (
            <TagFace tag={suggestion.tag} />
          )}
          <span className="ms-auto shrink-0 text-ui-sm text-ui-foreground-muted">
            {suggestion.kind === "member"
              ? `@${suggestion.person.username}`
              : KIND[suggestion.tag.kind]}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function useComposer({
  caret,
  changed,
  data,
  draft,
  onSent,
  setCaret,
  setDraft,
}: {
  caret: number;
  changed: boolean;
  data: ComposerData;
  draft: ComposerDraft;
  onSent: () => void;
  setCaret: (at: number) => void;
  setDraft: SetDraft;
}) {
  const isEdit = data.kind === "edit";
  const pictures = usePictures(draft, setDraft);
  const task = useTask({
    fallback: "Couldn't post this. Please try again",
    name: "Post composer",
  });
  const saving = task.pending;

  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [aim, setAim] = useState<{ at: number } | null>(null);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [picked, setPicked] = useState({ index: 0, query: "" });

  useLayoutEffect(() => {
    if (!aim) return;
    field.current?.focus();
    field.current?.setSelectionRange(aim.at, aim.at);
  }, [aim]);

  const typed = findTagQuery(draft.content, caret);
  const query = typed && typed.start !== dismissed ? typed : null;
  const found = useFound(query?.query || null);
  const suggestions = query
    ? suggest(query.query, found.people, isEdit ? [] : found.tags)
    : [];
  const showing = suggestions.length > 0;
  const active =
    query && picked.query === query.query
      ? Math.min(picked.index, suggestions.length - 1)
      : 0;

  const put = (content: string, at: number) => {
    setDraft((now) => ({ ...now, content }));
    setCaret(at);
    setAim({ at });
  };

  const pick = (suggestion: Suggestion | undefined) => {
    if (!suggestion || !query) return;
    if (suggestion.kind === "member") {
      const next = insertMention(
        draft.content,
        query,
        suggestion.person.username,
      );
      put(next.text, next.caret);
      return;
    }
    const next = addTag(draft, suggestion.tag, query);
    if ("error" in next) {
      toast(next.error);
      return;
    }
    setDraft((now) => ({ ...now, tags: next.tags }));
    put(next.content, query.start);
  };

  const beginTag = () => {
    const at = field.current?.selectionStart ?? caret;
    const before = draft.content.slice(0, at);
    const sign = !before || /\s$/.test(before) ? "@" : " @";
    setDismissed(null);
    put(before + sign + draft.content.slice(at), at + sign.length);
    toast("Type a film, series or name", { id: "post-tag" });
  };

  const ready = canSend(draft) && (!isEdit || changed) && !saving;

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!ready) return;
    const sent = await task.run(() =>
      isEdit
        ? editPostAction(data.post.id, draft.content.trim())
        : createPostAction(toPostDraft(draft), draft.key),
    );
    if (!sent) return;
    tellPosts({ post: sent.post, type: isEdit ? "change" : "add" });
    if (!isEdit && !isPosted(draft, sent.post)) {
      setDraft((now) => ({ ...now, key: crypto.randomUUID() }));
      toast("This was already posted, without your last changes");
      return;
    }
    if (!isEdit) toast(data.kind === "reply" ? "Reply posted" : "Posted");
    draft.pictures.forEach(forget);
    onSent();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void submit();
      return;
    }
    if (!showing || !query) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const { length } = suggestions;
      setPicked({
        index: (active + step + length) % length,
        query: query.query,
      });
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      pick(suggestions[active]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setDismissed(query.start);
    }
  };

  const take = (
    event: ClipboardEvent<HTMLElement> | DragEvent<HTMLElement>,
    from: DataTransfer | null,
  ) => {
    const images = [...(from?.files ?? [])].filter(({ type }) =>
      type.startsWith("image/"),
    );
    if (isEdit || images.length === 0) return;
    event.preventDefault();
    pictures.add(images);
  };

  const fieldProps = {
    "aria-activedescendant": showing ? `${listId}-${active}` : undefined,
    "aria-autocomplete": "list",
    "aria-controls": showing ? listId : undefined,
    "aria-expanded": showing,
    onKeyDown,
    onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) =>
      take(event, event.clipboardData),
    onSelect: (event: { currentTarget: HTMLTextAreaElement }) =>
      setCaret(event.currentTarget.selectionStart),
    role: "combobox",
  } as const;

  return {
    beginTag,
    field,
    fieldProps,
    formProps: {
      onDragOver: (event: DragEvent<HTMLElement>) => event.preventDefault(),
      onDrop: (event: DragEvent<HTMLElement>) =>
        take(event, event.dataTransfer),
      onSubmit: (event: FormEvent) => void submit(event),
    },
    listProps: { active, id: listId, onPick: pick, suggestions },
    picker,
    pictures,
    ready,
    removeTag: (tag: PostTag) =>
      setDraft((now) => ({
        ...now,
        tags: now.tags.filter(
          ({ id, kind }) => id !== tag.id || kind !== tag.kind,
        ),
      })),
    saving,
    showing,
    toggleSpoiler: () =>
      setDraft((now) => ({ ...now, isSpoiler: !now.isSpoiler })),
    write: (content: string) => {
      setDraft((now) => ({ ...now, content }));
      setCaret(field.current?.selectionStart ?? content.length);
    },
  };
}

export function PicturePicker({
  composer: { picker, pictures },
}: {
  composer: ReturnType<typeof useComposer>;
}): JSX.Element {
  return (
    <input
      accept="image/*"
      aria-label="Choose pictures"
      hidden
      multiple
      onChange={(event) => {
        pictures.add([...(event.target.files ?? [])]);
        event.target.value = "";
      }}
      ref={picker}
      type="file"
    />
  );
}
