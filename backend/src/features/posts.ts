import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import {
  type Feed,
  FEED_PAGE_SIZE,
  type FeedCursor,
  type FeedPage,
  type FeedTab,
  getPostProblem,
  type GonePost,
  isGone,
  type Post,
  POST_ALT_MAX,
  type PostAttachment,
  type PostCursor,
  type PostDraft,
  type PostPage,
  type PostStill,
  type PostTag,
  type PostThread,
  type RankedCursor,
  type TagKind,
  type ThreadPost,
} from "@guffin/shared/features/posts/model";
import { mediaUrl } from "@guffin/shared/features/settings/media";
import {
  type ActionResult,
  BAD_REQUEST,
  fail,
  ok,
} from "@guffin/shared/lib/result";
import { titleHref } from "@guffin/shared/lib/site";
import { loadAccountPage } from "#features/account";
import { readFeedExtras } from "#features/feed.extras";
import { getSuggestedMembers } from "#features/home";
import { readListPreviews } from "#features/lists";
import { getPersonDetails } from "#features/person";
import { removePostPictures } from "#features/posts.media";
import {
  type Candidate,
  rankPosts,
  reasonOf,
  type Taste,
} from "#features/posts.rank";
import {
  type Reader,
  readCandidates,
  readChosen,
  readTaste,
  readTitles,
} from "#features/posts.taste";
import { unhidden } from "#features/safety";
import { ID, readAction, TMDB_ID, writeAction } from "#lib/action";
import { getOptionalUser } from "#lib/auth";
import { type Session, viewer } from "#lib/db";
import { afterResponse } from "#lib/request";
import {
  accountFollows,
  accounts,
  accountSeriesReviews,
  lists,
  postLikes,
  postMedia,
  posts,
  postTags,
  reviews,
} from "#lib/schema";
import {
  getAnySeriesDetails,
  getMovieDetails,
  getSeriesDetails,
} from "#lib/tmdb";

const POST_GONE = "That post is no longer there";

const EXCERPT_LENGTH = 240;

const ABOVE_MAX = 20;

const LIST_POSTERS = 3;

const BELOW_DEPTH = 2;

const BELOW_EACH = 3;

const COLUMNS = {
  authorId: posts.accountId,
  avatarUrl: accounts.avatarUrl,
  content: posts.content,
  createdAt: posts.createdAt,
  deletedAt: posts.deletedAt,
  displayName: accounts.displayName,
  editedAt: posts.editedAt,
  id: posts.id,
  isSpoiler: posts.isSpoiler,
  likes: posts.likesCount,
  listId: posts.listId,
  parentId: posts.parentId,
  replies: posts.repliesCount,
  reviewId: posts.reviewId,
  seriesReviewId: posts.seriesReviewId,
  username: sql<string>`${accounts.username}`,
};

const selectPosts = (session: Session) =>
  session.db
    .select(COLUMNS)
    .from(posts)
    .innerJoin(
      accounts,
      and(eq(accounts.id, posts.accountId), isNotNull(accounts.username)),
    );

type PostRow = Awaited<ReturnType<typeof selectPosts>>[number];

function groupBy<T>(rows: readonly T[], key: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}

const present = (ids: readonly (string | null)[]): string[] =>
  ids.filter((id) => id !== null);

async function readAttachments(
  session: Session,
  rows: readonly PostRow[],
): Promise<Map<string, PostAttachment>> {
  const reviewIds = present(rows.map((row) => row.reviewId));
  const seriesIds = present(rows.map((row) => row.seriesReviewId));
  const listIds = present(rows.map((row) => row.listId));
  const reviewColumns = (
    table: typeof accountSeriesReviews | typeof reviews,
  ) => ({
    content: table.content,
    id: table.id,
    isSpoiler: table.isSpoiler,
    posterPath: table.posterPath,
    rating: table.rating,
    title: table.title,
    tmdbId: table.tmdbId,
  });
  const [films, series, kept, previews] = await Promise.all([
    reviewIds.length
      ? session.db
          .select(reviewColumns(reviews))
          .from(reviews)
          .where(inArray(reviews.id, reviewIds))
      : [],
    seriesIds.length
      ? session.db
          .select(reviewColumns(accountSeriesReviews))
          .from(accountSeriesReviews)
          .where(inArray(accountSeriesReviews.id, seriesIds))
      : [],
    listIds.length
      ? session.db
          .select({
            films: lists.itemsCount,
            id: lists.id,
            slug: lists.slug,
            title: lists.title,
          })
          .from(lists)
          .where(and(inArray(lists.id, listIds), eq(lists.isPrivate, false)))
      : [],
    listIds.length ? readListPreviews(session, listIds, LIST_POSTERS) : null,
  ]);
  const toReview =
    (media: "movie" | "series") =>
    ({
      content,
      tmdbId,
      title,
      ...review
    }: (typeof films)[number]): [string, PostAttachment] => [
      review.id,
      {
        ...review,
        excerpt: [...(content ?? "").trim()].slice(0, EXCERPT_LENGTH).join(""),
        kind: "review",
        media,
        title: title ?? "",
        tmdbId: tmdbId ?? 0,
      },
    ];
  return new Map([
    ...films.map(toReview("movie")),
    ...series.map(toReview("series")),
    ...kept.map((list): [string, PostAttachment] => [
      list.id,
      { ...list, kind: "list", previews: previews?.get(list.id) ?? [] },
    ]),
  ]);
}

