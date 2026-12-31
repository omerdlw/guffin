import {
  isGone,
  type Post,
  type PostCursor,
  type PostPage,
  type ThreadPost,
} from "@guffin/shared/features/posts/model";

export type PostEvent =
  | { post: Post; type: "add" }
  | { post: Partial<Post> & { id: string }; type: "change" }
  | { post: Pick<ThreadPost, "id" | "parentId">; type: "remove" }
  | { authorId: string; type: "hide" };

export type PostOrder = "given" | "newest" | "oldest";

export function mergePosts(
  shown: readonly ThreadPost[],
  added: readonly ThreadPost[],
  { order = "given" }: { order?: PostOrder } = {},
): ThreadPost[] {
  const ids = new Set(shown.map(({ id }) => id));
  const merged = [...shown, ...added.filter(({ id }) => !ids.has(id))];
  return order === "given" ? merged : merged.sort(orderOf(order));
}

const withReplies = (
  posts: readonly ThreadPost[],
  id: string | null,
  change: number,
): ThreadPost[] =>
  posts.map((post) =>
    post.id === id
      ? { ...post, replies: Math.max(0, post.replies + change) }
      : post,
  );

export const answersTo = (
  below: readonly ThreadPost[] | undefined,
  id: string,
): ThreadPost[] => (below ?? []).filter((post) => post.parentId === id);

function applyBelow(
  post: ThreadPost,
  event: PostEvent,
  how: { gaps?: boolean },
): ThreadPost {
  if (!post.below) return post;
  const below = applyPostEvent(post.below, event, how);
  const joins =
    event.type === "add" &&
    (event.post.parentId === post.id ||
      below.some(({ id }) => id === event.post.parentId));
  return { ...post, below: joins ? mergePosts(below, [event.post]) : below };
}

export function applyPostEvent(
  posts: readonly ThreadPost[],
  event: PostEvent,
  how: { gaps?: boolean } = {},
): ThreadPost[] {
  return applyHere(
    posts.map((post) => applyBelow(post, event, how)),
    event,
    how,
  );
}

function applyHere(
  shown: readonly ThreadPost[],
  event: PostEvent,
  { gaps = true }: { gaps?: boolean } = {},
): ThreadPost[] {
  switch (event.type) {
    case "add":
      return withReplies(shown, event.post.parentId, 1);
    case "change":
      return shown.map((post) =>
        post.id === event.post.id && !isGone(post)
          ? { ...post, ...event.post }
          : post,
      );
    case "hide":
      return shown.filter(
        (post) => isGone(post) || post.authorId !== event.authorId,
      );
    case "remove":
      return withReplies(shown, event.post.parentId, -1).flatMap((post) => {
        if (post.id !== event.post.id) return post;
        const { below, createdAt, id, parentId, replies } = post;
        return gaps && replies > 0
          ? {
              ...(below && { below }),
              createdAt,
              gone: true as const,
              id,
              parentId,
              replies,
            }
          : [];
      });
  }
}

export function compare(a: PostCursor, b: PostCursor): number {
  const [left, right] = [Date.parse(a.at), Date.parse(b.at)];
  if (left !== right) return left - right;
  if (a.at !== b.at) return a.at < b.at ? -1 : 1;
  return a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
}

export const placeOf = ({ createdAt, id }: ThreadPost): PostCursor => ({
  at: createdAt,
  id,
});

const signOf = (order: PostOrder) => (order === "oldest" ? 1 : -1);

const orderOf = (order: PostOrder) => (a: ThreadPost, b: ThreadPost) =>
  compare(placeOf(a), placeOf(b)) * signOf(order);

export function takePostEvent<N>(
  page: PostPage<ThreadPost, N>,
  event: PostEvent,
  {
    accepts,
    gaps,
    order = "newest",
  }: { accepts: (post: Post) => boolean; gaps?: boolean; order?: PostOrder },
): PostPage<ThreadPost, N> {
  const items = applyPostEvent(page.items, event, { gaps });
  if (event.type !== "add" || !accepts(event.post)) return { ...page, items };
  return {
    ...page,
    items:
      order === "given"
        ? mergePosts([event.post], items)
        : mergePosts(items, [event.post], { order }),
  };
}

interface Reading {
  order: PostOrder;
  ownId?: string | null;
  quiet: boolean;
}

export interface PostListState<N = PostCursor> {
  first: PostPage<ThreadPost, N>;
  page: PostPage<ThreadPost, N>;
  waiting: boolean;
}

export function readAgain<N>(
  list: PostListState<N>,
  first: PostPage<ThreadPost, N>,
  how: Reading,
): PostListState<N> {
  if (list.first === first) return list;
  const page = refreshPosts(list.page, first, how);
  const ids = new Set(page.items.map(({ id }) => id));
  const waiting =
    how.order !== "given" && first.items.some(({ id }) => !ids.has(id));
  return { first, page, waiting };
}

const renewed = (post: ThreadPost, read: ThreadPost | undefined): ThreadPost =>
  !read || isGone(read) || isGone(post)
    ? (read ?? post)
    : { ...read, still: post.still };

const isAfter = (post: ThreadPost, shown: readonly ThreadPost[]) =>
  shown.every((other) => compare(placeOf(post), placeOf(other)) > 0);

export function refreshPosts<N>(
  shown: PostPage<ThreadPost, N>,
  first: PostPage<ThreadPost, N>,
  { order, ownId = null, quiet }: Reading,
): PostPage<ThreadPost, N> {
  if (shown.items.length === 0) return first;
  const fresh = new Map(first.items.map((post) => [post.id, post]));
  const isOwn = (post: ThreadPost) => !isGone(post) && post.authorId === ownId;
  if (order === "given")
    return {
      items: mergePosts(
        first.items.filter((post) => isOwn(post) && isAfter(post, shown.items)),
        shown.items.map((post) => renewed(post, fresh.get(post.id))),
      ),
      next: shown.next,
    };

  const last = first.next === null ? null : first.items.at(-1);
  const isRead = (post: ThreadPost) =>
    !last || compare(placeOf(post), placeOf(last)) * signOf(order) <= 0;
  const kept = shown.items.flatMap((post) =>
    isRead(post) ? (fresh.get(post.id) ?? []) : post,
  );
  const items = mergePosts(
    kept,
    quiet ? first.items.filter(isOwn) : first.items,
    { order },
  );
  const goesFurther = shown.items.some((post) => !isRead(post));
  return { items, next: goesFurther ? shown.next : first.next };
}
