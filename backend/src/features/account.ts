import { report, UserError } from "@omerdlw/core/utils";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  or,
  sql,
} from "drizzle-orm";
import {
  onPgError,
  pick,
  type Session,
  type SnakeRow,
  viewer,
  admin,
} from "#lib/db";
import {
  accountActivity,
  accountBlocks,
  accountEmails,
  accounts,
  accountSeries,
  accountSeriesWatchlist,
  accountStats,
  accountWatched,
  lists,
  accountFavorites,
  accountSeriesFavorites,
  accountSettings,
} from "#lib/schema";
import { isUuid } from "@guffin/shared/lib/params";
import { accountHref } from "@guffin/shared/lib/site";
import {
  type AccountPatchInput,
  ACTIVITY_GROUPS,
  ACTIVITY_PAGE_SIZE,
  type ActivityGroup,
  type ActivityMedia,
  type ActivityPage,
  type ActivityRow,
  type CurrentAccount,
  getUsernameError,
  normalizeUsername,
  type PublicAccount,
  toActivityItem,
  ALERT_SETTINGS,
  type AlertSettings,
  DEFAULT_ALERT_SETTINGS,
  FAVORITES_MAX,
  profileBackdrop,
  profileSwatch,
} from "@guffin/shared/features/account/model";
import {
  LINKS_MAX,
  LOCATION_LENGTH_MAX,
  normalizeLink,
} from "@guffin/shared/features/account/links";
import { markStale, perRequest } from "#lib/request";
import {
  getOptionalUser,
  deleteAccount,
  requireRecentAuthentication,
} from "#lib/auth";
import { alias } from "drizzle-orm/pg-core";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  OFFSET,
  pageLoader,
  readAction,
  TMDB_ID,
  writeAction,
  forViewer,
} from "#lib/action";
import { type ActionResult, fail, ok } from "@guffin/shared/lib/result";
import { route } from "#lib/route";
import { EXPORT_LISTS } from "@guffin/shared/features/letterboxd/model";
import { letterboxdCsv } from "#features/letterboxd";
import { MEDIA_CACHE, mediaBucket, sniffImage } from "#lib/storage";
import {
  MEDIA_KIND_NAMES,
  MEDIA_KINDS,
  type MediaKind,
  mediaKeyOf,
  mediaUrl,
  isMediaKey,
} from "@guffin/shared/features/settings/media";

const missingAccount = () =>
  new UserError("That account no longer exists", 404);

const PUBLIC_ACCOUNT_KEYS = [
  "id",
  "username",
  "display_name",
  "avatar_url",
  "background_url",
  "bio",
  "is_private",
  "links",
  "location",
  "created_at",
] as const;

const PUBLIC_ACCOUNT_FIELDS = pick(accounts, PUBLIC_ACCOUNT_KEYS);

type AccountRow = Pick<
  SnakeRow<typeof accounts>,
  (typeof PUBLIC_ACCOUNT_KEYS)[number]
>;

function toPublicAccount(row: AccountRow): PublicAccount {
  return {
    avatarUrl: row.avatar_url || null,
    backgroundUrl: row.background_url || null,
    bio: row.bio || null,
    createdAt: row.created_at,
    displayName: row.display_name ?? "",
    id: row.id,
    isPrivate: row.is_private,
    links: row.links,
    location: row.location || null,
    username: row.username ?? "",
  };
}

const toCurrentAccount = (
  row: AccountRow,
  email: string | null,
): CurrentAccount => ({ ...toPublicAccount(row), email });

const optionalText = (value: unknown, maxLength: number): string | null =>
  String(value || "")
    .trim()
    .slice(0, maxLength) || null;

function checkedLinks(values: readonly string[] = []): string[] {
  const links = values
    .filter((value) => value.trim())
    .map((value) => {
      const link = normalizeLink(value);
      if (!link) throw new UserError(`"${value.trim()}" isn't a valid link`);
      return link;
    });
  return [...new Set(links)].slice(0, LINKS_MAX);
}

function checkedUsername(value: unknown): string {
  const username = normalizeUsername(value);
  const problem = getUsernameError(username);
  if (problem) throw new UserError(problem);
  return username;
}