async function fill(
  { session, viewerId }: Reader,
  rows: readonly PostRow[],
): Promise<ThreadPost[]> {
  const ids = rows.filter((row) => !row.deletedAt).map(({ id }) => id);
  const [media, tags, liked, attached] = await Promise.all([
    ids.length
      ? session.db
          .select()
          .from(postMedia)
          .where(inArray(postMedia.postId, ids))
          .orderBy(asc(postMedia.position))
      : [],
    ids.length
      ? session.db
          .select()
          .from(postTags)
          .where(inArray(postTags.postId, ids))
          .orderBy(asc(postTags.position))
      : [],
    ids.length && viewerId
      ? session.db
          .select({ postId: postLikes.postId })
          .from(postLikes)
          .where(
            and(
              eq(postLikes.accountId, viewerId),
              inArray(postLikes.postId, ids),
            ),
          )
      : [],
    readAttachments(session, rows),
  ]);
  const pictures = groupBy(media, (row) => row.postId ?? "");
  const tagged = groupBy(tags, (row) => row.postId);
  const likes = new Set(liked.map(({ postId }) => postId));

  return rows.map((row): GonePost | Post => {
    const { createdAt, id, parentId, replies } = row;
    if (row.deletedAt) return { createdAt, gone: true, id, parentId, replies };
    const attachedId = row.reviewId ?? row.seriesReviewId ?? row.listId;
    return {
      attachment: (attachedId && attached.get(attachedId)) || null,
      author: {
        avatarUrl: row.avatarUrl,
        displayName: row.displayName?.trim() || row.username,
        username: row.username,
      },
      authorId: row.authorId,
      content: row.content,
      createdAt,
      editedAt: row.editedAt,
      id,
      isSpoiler: row.isSpoiler,
      liked: likes.has(id),
      likes: row.likes,
      parentId,
      pictures: (pictures.get(id) ?? []).map((picture) => ({
        alt: picture.alt,
        height: picture.height,
        id: picture.id,
        url: mediaUrl(picture.key),
        width: picture.width,
      })),
      replies,
      tags: (tagged.get(id) ?? []).map((tag) => ({
        id: tag.tmdbId,
        imagePath: tag.imagePath,
        kind: tag.kind as TagKind,
        name: tag.name,
      })),
    };
  });
}

const past = ({ at, id }: PostCursor, direction: "<" | ">"): SQL =>
  sql`(${posts.createdAt}, ${posts.id}) ${sql.raw(direction)} (${at}::timestamptz, ${id}::uuid)`;

async function readPage(
  reader: Reader,
  where: SQL | undefined,
  { after, oldest = false }: { after: PostCursor | null; oldest?: boolean },
): Promise<PostPage<ThreadPost>> {
  const order = oldest ? asc : desc;
  const rows = await selectPosts(reader.session)
    .where(and(where, after ? past(after, oldest ? ">" : "<") : undefined))
    .orderBy(order(posts.createdAt), order(posts.id))
    .limit(FEED_PAGE_SIZE + 1);
  const page = rows.slice(0, FEED_PAGE_SIZE);
  const last = page.at(-1);
  return {
    items: await fill(reader, page),
    next:
      rows.length > FEED_PAGE_SIZE && last
        ? { at: last.createdAt, id: last.id }
        : null,
  };
}

const standing = and(isNull(posts.parentId), isNull(posts.deletedAt));

const STILLS_WAIT_MS = 1500;

