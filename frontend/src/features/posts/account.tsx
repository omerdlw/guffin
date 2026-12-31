import type { JSX } from "react";
import type { loadAccountPosts } from "./load";
import { getAccountPostsAction } from "./actions";
import { FEED_COLUMN } from "./classes";
import { usePosts } from "./hooks";
import { PostList } from "./list";

type Loaded = NonNullable<Awaited<ReturnType<typeof loadAccountPosts>>>;

export function AccountPostsView({
  account,
  isOwner,
  page,
}: Loaded): JSX.Element {
  const posts = usePosts({
    accepts: (post) => post.authorId === account.id && !post.parentId,
    first: page,
    gaps: false,
    load: (after) => getAccountPostsAction(account.username, after),
    name: `account:${account.id}`,
  });
  return (
    <section
      className={`${FEED_COLUMN} border-ui-border sm:border-x`}
      data-section="posts"
    >
      <PostList
        empty={isOwner ? "Say something and it shows up here" : "No posts yet"}
        posts={posts}
      />
    </section>
  );
}
