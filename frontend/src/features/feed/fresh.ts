import { useEffect, useRef, useState } from "react";
import { report } from "@omerdlw/core/utils";
import type {
  FeedPage,
  FeedTab,
  PostCursor,
  PostPage,
  ThreadPost,
} from "@guffin/shared/features/posts/model";
import { hasNewPostsAction } from "@/features/posts/actions";
import { compare, placeOf } from "@/features/posts/page";

const ASK_EVERY_MS = 60_000;

export const newestOf = ({
  items,
  newest,
}: Pick<PostPage<ThreadPost>, "items"> &
  Pick<FeedPage, "newest">): PostCursor | null =>
  newest ??
  items
    .map(placeOf)
    .reduce<PostCursor | null>(
      (latest, place) =>
        latest && compare(latest, place) >= 0 ? latest : place,
      null,
    );

export function useFreshPosts(tab: FeedTab, first: FeedPage) {
  const [since, setSince] = useState(() => newestOf(first));
  const [isFresh, setFresh] = useState(false);
  const askedAt = useRef(0);

  useEffect(() => {
    askedAt.current = Date.now();
  }, []);

  useEffect(() => {
    if (isFresh) return;
    let gone = false;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - askedAt.current < ASK_EVERY_MS) return;
      askedAt.current = Date.now();
      hasNewPostsAction(tab, since)
        .then((read) => {
          if (!gone && read.success && read.fresh) setFresh(true);
        })
        .catch((error: unknown) => report("New posts", error, "warn"));
    };
    window.addEventListener("focus", ask);
    document.addEventListener("visibilitychange", ask);
    return () => {
      gone = true;
      window.removeEventListener("focus", ask);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [isFresh, since, tab]);

  return {
    isFresh,
    settle: (page: FeedPage) => {
      setSince(newestOf(page));
      setFresh(false);
    },
  };
}