function subjectOf({ attachment, pictures, tags }: Post): PostTag | null {
  if (attachment || pictures.length > 0) return null;
  const titles = tags.filter(({ kind }) => kind !== "person");
  return titles.length === 1 ? titles[0]! : null;
}

async function readStill({ id, kind }: PostTag): Promise<PostStill | null> {
  const media = kind === "series" ? "series" : "movie";
  const found =
    media === "series"
      ? await getAnySeriesDetails(id)
      : await getMovieDetails(id);
  if (!found.success || !found.data.backdropPath) return null;
  return {
    href: titleHref(media, id),
    path: found.data.backdropPath,
    title: found.data.title,
  };
}

async function withStills(page: FeedPage): Promise<FeedPage> {
  const subjects = page.items.map(subjectOf);
  if (subjects.every((subject) => subject === null)) return page;
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), STILLS_WAIT_MS);
  });
  const stills = await Promise.all(
    subjects.map((subject) =>
      subject
        ? Promise.race([readStill(subject).catch(() => null), late])
        : null,
    ),
  );
  clearTimeout(timer);
  return {
    ...page,
    items: page.items.map((post, i) => ({ ...post, still: stills[i] ?? null })),
  };
}

function inFeed(tab: FeedTab, viewerId: string | null): SQL | undefined {
  const isPublic = eq(accounts.isPrivate, false);
  if (!viewerId) return and(standing, isPublic);
  return and(
    standing,
    or(
      tab === "for-you" ? isPublic : undefined,
      eq(posts.accountId, viewerId),
      sql`exists (select 1 from ${accountFollows} f where f.follower_id = ${viewerId} and f.following_id = ${posts.accountId} and f.status = 'accepted')`,
    ),
    unhidden(posts.accountId),
  );
}

async function showRanked(
  reader: Reader,
  chosen: readonly Candidate[],
  titles: Taste["titles"],
): Promise<Post[]> {
  const read = await readPosts(
    reader,
    chosen.map(({ id }) => id),
  );
  const reasons = new Map(
    chosen.map((post) => [
      post.id,
      post.authorId === reader.viewerId ? null : reasonOf(post, titles),
    ]),
  );
  return read.flatMap((post) =>
    isGone(post) ? [] : { ...post, reason: reasons.get(post.id) ?? null },
  );
}

async function readFirstRanked(
  reader: Reader,
  eligible: SQL | undefined,
): Promise<FeedPage> {
  const { candidates, newest, tail } = await readCandidates(reader, eligible);
  const taste = await readTaste(reader, candidates);
  const order = rankPosts(candidates, taste, Date.now());
  const byId = new Map(candidates.map((post) => [post.id, post]));
  const queue = order.slice(FEED_PAGE_SIZE);
  return {
    items: await showRanked(
      reader,
      order.slice(0, FEED_PAGE_SIZE).flatMap((id) => byId.get(id) ?? []),
      taste.titles,
    ),
    newest,
    next: queue.length > 0 || tail ? { queue, tail } : null,
  };
}

async function readRankedPage(
  reader: Reader,
  after: RankedCursor | null,
): Promise<FeedPage> {
  const eligible = inFeed("for-you", reader.viewerId);
  if (!after) return readFirstRanked(reader, eligible);
  const { tail } = after;
  let { queue } = after;
  while (queue.length > 0) {
    const chosen = await readChosen(
      reader,
      queue.slice(0, FEED_PAGE_SIZE),
      eligible,
    );
    queue = queue.slice(FEED_PAGE_SIZE);
    if (chosen.length === 0) continue;
    const titles = await readTitles(reader, chosen);
    return {
      items: await showRanked(reader, chosen, titles),
      next: queue.length > 0 || tail ? { queue, tail } : null,
    };
  }
  if (!tail) return { items: [], next: null };
  const older = (await readPage(reader, eligible, {
    after: tail,
  })) as PostPage;
  return {
    items: older.items,
    next: older.next && { queue: [], tail: older.next },
  };
}

const readFeedPage = async (
  reader: Reader,
  tab: FeedTab,
  after: FeedCursor | null,
): Promise<FeedPage> => {
  const isRanked = after !== null && "queue" in after;
  return withStills(
    tab === "for-you"
      ? await readRankedPage(reader, isRanked ? after : null)
      : ((await readPage(reader, inFeed(tab, reader.viewerId), {
          after: isRanked ? null : after,
        })) as PostPage),
  );
};

