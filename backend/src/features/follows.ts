import { and, count, desc, eq } from "drizzle-orm";
import { onPgError, type Session, viewer } from "#lib/db";
import { revalidateAccount } from "#features/account";
import { accountFollows, accounts } from "#lib/schema";
import { z } from "zod";
import { ID, readAction, TMDB_ID, writeAction } from "#lib/action";
import {
  type ActionResult,
  BAD_REQUEST,
  fail,
  ok,
} from "@guffin/shared/lib/result";
import {
  type Friend,
  type SocialProof,
  toPerson,
} from "@guffin/shared/features/follows/model";
import { UserError } from "@omerdlw/core/utils";
import { route } from "#lib/route";
import { isUuid } from "@guffin/shared/lib/params";

const FOLLOW_PAGE_SIZE = 50;

const REQUESTS_LIMIT = 100;

interface ProfileRow {
  avatar_url: string | null;
  display_name: string | null;
  username: string | null;
}

function toSocialUser(
  id: string,
  profile: ProfileRow | null | undefined,
  createdAt: string,
) {
  return {
    avatarUrl: profile?.avatar_url || null,
    createdAt,
    displayName: profile?.display_name || profile?.username || "Anonymous User",
    id,
    username: profile?.username || null,
  };
}

const pendingFor = (userId: string) =>
  and(
    eq(accountFollows.followingId, userId),
    eq(accountFollows.status, "pending"),
  );

const followBetween = (followerId: string, followingId: string) =>
  and(
    eq(accountFollows.followerId, followerId),
    eq(accountFollows.followingId, followingId),
  );

async function countFollowRequests(
  session: Session,
  userId: string,
): Promise<number> {
  const [row] = await session.db
    .select({ pending: count() })
    .from(accountFollows)
    .where(pendingFor(userId));
  return row?.pending ?? 0;
}

async function getFollowRequests(session: Session, userId: string) {
  const rows = await session.db
    .select({
      created_at: accountFollows.createdAt,
      follower: {
        id: accounts.id,
        avatar_url: accounts.avatarUrl,
        display_name: accounts.displayName,
        username: accounts.username,
      },
      follower_id: accountFollows.followerId,
    })
    .from(accountFollows)
    .leftJoin(accounts, eq(accounts.id, accountFollows.followerId))
    .where(pendingFor(userId))
    .orderBy(desc(accountFollows.createdAt))
    .limit(REQUESTS_LIMIT);
  return rows.map((row) =>
    toSocialUser(row.follower_id, row.follower, row.created_at),
  );
}

type FollowDirection = "followers" | "following";

async function getFollowPage(
  session: Session,
  {
    accountId,
    before,
    beforeId,
    direction,
  }: {
    accountId: string;
    before: string | null;
    beforeId: string | undefined;
    direction: FollowDirection;
  },
) {
  const fetched = await onPgError(
    "42501",
    () =>
      Promise.all([
        session.call("get_account_follows", {
          p_account_id: accountId,
          p_before: before,
          p_before_id: beforeId ?? null,
          p_direction: direction,
          p_limit: FOLLOW_PAGE_SIZE,
        }),
        before
          ? null
          : session.call("get_account_follow_counts", {
              p_account_id: accountId,
            }),
      ]),
    () => null,
  );
  if (!fetched) return null;

  const [rows, counts] = fetched;
  const last = rows.length === FOLLOW_PAGE_SIZE ? rows.at(-1) : null;
  const totals = counts?.[0];

  return {
    data: rows.map((row) => ({
      ...toSocialUser(row.account_id, row, row.followed_at),
      viewerStatus: row.viewer_status,
    })),
    next: last ? { before: last.followed_at, beforeId: last.follow_id } : null,
    total: totals ? totals[`${direction}_count`] : null,
  };
}

async function getFollowStatus(
  session: Session,
  userId: string,
  followingId: string,
) {
  const [data] = await session.db
    .select({ status: accountFollows.status })
    .from(accountFollows)
    .where(followBetween(userId, followingId))
    .limit(1);
  return data?.status || null;
}

async function answerFollowRequest(
  session: Session,
  userId: string,
  requesterId: string,
  accept: boolean,
): Promise<void> {
  const request = followBetween(requesterId, userId);
  if (accept) {
    await session.db
      .update(accountFollows)
      .set({ status: "accepted" })
      .where(request);
  } else {
    await session.db.delete(accountFollows).where(request);
  }
}

interface ProofRow {
  account_id: string;
  avatar_url: string | null;
  display_name: string | null;
  liked: boolean;
  rating: number | string | null;
  reviewed: boolean;
  username: string;
  watched: boolean;
  watchlisted: boolean;
}

function buildSocialProof(rows: readonly ProofRow[]): SocialProof {
  const friends: Friend[] = rows.map((row) => {
    const rating = row.rating === null ? null : Number(row.rating);
    return {
      ...toPerson(row),
      liked: row.liked,
      rating: rating !== null && Number.isFinite(rating) ? rating : null,
      reviewed: row.reviewed,
      watched: row.watched,
      watchlisted: row.watchlisted && !row.watched,
    };
  });

  const rated = friends.flatMap((friend) =>
    friend.rating === null ? [] : [friend.rating],
  );
  const countOf = (key: "liked" | "reviewed" | "watched" | "watchlisted") =>
    friends.filter((friend) => friend[key]).length;

  return {
    averageRating:
      rated.length > 0
        ? rated.reduce((sum, rating) => sum + rating, 0) / rated.length
        : null,
    counts: {
      liked: countOf("liked"),
      ratings: rated.length,
      reviews: countOf("reviewed"),
      watched: countOf("watched"),
      watchlist: countOf("watchlisted"),
    },
    friends,
  };
}

