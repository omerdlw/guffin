import type { JSX } from "react";
import { useDockActionClass, useDockRegistration } from "@omerdlw/core/dock";
import { REGISTRY_SOURCES } from "@omerdlw/core/kernel";
import {
  isGone,
  type Post,
  type PostThread,
  type ThreadPost,
} from "@guffin/shared/features/posts/model";
import { postHref } from "@guffin/shared/lib/site";
import { ActionIcon, ActionLabel } from "@/design/dock/action";
import { DockClear } from "@/design/dock/control";
import { DockAction } from "@/design/dock/surface";
import { getRepliesAction } from "./actions";
import { PostCard, useWriteReply } from "./card";
import { FEED_FRAME, FEED_INSET, FEED_PAGE } from "./classes";
import { InlineComposer } from "./composer/inline";
import { useLivePosts, usePosts } from "./hooks";
import { PostList } from "./list";

const POST_ICON = "solar:chat-round-bold";

function ReplyAction(): JSX.Element {
  const actionClass = useDockActionClass();
  const reply = useWriteReply();
  return (
    <DockAction>
      <button
        className={actionClass({ className: "w-full" })}
        onClick={reply}
        type="button"
      >
        <ActionIcon icon={POST_ICON} />
        <ActionLabel>Reply</ActionLabel>
      </button>
    </DockAction>
  );
}

function PostDock({ id, post }: { id: string; post: Post | null }): null {
  const replies = post?.replies ?? 0;
  useDockRegistration(
    {
      action: post ? <ReplyAction /> : undefined,
      description: post
        ? `Post · ${replies} ${replies === 1 ? "reply" : "replies"}`
        : "This post was deleted",
      icon: post?.author.avatarUrl ?? POST_ICON,
      path: postHref(id),
      title: post?.author.displayName ?? "Post",
    },
    { priority: 270, source: REGISTRY_SOURCES.DYNAMIC },
  );
  return null;
}

export function PostView({ thread }: { thread: PostThread }): JSX.Element {
  const { id } = thread.post;
  return <Thread key={id} thread={thread} />;
}

function Thread({ thread }: { thread: PostThread }): JSX.Element {
  const { id } = thread.post;
  const above = useLivePosts(thread.above, `above:${id}`);
  const [main] = useLivePosts(standing(thread), `main:${id}`);
  const post = main && !isGone(main) ? main : null;
  const replies = usePosts({
    accepts: (reply) => reply.parentId === id,
    first: thread.replies,
    load: (after) => getRepliesAction(id, after),
    name: `replies:${id}`,
    order: "oldest",
  });

  return (
    <main className={FEED_PAGE} id="main">
      <PostDock id={id} post={post} />
      <h1 className="sr-only">
        {post ? `Post by ${post.author.displayName}` : "Deleted post"}
      </h1>
      <div className={FEED_FRAME}>
        <DockClear extra="2rem" />
        <div className={FEED_INSET}>
          {above.map((earlier) => (
            <PostCard key={earlier.id} post={earlier} standing="above" />
          ))}
          <PostCard
            post={
              main ?? {
                createdAt: thread.post.createdAt,
                gone: true,
                id,
                parentId: thread.post.parentId,
                replies: 0,
              }
            }
            standing="main"
          />
        </div>
        <div className="border-t border-ui-border">
          {post ? <InlineComposer to={post} /> : null}
        </div>
        <section aria-label="Replies" data-section="replies">
          <PostList
            empty={post ? "No replies yet" : "No replies"}
            posts={replies}
          />
        </section>
      </div>
    </main>
  );
}

const alone = new WeakMap<PostThread, ThreadPost[]>();

function standing(thread: PostThread): ThreadPost[] {
  const list = alone.get(thread) ?? [thread.post];
  alone.set(thread, list);
  return list;
}
