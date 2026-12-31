import { Fragment, type JSX, type ReactNode } from "react";
import { Button } from "@omerdlw/ui-sdk";
import type { ThreadPost } from "@guffin/shared/features/posts/model";
import { postHref } from "@guffin/shared/lib/site";
import { DockLink } from "@/design/dock/link";
import { EmptyLine } from "@/design/primitives/empty-line";
import { LoadMoreSentinel } from "@/design/primitives/load-more";
import { PostCard } from "./card";
import type { usePosts } from "./hooks";
import { FEED_INSET } from "./classes";
import { answersTo } from "./page";
import { PostSkeleton } from "./skeleton";

export const POST_ROW = `border-t border-ui-border first:border-t-0 ${FEED_INSET}`;

function PostBranch({
  below,
  post,
}: {
  below?: readonly ThreadPost[];
  post: ThreadPost;
}): JSX.Element {
  const all = below ?? post.below;
  const answers = answersTo(all, post.id);
  const more = all ? post.replies - answers.length : 0;
  return (
    <>
      <PostCard post={post} />
      {answers.length || more > 0 ? (
        <div className="mb-5 ml-5 border-l border-ui-border pl-4 sm:pl-5">
          {answers.length ? (
            <ul aria-label="Replies" className="flex flex-col">
              {answers.map((answer) => (
                <li key={answer.id}>
                  <PostBranch below={all} post={answer} />
                </li>
              ))}
            </ul>
          ) : null}
          {more > 0 ? (
            <DockLink
              className="inline-flex min-h-ui-sm items-center text-ui-md font-medium text-ui-primary"
              href={postHref(post.id)}
              variant="reveal"
            >
              {answers.length ? "Show " : "See "}
              {more} {answers.length ? "more " : ""}
              {more === 1 ? "reply" : "replies"}
            </DockLink>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

export function PostList({
  after,
  empty,
  posts,
}: {
  after?: (index: number) => ReactNode;
  empty: ReactNode;
  posts: Pick<
    ReturnType<typeof usePosts>,
    "hasMore" | "items" | "more" | "status"
  >;
}): JSX.Element {
  const { hasMore, items, more, status } = posts;
  if (items.length === 0 && !hasMore)
    return (
      <>
        {typeof empty === "string" ? <EmptyLine>{empty}</EmptyLine> : empty}
        {after ? <ul className="flex flex-col">{after(-1)}</ul> : null}
      </>
    );
  return (
    <div className="flex flex-col">
      <ul className="flex flex-col">
        {items.map((post, index) => (
          <Fragment key={post.id}>
            <li className={POST_ROW}>
              <PostBranch post={post} />
            </li>
            {after?.(index)}
          </Fragment>
        ))}
      </ul>
      {status === "failed" ? (
        <div className="flex flex-col items-center gap-3 py-8 text-ui-md text-ui-foreground-muted">
          Couldn’t load more posts
          <Button onClick={() => void more()} size="sm">
            Try again
          </Button>
        </div>
      ) : hasMore ? (
        <LoadMoreSentinel key={items.length} onVisible={() => void more()}>
          <div className={FEED_INSET}>
            <PostSkeleton />
          </div>
        </LoadMoreSentinel>
      ) : null}
    </div>
  );
}