function mergeAccountPatch(
  current: AccountRow,
  input: AccountPatchInput,
): AccountPatchInput {
  const given = Object.entries(input).filter(
    ([, value]) => value !== undefined,
  );
  return {
    avatarUrl: current.avatar_url,
    backgroundUrl: current.background_url,
    bio: current.bio,
    displayName: current.display_name ?? undefined,
    isPrivate: current.is_private,
    links: current.links,
    location: current.location,
    username: current.username ?? undefined,
    ...Object.fromEntries(given),
  };
}

function normalizeAccountPatch(input: AccountPatchInput) {
  const displayName = optionalText(input.displayName, 80);
  if (!displayName) throw new UserError("Add your name");

  return {
    avatarUrl: optionalText(input.avatarUrl, 2048),
    backgroundUrl: optionalText(input.backgroundUrl, 2048),
    bio: optionalText(input.bio, 500),
    displayName,
    isPrivate: input.isPrivate === true || input.isPrivate === "on",
    links: checkedLinks(input.links),
    location: optionalText(input.location, LOCATION_LENGTH_MAX),
    username: checkedUsername(input.username),
  };
}

async function readAccountEmail(
  session: Session,
  accountId: string,
): Promise<string | null> {
  const [row] = await session.db
    .select({ email: accountEmails.email })
    .from(accountEmails)
    .where(eq(accountEmails.accountId, accountId))
    .limit(1);
  return row?.email ?? null;
}

async function readAccountRow(
  session: Session,
  accountId: string,
): Promise<AccountRow> {
  const [row] = await session.db
    .select(PUBLIC_ACCOUNT_FIELDS)
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .limit(1);
  if (!row) throw missingAccount();
  return row;
}

async function getCurrentAccount({
  session,
  userId,
}: {
  session: Session;
  userId: string;
}): Promise<{ account: CurrentAccount }> {
  const [row, email] = await Promise.all([
    readAccountRow(session, userId),
    readAccountEmail(session, userId),
  ]);
  return { account: toCurrentAccount(row, email) };
}

async function getPublicAccount({
  session,
  username,
}: {
  session: Session;
  username?: string | null;
}): Promise<PublicAccount | null> {
  const identifier = (username ?? "").trim().toLowerCase();
  if (!identifier) return null;

  const [row] = await session.db
    .select(PUBLIC_ACCOUNT_FIELDS)
    .from(accounts)
    .where(
      isUuid(identifier)
        ? or(eq(accounts.username, identifier), eq(accounts.id, identifier))
        : eq(accounts.username, identifier),
    )
    .limit(1);
  return row ? toPublicAccount(row) : null;
}

export async function updateAccount({
  input,
  session,
  userId,
}: {
  input: AccountPatchInput;
  session: Session;
  userId: string;
}): Promise<{ account: CurrentAccount }> {
  const current = await readAccountRow(session, userId);
  const patch = normalizeAccountPatch(mergeAccountPatch(current, input));

  const [rows, email] = await onPgError(
    "23505",
    () =>
      Promise.all([
        session.call("update_account", {
          p_avatar_url: patch.avatarUrl,
          p_background_url: patch.backgroundUrl,
          p_bio: patch.bio,
          p_display_name: patch.displayName,
          p_is_private: patch.isPrivate,
          p_links: patch.links,
          p_location: patch.location,
          p_username: patch.username,
        }),
        readAccountEmail(session, userId),
      ]),
    () => {
      throw new UserError("That username is already taken", 409);
    },
  );
  const updated = rows[0];
  if (!updated) throw missingAccount();
  return { account: toCurrentAccount(updated, email) };
}

export async function rememberWatchedPayload(
  session: Session,
  accountId: string,
  tmdbId: number,
  payload: unknown,
): Promise<void> {
  try {
    await session.db
      .update(accountWatched)
      .set({ payload })
      .where(
        and(
          eq(accountWatched.accountId, accountId),
          eq(accountWatched.tmdbId, tmdbId),
        ),
      );
  } catch (error) {
    report("Watched payload", error);
  }
}

