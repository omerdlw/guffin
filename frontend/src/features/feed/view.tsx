import { type JSX, useState } from "react";
import { useGlobalEvent } from "@omerdlw/core/hooks";
import { Button, toast } from "@omerdlw/ui-sdk";
import type {
  Feed,
  FeedCursor,
  FeedExtras,
} from "@guffin/shared/features/posts/model";
import { DockClear } from "@/design/dock/control";
import { EmptyLine } from "@/design/primitives/empty-line";
import { cn } from "@/design/tokens";
import { getFeedPageAction } from "@/features/posts/actions";
import { FEED_COLUMNS, FEED_FRAME, FEED_PAGE } from "@/features/posts/classes";
import { InlineComposer } from "@/features/posts/composer/inline";
import { POST_EVENT } from "@/features/posts/events";
import { usePosts } from "@/features/posts/hooks";
import { POST_ROW, PostList } from "@/features/posts/list";
import type { PostEvent } from "@/features/posts/page";
import { useRouter } from "@/lib/router";
import { refreshPages } from "@/lib/stale";
import { FeedDock, FeedTabs, useFeedTab } from "./chrome";
import { FriendsRow, ReviewRow } from "./extras";
import { useFreshPosts } from "./fresh";
import { FeedSide, type SideData, SidePart } from "./side";
import { countOnTop, type Insert, sideFriends, weave } from "./weave";

function NothingFollowed(): JSX.Element {
  const { choose } = useFeedTab("following");
  return (
    <div className="flex flex-col items-center gap-4">
      <EmptyLine>Nothing here yet</EmptyLine>
      <Button onClick={() => choose("for-you")} size="sm">
        See what everyone says
      </Button>
    </div>
  );
}

function InsertRow({
  insert,
  side,
}: {
  insert: Insert;
  side: SideData;
}): JSX.Element {
  switch (insert.kind) {
    case "friends":
      return <FriendsRow title={insert.title} />;
    case "review":
      return <ReviewRow review={insert.review} />;
    case "side":
      return (
        <div className="py-5">
          <SidePart data={side} section={insert.section} />
        </div>
      );
  }
}

const insertKey = (insert: Insert): string => {
  if (insert.kind === "side") return insert.section;
  return insert.kind === "review"
    ? insert.review.id
    : `${insert.title.media}:${insert.title.id}`;
};

function FeedPosts({
  extras,
  feed,
  first,
  onRenew,
  side,
}: {
  extras: FeedExtras;
  feed: Feed;
  first: readonly string[];
  onRenew: () => void;
  side: SideData;
}): JSX.Element {
  const { page, tab } = feed;
  const posts = usePosts<FeedCursor>({
    accepts: (post) => !post.parentId,
    first: page,
    gaps: false,
    load: (after) => getFeedPageAction(tab, after),
    name: `feed:${tab}`,
    order: tab === "for-you" ? "given" : "newest",
    quiet: true,
  });
  const { isFresh, settle } = useFreshPosts(tab, page);
  const [asked, setAsked] = useState<Feed["page"] | null>(null);

  if (asked && asked !== page) {
    setAsked(null);
    settle(page);
  }

  const show = async () => {
    setAsked(page);
    posts.restart();
    onRenew();
    window.scrollTo({ behavior: "instant", top: 0 });
    try {
      await refreshPages();
    } catch {
      setAsked(null);
      toast("Couldn't load the new posts. Please try again");
    }
  };

  const onTop = countOnTop(
    posts.items.map(({ id }) => id),
    first,
  );
  const inserts = weave({
    ended: !posts.hasMore,
    extras,
    hasMembers: side.members.length > 0,
    lines: tab === "for-you",
    posts: posts.items.length - onTop,
  });

  return (
    <>
      {isFresh || posts.waiting ? (
        <button
          aria-busy={asked !== null || undefined}
          className="center h-12 w-full cursor-pointer border-b border-ui-border text-ui-md font-medium text-ui-primary hover:bg-ui-control"
          disabled={asked !== null}
          onClick={() => void show()}
          type="button"
        >
          Show new posts
        </button>
      ) : null}
      <PostList
        after={(index) =>
          inserts.get(index < 0 ? index : index - onTop)?.map((insert) => (
            <li
              className={cn(POST_ROW, insert.kind === "side" && "xl:hidden")}
              key={insertKey(insert)}
            >
              <InsertRow insert={insert} side={side} />
            </li>
          ))
        }
        empty={
          tab === "following" ? (
            <NothingFollowed />
          ) : (
            "Be the first to say something"
          )
        }
        posts={posts}
      />
    </>
  );
}

const heldOf = ({ extras, members, page }: Feed) => ({
  extras,
  first: page.items.map(({ id }) => id),
  hidden: [] as string[],
  members,
  renews: false,
});

function useHeld(feed: Feed) {
  const [held, setHeld] = useState(() => heldOf(feed));
  if (held.renews && held.extras !== feed.extras)
    setHeld({ ...heldOf(feed), hidden: held.hidden });
  const renew = () => setHeld((now) => ({ ...now, renews: true }));
  useGlobalEvent<PostEvent>(POST_EVENT, (event) => {
    if (event.type !== "hide") return;
    const { authorId } = event;
    setHeld((now) => ({
      ...now,
      hidden: [...now.hidden, authorId],
      renews: true,
    }));
  });
  return {
    ...held,
    members: held.members.filter(({ id }) => !held.hidden.includes(id)),
    renew,
  };
}

interface FeedProps {
  feed: Feed;
  isGuest: boolean;
}

function FeedColumns({ feed, isGuest }: FeedProps): JSX.Element {
  const { tab } = feed;
  const { extras, first, members, renew } = useHeld(feed);
  const router = useRouter();
  const side: SideData = {
    friends: sideFriends(extras.friends, tab === "for-you"),
    members,
    onFollow: () => void router.replace(`/?tab=${tab}`),
    topics: extras.topics,
  };
  return (
    <div className={FEED_COLUMNS}>
      <div className={cn(FEED_FRAME, "xl:col-start-2")}>
        <DockClear extra="2rem" />
        <FeedTabs tab={tab} />
        <InlineComposer isGuest={isGuest} />
        <section data-section="posts">
          <FeedPosts
            extras={extras}
            feed={feed}
            first={first}
            onRenew={renew}
            side={side}
          />
        </section>
      </div>
      <FeedSide data={side} />
    </div>
  );
}

export function FeedView({ feed, isGuest }: FeedProps): JSX.Element {
  return (
    <main className={FEED_PAGE} id="main">
      <FeedDock tab={feed.tab} />
      <h1 className="sr-only">Guffin</h1>
      <FeedColumns feed={feed} isGuest={isGuest} key={feed.tab} />
    </main>
  );
}