type FollowStatus = "accepted" | "pending";

async function readSocialProof(
  session: Session,
  media: "movie" | "series",
  tmdbId: number,
): Promise<SocialProof> {
  const data = await session.call(
    media === "series" ? "get_series_social_proof" : "get_movie_social_proof",
    { p_tmdb_id: tmdbId },
  );
  return buildSocialProof(data);
}

const getSocialProofAction = readAction(
  {
    fallback: "Couldn't load your friends' activity. Please try again",
    input: [z.enum(["movie", "series"]), TMDB_ID],
    name: "Social proof read",
  },
  async (
    [media, tmdbId],
    { session, userId },
  ): Promise<ActionResult<{ proof: SocialProof | null }>> =>
    ok({
      proof: userId ? await readSocialProof(session, media, tmdbId) : null,
    }),
);

const followAction = <S extends FollowStatus | null>(
  { fallback, name }: { fallback: string; name: string },
  change: (
    session: Session,
    userId: string,
    followingId: string,
  ) => Promise<ActionResult<{ status: S }>>,
) =>
  writeAction(
    {
      fallback,
      input: [ID, z.string().optional()],
      name,
      scope: "follow-change",
    },
    async (
      [followingId, targetUsername],
      { session, userId },
    ): Promise<ActionResult<{ status: S }>> => {
      if (followingId === userId) return fail(BAD_REQUEST);
      const result = await change(session, userId, followingId);
      if (result.success) revalidateAccount(targetUsername);
      return result;
    },
  );

const followUserAction = followAction<FollowStatus>(
  {
    fallback: "Couldn't follow this account. Please try again",
    name: "Follow",
  },
  async (session, userId, followingId) => {
    const [target] = await session.call("get_account_follow_target", {
      p_user_id: followingId,
    });
    if (!target) return fail("That account no longer exists");

    const status: FollowStatus = target.is_private ? "pending" : "accepted";
    await session.db
      .insert(accountFollows)
      .values({ followerId: userId, followingId, status })
      .onConflictDoUpdate({
        set: { status },
        target: [accountFollows.followerId, accountFollows.followingId],
      });
    return ok({ status });
  },
);

const unfollowUserAction = followAction<null>(
  {
    fallback: "Couldn't unfollow this account. Please try again",
    name: "Unfollow",
  },
  async (session, userId, followingId) => {
    await session.db
      .delete(accountFollows)
      .where(followBetween(userId, followingId));
    return ok({ status: null });
  },
);

function cursorTime(value: string | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

const MAYBE_ID = ID.optional().catch(undefined);

const followsQuery = z.object({
  before: z.string().optional().transform(cursorTime),
  beforeId: MAYBE_ID,
  followingId: MAYBE_ID,
  resource: z.string().optional(),
  userId: z.string().optional(),
});

async function followList(
  session: Session,
  direction: FollowDirection,
  accountId: string | undefined,
  { before, beforeId }: z.output<typeof followsQuery>,
) {
  if (!accountId || !isUuid(accountId)) {
    return { data: [], next: null, total: 0 };
  }
  const page = await getFollowPage(session, {
    accountId,
    before,
    beforeId,
    direction,
  });
  return (
    page ?? Response.json({ error: "This account is private" }, { status: 403 })
  );
}

async function readFollows(
  query: z.output<typeof followsQuery>,
  userId: string | null,
) {
  const { followingId, resource } = query;
  const session = viewer(userId);

  switch (resource) {
    case "inbox-count":
      return {
        count: userId ? await countFollowRequests(session, userId) : 0,
      };
    case "requests":
    case "inbox":
      return {
        data: userId ? await getFollowRequests(session, userId) : [],
      };
    case "followers":
    case "following":
      return followList(
        session,
        resource,
        query.userId || userId || undefined,
        query,
      );
    default:
      if (!userId || !followingId) return { status: null };
      return { status: await getFollowStatus(session, userId, followingId) };
  }
}

export const actions = {
  getSocialProofAction,
  followUserAction,
  unfollowUserAction,
};

export const routes = {
  "/api/social/follows": {
    GET: route({ caller: "viewer", query: followsQuery }, ({ query, user }) =>
      readFollows(query, user?.id ?? null),
    ),
    PATCH: route(
      {
        body: z.object({
          action: z.enum(["accept", "reject"]),
          requesterId: ID,
        }),
        caller: "user",
        limit: { perMinute: 60, scope: "social:follows:patch" },
      },
      async ({ body: { action, requesterId }, user }) => {
        const accept = action === "accept";
        await answerFollowRequest(
          viewer(user.id),
          user.id,
          requesterId,
          accept,
        );
        return { status: accept ? "accepted" : null, success: true };
      },
    ),
    DELETE: route(
      {
        body: z.object({ followerId: ID }),
        caller: "user",
        limit: { perMinute: 45, scope: "social:follows:mutate" },
      },
      async ({ body: { followerId }, user }) => {
        if (followerId === user.id) throw new UserError(BAD_REQUEST, 400);
        await answerFollowRequest(viewer(user.id), user.id, followerId, false);
        return { status: null, success: true };
      },
    ),
  },
};