async function readBelow(
  reader: Reader,
  replies: readonly ThreadPost[],
): Promise<Map<string, ThreadPost[]>> {
  const answered = replies.filter((post) => post.replies > 0);
  if (answered.length === 0) return new Map();
  const ids = sql.join(
    answered.map(({ id }) => sql`${id}::uuid`),
    sql`, `,
  );
  const answers = (parent: SQL) => sql`
    select p.id from public.posts p
    where p.parent_id = ${parent} and not private.hides(p.account_id)
    order by p.created_at, p.id
    limit ${BELOW_EACH}::integer
  `;
  const { rows } = await reader.session.db.execute<{
    id: string;
    top: string;
  }>(sql`
    with recursive below as (
      select a.id, s.id as top, 1 as depth
      from public.posts s cross join lateral (${answers(sql`s.id`)}) a
      where s.id in (${ids})
      union all
      select a.id, b.top, b.depth + 1
      from below b cross join lateral (${answers(sql`b.id`)}) a
      where b.depth < ${BELOW_DEPTH}::integer
    )
    select id, top from below
  `);
  const found = new Map(
    (
      await readPosts(
        reader,
        rows.map(({ id }) => id),
      )
    ).map((post) => [post.id, post]),
  );
  return new Map(
    [...groupBy(rows, ({ top }) => top)].map(([top, group]) => [
      top,
      group
        .flatMap(({ id }) => found.get(id) ?? [])
        .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)),
    ]),
  );
}

async function readReplies(
  reader: Reader,
  id: string,
  after: PostCursor | null,
): Promise<PostPage<ThreadPost>> {
  const page = await readPage(
    reader,
    and(
      eq(posts.parentId, id),
      reader.viewerId ? unhidden(posts.accountId) : undefined,
    ),
    { after, oldest: true },
  );
  const below = await readBelow(reader, page.items);
  return {
    ...page,
    items: page.items.map((post) => ({
      ...post,
      below: below.get(post.id) ?? [],
    })),
  };
}

async function readPosts(
  reader: Reader,
  ids: readonly string[],
): Promise<ThreadPost[]> {
  if (ids.length === 0) return [];
  const rows = await selectPosts(reader.session).where(
    inArray(posts.id, [...ids]),
  );
  const found = await fill(reader, rows);
  return ids.flatMap((id) => found.find((post) => post.id === id) ?? []);
}

async function readPost(reader: Reader, id: string): Promise<Post | null> {
  const [post] = await readPosts(reader, [id]);
  return post && !("gone" in post) ? post : null;
}

async function readAbove(reader: Reader, id: string): Promise<ThreadPost[]> {
  const { rows } = await reader.session.db.execute<{ id: string }>(sql`
    with recursive above as (
      select p.id, p.parent_id, 0 as depth from public.posts p where p.id = ${id}::uuid
      union all
      select p.id, p.parent_id, a.depth + 1
      from public.posts p join above a on p.id = a.parent_id
      where a.depth < ${ABOVE_MAX}::integer
    )
    select id from above where depth > 0 order by depth desc
  `);
  return readPosts(
    reader,
    rows.map((row) => row.id),
  );
}

async function countFollows({ session, viewerId }: Reader): Promise<number> {
  if (!viewerId) return 0;
  const [row] = await session.db
    .select({ total: count() })
    .from(accountFollows)
    .where(
      and(
        eq(accountFollows.followerId, viewerId),
        eq(accountFollows.status, "accepted"),
      ),
    );
  return row?.total ?? 0;
}

const readerOf = async (): Promise<Reader> => {
  const viewerId = (await getOptionalUser())?.id ?? null;
  return { session: viewer(viewerId), viewerId };
};

async function getFeed(wanted: FeedTab, chosen = false): Promise<Feed> {
  const reader = await readerOf();
  const follows = await countFollows(reader);
  const tab =
    !reader.viewerId || (follows === 0 && !chosen) ? "for-you" : wanted;
  const [page, members, extras] = await Promise.all([
    readFeedPage(reader, tab, null),
    getSuggestedMembers(),
    readFeedExtras(reader),
  ]);
  return { extras, follows, members, page, tab };
}