export function revalidateAccount(username?: string | null): void {
  if (username) markStale(accountHref(username));
  markStale("/account");
}

export interface AccountCounts {
  followers: number;
  following: number;
  lists: number;
  series: number;
  watched: number;
  watchlist: number;
}

export type AccountStats = Omit<AccountCounts, "series"> & {
  thisYear: number;
};

interface AccountPage {
  account: PublicAccount;
  blocked: boolean;
  counts: AccountCounts | null;
  isOwner: boolean;
  session: Session;
  viewerId: string | null;
  visible: boolean;
}

function decodeHandle(username: string): string {
  try {
    return decodeURIComponent(username);
  } catch {
    throw missingAccount();
  }
}

async function readAccountCounts(
  session: Session,
  accountId: string,
): Promise<AccountCounts | null> {
  const [[stats], [shows], [queued]] = await Promise.all([
    session.db
      .select({
        followers: accountStats.followersCount,
        following: accountStats.followingCount,
        lists: accountStats.listsCount,
        watched: accountStats.watchedCount,
        watchlist: accountStats.watchlistCount,
      })
      .from(accountStats)
      .where(eq(accountStats.accountId, accountId)),
    session.db
      .select({ total: count() })
      .from(accountSeries)
      .where(
        and(
          eq(accountSeries.accountId, accountId),
          or(
            isNotNull(accountSeries.cursorSeason),
            gt(accountSeries.rewatchCount, 0),
          ),
        ),
      ),
    session.db
      .select({ total: count() })
      .from(accountSeriesWatchlist)
      .where(eq(accountSeriesWatchlist.accountId, accountId)),
  ]);
  if (!stats) return null;
  return {
    ...stats,
    series: shows?.total ?? 0,
    watchlist: stats.watchlist + (queued?.total ?? 0),
  };
}

