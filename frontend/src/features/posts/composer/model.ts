import {
  getPostProblem,
  type Post,
  type PostAttachment,
  type PostDraft,
  type PostPicture,
  type PostTag,
  POST_MEDIA_MAX,
  POST_TAGS_MAX,
} from "@guffin/shared/features/posts/model";
import type { MentionCandidate } from "@guffin/shared/features/reviews/model";
import { foldText } from "@guffin/shared/features/search/model";

export type ComposerData =
  | { attachment?: PostAttachment; kind: "new" }
  | { kind: "edit"; post: Post }
  | { kind: "reply"; to: Post };

export type SurfaceData = Exclude<ComposerData, { kind: "reply" }>;

export interface ComposerPicture {
  alt: string;
  id: string;
  picture: PostPicture | null;
  preview: string;
  state: "failed" | "ready" | "sending";
}

export interface ComposerDraft {
  attachment: PostAttachment | null;
  content: string;
  isSpoiler: boolean;
  key: string;
  parentId: string | null;
  pictures: ComposerPicture[];
  tags: PostTag[];
}

export function emptyDraft(data: ComposerData): ComposerDraft {
  const edited = data.kind === "edit" ? data.post : null;
  return {
    attachment: (data.kind === "new" && data.attachment) || null,
    content: edited?.content ?? "",
    isSpoiler: edited?.isSpoiler ?? false,
    key: crypto.randomUUID(),
    parentId: data.kind === "reply" ? data.to.id : null,
    pictures: (edited?.pictures ?? []).map((picture) => ({
      alt: picture.alt,
      id: picture.id,
      picture,
      preview: picture.url,
      state: "ready",
    })),
    tags: edited?.tags ?? [],
  };
}

export const toPostDraft = (draft: ComposerDraft): PostDraft => ({
  attachment: draft.attachment
    ? { id: draft.attachment.id, kind: draft.attachment.kind }
    : null,
  content: draft.content.trim(),
  isSpoiler: draft.isSpoiler,
  media: draft.pictures.flatMap(({ alt, picture }) =>
    picture ? { alt: alt.trim(), id: picture.id } : [],
  ),
  parentId: draft.parentId,
  tags: draft.tags.map(({ id, kind }) => ({ id, kind })),
});

export const canSend = (draft: ComposerDraft): boolean =>
  draft.pictures.every(({ state }) => state === "ready") &&
  getPostProblem(toPostDraft(draft)) === null;

export function isPosted(draft: ComposerDraft, post: Post): boolean {
  const { content, media, tags } = toPostDraft(draft);
  const names = (list: readonly { id: number; kind: string }[]) =>
    list
      .map(({ id, kind }) => `${kind}:${id}`)
      .sort()
      .join();
  return (
    post.content === content &&
    post.pictures.map(({ id }) => id).join() ===
      media.map(({ id }) => id).join() &&
    names(post.tags) === names(tags)
  );
}

export const loseFiles = (
  draft: ComposerDraft,
  hasFile: (id: string) => boolean,
): ComposerDraft => ({
  ...draft,
  pictures: draft.pictures.filter(
    ({ id, state }) => state === "ready" || hasFile(id),
  ),
});

interface TagQuery {
  end: number;
  query: string;
  start: number;
}

const TAG_BEFORE = /(^|[^\p{L}\p{N}_@-])@((?:[\p{L}\p{N}][^\n@]{0,39})?)$/u;

export function findTagQuery(text: string, caret: number): TagQuery | null {
  const match = TAG_BEFORE.exec(text.slice(0, caret));
  if (!match) return null;
  const query = match[2]!;
  return { end: caret, query, start: caret - query.length - 1 };
}

export type Suggestion =
  { kind: "member"; person: MentionCandidate } | { kind: "tag"; tag: PostTag };

const SUGGESTIONS_MAX = 8;

export function suggest(
  query: string,
  people: readonly MentionCandidate[],
  tags: readonly PostTag[],
): Suggestion[] {
  const spaced = /\s/.test(query);
  const typed = foldText(query);
  return [
    ...(spaced ? [] : people).map((person) => ({
      kind: "member" as const,
      person,
    })),
    ...tags
      .filter(({ name }) => !spaced || foldText(name).startsWith(typed))
      .map((tag) => ({ kind: "tag" as const, tag })),
  ].slice(0, SUGGESTIONS_MAX);
}

const TAGS_FULL = `You can tag up to ${POST_TAGS_MAX}`;

export const PICTURES_FULL = `You can add up to ${POST_MEDIA_MAX} pictures`;

export function addTag(
  draft: ComposerDraft,
  tag: PostTag,
  { end, start }: Pick<TagQuery, "end" | "start">,
): ComposerDraft | { error: string } {
  const isThere = draft.tags.some(
    ({ id, kind }) => id === tag.id && kind === tag.kind,
  );
  if (!isThere && draft.tags.length >= POST_TAGS_MAX)
    return { error: TAGS_FULL };
  return {
    ...draft,
    content: draft.content.slice(0, start) + draft.content.slice(end),
    tags: isThere ? draft.tags : [...draft.tags, tag],
  };
}

export const changePicture = (
  draft: ComposerDraft,
  id: string,
  change: Partial<ComposerPicture>,
): ComposerDraft => ({
  ...draft,
  pictures: draft.pictures.map((picture) =>
    picture.id === id ? { ...picture, ...change } : picture,
  ),
});