async function getPostThread(id: string): Promise<PostThread | null> {
  if (!ID.safeParse(id).success) return null;
  const reader = await readerOf();
  const [[post], above, replies, [author]] = await Promise.all([
    readPosts(reader, [id]),
    readAbove(reader, id),
    readReplies(reader, id, null),
    reader.session.db
      .select({ isPrivate: accounts.isPrivate })
      .from(posts)
      .innerJoin(accounts, eq(accounts.id, posts.accountId))
      .where(eq(posts.id, id)),
  ]);
  return post
    ? { above, isPrivate: author?.isPrivate ?? true, post, replies }
    : null;
}

async function readAccountPosts(username: string, after: PostCursor | null) {
  const { account, session, viewerId } = await loadAccountPage(username);
  return readPage(
    { session, viewerId },
    and(standing, eq(posts.accountId, account.id)),
    { after },
  ) as Promise<PostPage>;
}

const TAG_GONE = "One of the tags could not be found";

const TMDB_DOWN = "Couldn't reach the film data. Please try again";

async function readTag({
  id,
  kind,
}: PostDraft["tags"][number]): Promise<PostTag | { error: string }> {
  const refused = (error: { kind: string }) => ({
    error:
      error.kind === "not_found" || error.kind === "invalid_request"
        ? TAG_GONE
        : TMDB_DOWN,
  });
  if (kind === "person") {
    const found = await getPersonDetails(id);
    return found.success
      ? { id, imagePath: found.data.profilePath, kind, name: found.data.name }
      : refused(found.error);
  }
  const found =
    kind === "movie" ? await getMovieDetails(id) : await getSeriesDetails(id);
  return found.success
    ? { id, imagePath: found.data.posterPath, kind, name: found.data.title }
    : refused(found.error);
}

const CURSOR = z
  .object({ at: z.iso.datetime({ offset: true }), id: ID })
  .nullable();

const QUEUE_MAX = 250;

const FEED_CURSOR = z.union([
  z.object({ queue: z.array(ID).max(QUEUE_MAX), tail: CURSOR }),
  CURSOR,
]);

const TAB = z.enum(["for-you", "following"]);

const DRAFT = z
  .object({
    attachment: z
      .object({ id: ID, kind: z.enum(["list", "review"]) })
      .nullable(),
    content: z.string().max(4000, "A post can be up to 500 characters").trim(),
    isSpoiler: z.boolean(),
    media: z.array(
      z.object({ alt: z.string().trim().max(POST_ALT_MAX), id: ID }),
    ),
    parentId: ID.nullable(),
    tags: z.array(
      z.object({ id: TMDB_ID, kind: z.enum(["movie", "person", "series"]) }),
    ),
  })
  .superRefine((draft, context) => {
    const problem = getPostProblem(draft);
    if (problem) context.addIssue({ code: "custom", message: problem });
  });

async function attachmentKeys(
  session: Session,
  attachment: PostDraft["attachment"],
) {
  if (!attachment) return {};
  if (attachment.kind === "list") return { listId: attachment.id };
  const [film] = await session.db
    .select({ id: reviews.id })
    .from(reviews)
    .where(eq(reviews.id, attachment.id));
  return film ? { reviewId: attachment.id } : { seriesReviewId: attachment.id };
}

async function write(
  draft: z.output<typeof DRAFT>,
  key: string,
  { session, userId }: { session: Session; userId: string },
): Promise<ActionResult<{ post: Post }>> {
  const tags: PostTag[] = [];
  for (const tag of await Promise.all(draft.tags.map(readTag))) {
    if ("error" in tag) return fail(tag.error);
    tags.push(tag);
  }
  const id = await session.call("create_post", {
    p_post: {
      ...(await attachmentKeys(session, draft.attachment)),
      content: draft.content,
      id: key,
      isSpoiler: draft.isSpoiler,
      media: draft.media,
      parentId: draft.parentId,
      tags: tags.map(({ id: tmdbId, ...tag }) => ({ ...tag, tmdbId })),
    },
  });
  const post = await readPost({ session, viewerId: userId }, id);
  return post ? ok({ post }) : fail(POST_GONE);
}

const newPost = writeAction(
  {
    fallback: "Couldn't post this. Please try again",
    input: [DRAFT, ID],
    name: "Post",
    perMinute: 5,
    scope: "post-create",
  },
  ([draft, key], context) => write(draft, key, context),
);

const newReply = writeAction(
  {
    fallback: "Couldn't send your reply. Please try again",
    input: [DRAFT, ID],
    name: "Post reply",
    perMinute: 20,
    scope: "post-reply",
  },
  ([draft, key], context) => write(draft, key, context),
);