async function hasBlocked(
  session: Session,
  viewerId: string,
  accountId: string,
): Promise<boolean> {
  const rows = await session.db
    .select({ id: accountBlocks.blockedId })
    .from(accountBlocks)
    .where(
      and(
        eq(accountBlocks.blockerId, viewerId),
        eq(accountBlocks.blockedId, accountId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export const loadAccountPage = perRequest(
  async (username: string): Promise<AccountPage> => {
    const handle = decodeHandle(username);
    const viewerId = (await getOptionalUser())?.id ?? null;
    const session = viewer(viewerId);
    const account = await getPublicAccount({ session, username: handle });
    if (!account) throw missingAccount();

    const counts = await readAccountCounts(session, account.id);
    return {
      account,
      blocked:
        counts === null &&
        viewerId !== null &&
        (await hasBlocked(session, viewerId, account.id)),
      counts,
      isOwner: viewerId === account.id,
      session,
      viewerId,
      visible: counts !== null,
    };
  },
);

const listOwners = alias(accounts, "list_owners");

const ACTIVITY_COLUMNS = {
  created_at: accountActivity.createdAt,
  id: accountActivity.id,
  list: {
    id: lists.id,
    owner: listOwners.username,
    slug: lists.slug,
    title: lists.title,
  },
  payload: accountActivity.payload,
  target: {
    id: accounts.id,
    display_name: accounts.displayName,
    username: sql<string>`${accounts.username}`,
  },
  tmdb_id: accountActivity.tmdbId,
  type: accountActivity.type,
};

async function getActivityPage({
  account,
  group,
  media = "movies",
  offset = 0,
  session,
}: {
  account: { id: string; username: string };
  group: ActivityGroup;
  media?: ActivityMedia;
  offset?: number;
  session: Session;
}): Promise<ActivityPage> {
  const table: Record<string, { types: readonly string[] }> =
    ACTIVITY_GROUPS[media];
  const types = (table[group] ?? table.all).types;
  const rows = await session.db
    .select({
      ...ACTIVITY_COLUMNS,
      total: sql<number>`count(*) over()`.mapWith(Number),
    })
    .from(accountActivity)
    .leftJoin(accounts, eq(accounts.id, accountActivity.targetAccountId))
    .leftJoin(lists, eq(lists.id, accountActivity.listId))
    .leftJoin(listOwners, eq(listOwners.id, lists.accountId))
    .where(
      and(
        eq(accountActivity.accountId, account.id),
        inArray(accountActivity.type, [...types]),
      ),
    )
    .orderBy(desc(accountActivity.createdAt), asc(accountActivity.id))
    .limit(ACTIVITY_PAGE_SIZE + 1)
    .offset(offset);

  const more = rows.length > ACTIVITY_PAGE_SIZE;
  return {
    items: (rows.slice(0, ACTIVITY_PAGE_SIZE) as ActivityRow[]).map((row) =>
      toActivityItem(row, account.username),
    ),
    next: more ? offset + ACTIVITY_PAGE_SIZE : null,
    total: rows[0]?.total ?? 0,
  };
}

const ACCOUNT_SAVE_FAILED = "Couldn't save your profile. Please try again";

const FAVORITES_FULL = `You can pin up to ${FAVORITES_MAX} favorites. Unpin one first`;

const OPTIONAL_TEXT = z.string().nullable().optional();

const updateAccountAction = writeAction(
  {
    fallback: ACCOUNT_SAVE_FAILED,
    input: [
      z.object({
        avatarUrl: OPTIONAL_TEXT,
        backgroundUrl: OPTIONAL_TEXT,
        bio: OPTIONAL_TEXT,
        displayName: z.string().optional(),
        isPrivate: z.union([z.boolean(), z.string()]).optional(),
        links: z.array(z.string()).max(LINKS_MAX).optional(),
        location: OPTIONAL_TEXT,
        username: z.string().optional(),
      }),
    ],
    name: "Account update",
  },
  async (
    [input],
    { session, userId },
  ): Promise<ActionResult<{ account: CurrentAccount }>> => {
    const { account } = await updateAccount({ input, session, userId });
    revalidateAccount(account.username);
    return ok({ account });
  },
);

type FavoriteTable = typeof accountFavorites | typeof accountSeriesFavorites;

const FAVORITE_SLOTS = Array.from(
  { length: FAVORITES_MAX },
  (_, index) => index + 1,
);

async function writeFavorite({
  noun,
  pinned,
  session,
  table,
  tmdbId,
  userId,
}: {
  noun: string;
  pinned: boolean;
  session: Session;
  table: FavoriteTable;
  tmdbId: number;
  userId: string;
}): Promise<ActionResult> {
  const mine = eq(table.accountId, userId);
  if (!pinned) {
    await session.db.delete(table).where(and(mine, eq(table.tmdbId, tmdbId)));
    return ok();
  }

  const rows = await session.db
    .select({ position: table.position, tmdbId: table.tmdbId })
    .from(table)
    .where(mine);
  if (rows.some((row) => row.tmdbId === tmdbId)) return ok();

  const used = new Set(rows.map((row) => row.position));
  const position =
    rows.length < FAVORITES_MAX &&
    FAVORITE_SLOTS.find((slot) => !used.has(slot));
  if (!position) return fail(FAVORITES_FULL);

  return onPgError(
    "23503",
    async () => {
      await session.db
        .insert(table)
        .values({ accountId: userId, position, tmdbId });
      return ok();
    },
    () => fail(`Like this ${noun} to pin it`),
  );
}

const favoriteAction = (table: FavoriteTable, noun: string, name: string) =>
  writeAction(
    {
      fallback: "Couldn't update your favorites. Please try again",
      input: [TMDB_ID, z.boolean()],
      name,
    },
    ([tmdbId, pinned], { session, userId }): Promise<ActionResult> =>
      writeFavorite({ noun, pinned, session, table, tmdbId, userId }),
  );

const setFavoriteAction = favoriteAction(
  accountFavorites,
  "movie",
  "Favorite write",
);

const setSeriesFavoriteAction = favoriteAction(
  accountSeriesFavorites,
  "series",
  "Series favorite write",
);

const loadActivityPage = pageLoader(
  z.object({
    group: z.string().catch("all"),
    media: z.enum(["movies", "series"]).catch("movies"),
    offset: OFFSET,
    username: z.string(),
  }),
  async ({ group, media, offset, username }) => {
    const { account, session } = await loadAccountPage(username);
    return getActivityPage({ account, group, media, offset, session });
  },
);

const getAlertSettingsAction = readAction(
  {
    fallback: "Couldn't load your notification settings. Please try again",
    input: [],
    name: "Alert settings read",
  },
  async (
    _,
    { session, userId },
  ): Promise<ActionResult<{ settings: AlertSettings }>> => {
    if (!userId) return ok({ settings: DEFAULT_ALERT_SETTINGS });
    const [row] = await session.db
      .select({
        episodeAlerts: accountSettings.episodeAlerts,
        releaseAlerts: accountSettings.releaseAlerts,
        weeklyDigest: accountSettings.weeklyDigest,
      })
      .from(accountSettings)
      .where(eq(accountSettings.accountId, userId))
      .limit(1);
    return ok({ settings: row ?? DEFAULT_ALERT_SETTINGS });
  },
);

const setAlertSettingAction = writeAction(
  {
    fallback: "Couldn't save that setting. Please try again",
    input: [
      z.enum(Object.keys(ALERT_SETTINGS) as [keyof typeof ALERT_SETTINGS]),
      z.boolean(),
    ],
    name: "Alert setting change",
  },
  async (
    [setting, on],
    { session, userId },
  ): Promise<ActionResult<{ on: boolean }>> => {
    const change: Partial<AlertSettings> & { updatedAt: string } = {
      updatedAt: new Date().toISOString(),
    };
    change[setting] = on;
    await session.db
      .insert(accountSettings)
      .values({ accountId: userId, ...change })
      .onConflictDoUpdate({ set: change, target: accountSettings.accountId });
    return ok({ on });
  },
);

const DELETE_CONFIRMATION = "DELETE";

const TOO_LARGE = "That image is too large. Try a smaller one";

export const limitUploads = bodyLimit({
  maxSize: Math.max(
    ...MEDIA_KIND_NAMES.map((kind) => MEDIA_KINDS[kind].maxBytes),
  ),
  onError: (context) => context.json({ error: TOO_LARGE }, 413),
});

async function pruneUnsaved(
  userId: string,
  kind: MediaKind,
  fresh: string,
): Promise<void> {
  const bucket = await mediaBucket();
  const [row] = await viewer(userId)
    .db.select({
      avatarUrl: accounts.avatarUrl,
      backgroundUrl: accounts.backgroundUrl,
    })
    .from(accounts)
    .where(eq(accounts.id, userId))
    .limit(1);
  const saved = mediaKeyOf(
    kind === "avatar" ? row?.avatarUrl : row?.backgroundUrl,
  );
  const { objects } = await bucket.list({
    limit: 50,
    prefix: `${kind}/${userId}/`,
  });
  const stale = objects
    .map((object) => object.key)
    .filter((key) => key !== fresh && key !== saved);
  if (stale.length > 0) await bucket.delete(stale);
}

export async function removeAccount(userId: string): Promise<void> {
  if (!isUuid(userId)) throw missingAccount();
  await deleteAccount(userId);
  const bucket = await mediaBucket();
  for (const kind of [...MEDIA_KIND_NAMES, "post"])
    await bucket
      .clear(`${kind}/${userId}`)
      .catch((error: unknown) => report("Account media", error));
}

async function accountCard(username?: string | null): Promise<Response> {
  const session = admin();
  const account = await getPublicAccount({ session, username });
  if (!account) return Response.json(null, { status: 404 });

  const [counts] = await session.call("get_account_follow_counts", {
    p_account_id: account.id,
  });
  const open = !account.isPrivate;
  return Response.json(
    {
      avatarUrl: account.avatarUrl,
      backgroundUrl: open
        ? profileSwatch(profileBackdrop(account.backgroundUrl))
        : null,
      bio: open ? account.bio : null,
      displayName: account.displayName,
      followers: counts?.followers_count ?? 0,
      following: counts?.following_count ?? 0,
      isPrivate: account.isPrivate,
      username: account.username,
    },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}

async function letterboxdExport(
  userId: string,
  list: keyof typeof EXPORT_LISTS,
): Promise<Response> {
  const csv = await letterboxdCsv(viewer(userId), userId, list);
  return new Response(csv, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${EXPORT_LISTS[list].file}"`,
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}

async function readImage(request: Request, maxBytes: number) {
  const tooLarge = () => new UserError(TOO_LARGE, 413);
  if (Number(request.headers.get("content-length")) > maxBytes)
    throw tooLarge();

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength === 0) throw new UserError("Choose an image", 400);
  if (bytes.byteLength > maxBytes) throw tooLarge();

  const type = sniffImage(bytes);
  if (!type) throw new UserError("Use a JPEG, PNG or WebP image", 415);
  return { bytes, type };
}

async function uploadMedia(userId: string, kind: MediaKind, request: Request) {
  const bucket = await mediaBucket();
  const { bytes, type } = await readImage(request, MEDIA_KINDS[kind].maxBytes);

  const key = `${kind}/${userId}/${crypto.randomUUID()}.${type.extension}`;
  await bucket.put(key, bytes, {
    httpMetadata: { cacheControl: MEDIA_CACHE, contentType: type.mime },
  });

  await pruneUnsaved(userId, kind, key).catch(() => undefined);
  return { url: mediaUrl(key) };
}

const notFound = () =>
  new Response("Not found", {
    headers: { "Cache-Control": "no-store" },
    status: 404,
  });

async function serveMedia(key: string): Promise<Response> {
  if (!isMediaKey(key)) return notFound();
  const object = await (await mediaBucket()).get(key);
  if (!object) return notFound();
  return new Response(object.body, {
    headers: {
      "Cache-Control": MEDIA_CACHE,
      "Content-Length": String(object.size),
      "Content-Type":
        object.httpMetadata?.contentType ?? "application/octet-stream",
      ETag: object.httpEtag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export const actions = {
  updateAccountAction,
  setFavoriteAction,
  setSeriesFavoriteAction,
  loadActivityPage,
  getAlertSettingsAction,
  setAlertSettingAction,
};

export const reads = {
  async loadAccountPage(username: string) {
    const { session: _session, ...page } = await loadAccountPage(username);
    return page;
  },
  async getSignedInAccount() {
    const user = await getOptionalUser();
    if (!user) return null;
    return getCurrentAccount({
      session: viewer(user.id),
      userId: user.id,
    });
  },
  getActivityPage: forViewer(getActivityPage),
};

export const routes = {
  "/api/account/card": {
    GET: route(
      { query: z.object({ username: z.string().nullish() }) },
      ({ query }) => accountCard(query.username),
    ),
  },
  "/api/account/letterboxd": {
    GET: route(
      {
        caller: "user",
        limit: { perMinute: 10, scope: "letterboxd-export" },
        name: "Letterboxd export",
        query: z.object({
          list: z.enum(
            Object.keys(EXPORT_LISTS) as [keyof typeof EXPORT_LISTS],
          ),
        }),
      },
      ({ query, user }) => letterboxdExport(user.id, query.list),
    ),
  },
  "/api/account/me": {
    GET: route({ caller: "user" }, ({ user }) =>
      getCurrentAccount({ session: viewer(user.id), userId: user.id }),
    ),
    DELETE: route(
      {
        body: z.object({
          confirmation: z
            .unknown()
            .refine(
              (value) => value === DELETE_CONFIRMATION,
              `Type "${DELETE_CONFIRMATION}" to permanently remove the account`,
            ),
        }),
        status: 400,
      },
      async () => {
        const user = await requireRecentAuthentication();
        await removeAccount(user.id);
        return { deleted: true };
      },
    ),
  },
  "/api/account/media": {
    POST: route(
      {
        caller: "user",
        fallback: "Couldn't upload your image. Please try again",
        limit: { perMinute: 10, scope: "media-upload" },
        name: "Media upload",
        query: z.object({ kind: z.enum(MEDIA_KIND_NAMES) }),
      },
      ({ query, request, user }) => uploadMedia(user.id, query.kind, request),
    ),
  },
  "/media/:key{.+}": {
    GET: route(
      {
        name: "Media",
        params: z.object({ key: z.string().min(1) }),
      },
      ({ params }) => serveMedia(params.key),
    ),
  },
};
