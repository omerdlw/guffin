import { useEffect, useEffectEvent, useState } from "react";
import { globalEvents } from "@omerdlw/core/events";
import { report, toUserMessage } from "@omerdlw/core/utils";
import { useGlobalEvent } from "@omerdlw/core/hooks";
import { toast } from "@omerdlw/ui-sdk";
import type {
  Post,
  PostCursor,
  PostPage,
  ThreadPost,
} from "@guffin/shared/features/posts/model";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { useEntryKey } from "@/lib/router";
import { setPostLikeAction } from "./actions";
import { POST_EVENT, tellPosts } from "./events";
import {
  applyPostEvent,
  mergePosts,
  type PostEvent,
  type PostListState,
  type PostOrder,
  readAgain,
  takePostEvent,
} from "./page";

type Page<N> = PostPage<ThreadPost, N>;

type LoadPosts<N = PostCursor> = (
  after: N,
) => Promise<
  { page: Page<N>; success: true } | { error: string; success: false }
>;

const LISTS_KEPT = 60;

type Take = (event: PostEvent) => void;

interface Kept<T> {
  state: T;
  take: (state: T, event: PostEvent) => T;
}

const left = new Map<string, Kept<unknown>>();

function leave<T>(key: string, kept: Kept<T>): void {
  left.delete(key);
  left.set(key, kept as Kept<unknown>);
  for (const oldest of left.keys()) {
    if (left.size <= LISTS_KEPT) break;
    left.delete(oldest);
  }
}

const tellLeft: Take = (event) => {
  for (const [key, { state, take }] of left)
    left.set(key, { state: take(state, event), take });
};

if (typeof window !== "undefined")
  globalEvents.subscribe(POST_EVENT, tellLeft as (event: unknown) => void);

function useListKey(name: string): string {
  const { user } = useAuth();
  return `${user?.id ?? ""}:${useEntryKey()}:${name}`;
}

interface PostsOptions<N = PostCursor> {
  accepts: (post: Post) => boolean;
  first: Page<N>;
  gaps?: boolean;
  load: LoadPosts<N>;
  name: string;
  order?: PostOrder;
  quiet?: boolean;
}

export function usePosts<N = PostCursor>({
  accepts,
  first,
  gaps = true,
  load,
  name,
  order = "newest",
  quiet = false,
}: PostsOptions<N>) {
  const { user } = useAuth();
  const key = useListKey(name);
  const how = { order, ownId: user?.id, quiet };
  const [state, setState] = useState(() => {
    const before = left.get(key)?.state as PostListState<N> | undefined;
    return {
      list: before
        ? readAgain(before, first, how)
        : { first, page: first, waiting: false },
      whole: false,
    };
  });
  const [status, setStatus] = useState<"failed" | "idle" | "loading">("idle");

  if (state.list.first !== first)
    setState({
      list: state.whole
        ? { first, page: first, waiting: false }
        : readAgain(state.list, first, how),
      whole: false,
    });

  const { list } = state;
  const { page } = list;
  const take = (now: PostListState<N>, event: PostEvent): PostListState<N> => ({
    ...now,
    page: takePostEvent(now.page, event, { accepts, gaps, order }),
  });
  const keep = useEffectEvent(() => leave(key, { state: list, take }));
  useEffect(() => keep(), [key, list]);

  useGlobalEvent<PostEvent>(POST_EVENT, (event) =>
    setState((current) => ({ ...current, list: take(current.list, event) })),
  );

  const more = async () => {
    const after = page.next;
    if (!after || status === "loading") return;
    setStatus("loading");
    try {
      const read = await load(after);
      if (!read.success) throw new Error(read.error);
      setState((current) =>
        current.list.page.next === after
          ? {
              ...current,
              list: {
                ...current.list,
                page: {
                  items: mergePosts(current.list.page.items, read.page.items, {
                    order,
                  }),
                  next: read.page.next,
                },
              },
            }
          : current,
      );
      setStatus("idle");
    } catch (error) {
      report("Posts", error);
      setStatus("failed");
    }
  };

  return {
    hasMore: page.next !== null,
    items: page.items,
    more,
    restart: () => setState((current) => ({ ...current, whole: true })),
    status,
    waiting: list.waiting,
  };
}

export function useLivePosts(
  posts: readonly ThreadPost[],
  name: string,
): ThreadPost[] {
  const key = useListKey(name);
  const [state, setState] = useState(() => {
    const before = left.get(key)?.state as typeof fresh | undefined;
    const fresh = { items: [...posts], posts };
    return before?.posts === posts ? before : fresh;
  });
  if (state.posts !== posts) setState({ items: [...posts], posts });
  const take = (now: typeof state, event: PostEvent) => ({
    ...now,
    items: applyPostEvent(now.items, event),
  });
  const keep = useEffectEvent(() => leave(key, { state, take }));
  useEffect(() => keep(), [key, state]);
  useGlobalEvent<PostEvent>(POST_EVENT, (event) =>
    setState((current) => take(current, event)),
  );
  return state.items;
}

const LIKE_FAILED = "Couldn't change your like. Please try again";

export function usePostLike({ id, liked, likes }: Post) {
  const { isAuthenticated } = useAuth();
  const openSignIn = useOpenSignIn();
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!isAuthenticated) return openSignIn();
    if (busy) return;
    setBusy(true);
    const next = !liked;
    tellPosts({
      post: { id, liked: next, likes: Math.max(0, likes + (next ? 1 : -1)) },
      type: "change",
    });
    const undo = (message: string) => {
      tellPosts({ post: { id, liked, likes }, type: "change" });
      toast(message);
    };
    try {
      const saved = await setPostLikeAction(id, next);
      if (saved.success)
        tellPosts({
          post: { id, liked: saved.liked, likes: saved.likes },
          type: "change",
        });
      else undo(saved.error);
    } catch (error) {
      report("Post like", error);
      undo(toUserMessage(error, { fallback: LIKE_FAILED }));
    } finally {
      setBusy(false);
    }
  };

  return { busy, toggle };
}