const createPostAction = (
  draft: PostDraft,
  key: string,
): Promise<ActionResult<{ post: Post }>> =>
  draft?.parentId ? newReply(draft, key) : newPost(draft, key);

const editPostAction = writeAction(
  {
    fallback: "Couldn't save your post. Please try again",
    input: [
      ID,
      z.string().max(4000, "A post can be up to 500 characters").trim(),
    ],
    name: "Post edit",
    perMinute: 20,
    scope: "post-edit",
  },
  async (
    [id, content],
    { session, userId },
  ): Promise<ActionResult<{ post: Post }>> => {
    const [changed] = await session.db
      .update(posts)
      .set({ content })
      .where(and(eq(posts.id, id), eq(posts.accountId, userId)))
      .returning({ id: posts.id });
    const post = changed
      ? await readPost({ session, viewerId: userId }, id)
      : null;
    return post ? ok({ post }) : fail(POST_GONE);
  },
);

const deletePostAction = writeAction(
  {
    fallback: "Couldn't delete this post. Please try again",
    input: [ID],
    name: "Post delete",
    perMinute: 60,
    scope: "post-delete",
  },
  async ([id], { session }): Promise<ActionResult> => {
    const keys = await session.call("delete_post", { p_post_id: id });
    afterResponse(() => removePostPictures(keys));
    return ok();
  },
);

const setPostLikeAction = writeAction(
  {
    fallback: "Couldn't change your like. Please try again",
    input: [ID, z.boolean()],
    name: "Post like",
    perMinute: 60,
    scope: "post-like",
  },
  async (
    [id, on],
    { session, userId },
  ): Promise<ActionResult<{ liked: boolean; likes: number }>> => {
    if (on)
      await session.db
        .insert(postLikes)
        .values({ accountId: userId, postId: id })
        .onConflictDoNothing();
    else
      await session.db
        .delete(postLikes)
        .where(and(eq(postLikes.postId, id), eq(postLikes.accountId, userId)));
    const [row] = await session.db
      .select({ likes: posts.likesCount })
      .from(posts)
      .where(eq(posts.id, id));
    return row ? ok({ liked: on, likes: row.likes }) : fail(POST_GONE);
  },
);

const FEED_FAILED = "Couldn't load more posts. Please try again";

const getFeedPageAction = readAction(
  { fallback: FEED_FAILED, input: [TAB, FEED_CURSOR], name: "Feed page" },
  async (
    [tab, after],
    { session, userId },
  ): Promise<ActionResult<{ page: FeedPage }>> =>
    ok({ page: await readFeedPage({ session, viewerId: userId }, tab, after) }),
);

const hasNewPostsAction = readAction(
  {
    fallback: "Couldn't look for new posts",
    input: [TAB, CURSOR],
    name: "New posts",
  },
  async (
    [tab, since],
    { session, userId },
  ): Promise<ActionResult<{ fresh: boolean }>> => {
    const rows = await session.db
      .select({ id: posts.id })
      .from(posts)
      .innerJoin(
        accounts,
        and(eq(accounts.id, posts.accountId), isNotNull(accounts.username)),
      )
      .where(
        and(
          inFeed(tab, userId),
          since ? past(since, ">") : undefined,
          userId ? ne(posts.accountId, userId) : undefined,
        ),
      )
      .limit(1);
    return ok({ fresh: rows.length > 0 });
  },
);

const getRepliesAction = readAction(
  { fallback: FEED_FAILED, input: [ID, CURSOR], name: "Post replies" },
  async (
    [id, after],
    { session, userId },
  ): Promise<ActionResult<{ page: PostPage<ThreadPost> }>> =>
    ok({ page: await readReplies({ session, viewerId: userId }, id, after) }),
);

const getAccountPostsAction = readAction(
  {
    fallback: FEED_FAILED,
    input: [z.string().min(1).max(100), CURSOR],
    invalid: BAD_REQUEST,
    name: "Account posts",
  },
  async ([username, after]): Promise<ActionResult<{ page: PostPage }>> =>
    ok({ page: await readAccountPosts(username, after) }),
);

export const actions = {
  createPostAction,
  deletePostAction,
  editPostAction,
  getAccountPostsAction,
  getFeedPageAction,
  getRepliesAction,
  hasNewPostsAction,
  setPostLikeAction,
};

export const reads = {
  getAccountPosts: (username: string) => readAccountPosts(username, null),
  getFeed,
  getPostThread,
};
