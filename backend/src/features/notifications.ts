import { and, count, desc, eq, lte, type SQL, sql } from "drizzle-orm";
import { pickAll, type Session, admin, viewer } from "#lib/db";
import { accounts, notifications } from "#lib/schema";
import { report } from "@omerdlw/core/utils";
import { type Digest, sendEmail, weeklyDigestEmail } from "#lib/email";
import { getSeriesAiring } from "#lib/tmdb";
import { SITE } from "@guffin/shared/lib/site";
import { DAY_MS } from "@guffin/shared/lib/format";
import { z } from "zod";
import { route } from "#lib/route";
import { ID } from "#lib/action";

const mine = (userId: string, where?: SQL) =>
  and(eq(notifications.userId, userId), where);

export async function countUnread(
  session: Session,
  userId: string,
): Promise<number> {
  const [row] = await session.db
    .select({ unread: count() })
    .from(notifications)
    .where(mine(userId, eq(notifications.read, false)));
  return row?.unread ?? 0;
}

export function getNotifications(session: Session, userId: string) {
  return session.db
    .select({
      ...pickAll(notifications),
      actor: {
        id: accounts.id,
        avatar_url: accounts.avatarUrl,
        display_name: accounts.displayName,
        username: accounts.username,
      },
    })
    .from(notifications)
    .leftJoin(accounts, eq(accounts.id, notifications.actorId))
    .where(mine(userId))
    .orderBy(desc(notifications.createdAt));
}

interface Target {
  notificationId?: string;
  until?: string;
}

const aimed = (userId: string, { notificationId, until }: Target, all?: SQL) =>
  mine(
    userId,
    notificationId
      ? eq(notifications.id, notificationId)
      : and(all, until ? lte(notifications.createdAt, until) : undefined),
  );

export async function markNotificationsRead(
  session: Session,
  userId: string,
  target: Target,
): Promise<void> {
  await session.db
    .update(notifications)
    .set({ read: true, readAt: new Date().toISOString() })
    .where(aimed(userId, target, eq(notifications.read, false)));
}

export async function deleteNotifications(
  session: Session,
  userId: string,
  target: Target,
): Promise<void> {
  await session.db.delete(notifications).where(aimed(userId, target));
}

const SERIES_PER_RUN = 40;

const DIGESTS_PER_RUN = 4;

const EPISODE_FRESH_DAYS = 3;

type SeriesToCheck = {
  checked: boolean;
  last_episode: number | null;
  last_season: number | null;
  tmdb_id: number;
};

type DueDigest = {
  account_id: string;
  digest: Digest;
  email: string;
  name: string;
};

function daysSince(day: string, now: Date): number {
  const then = Date.parse(`${day}T00:00:00Z`);
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.round((today - then) / DAY_MS);
}

export function episodeMessage(
  previous: { episode: number | null; season: number | null },
  last: { airDate: string | null; episode: number; season: number } | null,
  now: Date,
): string | null {
  if (!last || last.season < 1 || last.episode < 1 || !last.airDate) {
    return null;
  }
  if (previous.season === last.season && previous.episode === last.episode) {
    return null;
  }
  const age = daysSince(last.airDate, now);
  if (age < 0 || age > EPISODE_FRESH_DAYS) return null;
  return last.episode === 1
    ? `Season ${last.season} has started`
    : `Season ${last.season}, episode ${last.episode} is out`;
}

export function isoWeek(now: Date): string {
  const day = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((day.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

async function countNotified(statement: SQL): Promise<number> {
  const result = await admin().db.execute<{ notified: number }>(statement);
  return Number(result.rows[0]?.notified ?? 0);
}

export function notifyReleases(): Promise<number> {
  return countNotified(sql`select private.notify_releases() as notified`);
}

async function checkSeries(row: SeriesToCheck, now: Date): Promise<number> {
  const result = await getSeriesAiring(row.tmdb_id);
  const airing = result.success ? result.data : null;
  const last = airing?.last ?? null;
  const previous = { episode: row.last_episode, season: row.last_season };
  const message =
    airing && row.checked ? episodeMessage(previous, last, now) : null;
  const seen = airing
    ? { season: last?.season ?? null, episode: last?.episode ?? null }
    : previous;
  return countNotified(
    sql`select private.record_airing(
      ${row.tmdb_id}::integer,
      ${seen.season}::integer,
      ${seen.episode}::integer,
      ${last?.airDate ?? null}::date,
      ${airing ? airing.title : null}::text,
      ${airing ? airing.posterPath : null}::text,
      ${message}::text
    ) as notified`,
  );
}

export async function notifyEpisodes(now = new Date()): Promise<{
  checked: number;
  notified: number;
}> {
  const due = await admin().db.execute<SeriesToCheck>(
    sql`select * from private.series_to_check(${SERIES_PER_RUN})`,
  );
  let notified = 0;
  for (const row of due.rows) notified += await checkSeries(row, now);
  return { checked: due.rows.length, notified };
}

async function deliverDigest(
  row: DueDigest,
  week: string,
): Promise<"failed" | "sent" | "skipped"> {
  const message = weeklyDigestEmail(
    row.email,
    row.name,
    SITE.url,
    week,
    row.digest,
  );
  if (message) {
    try {
      await sendEmail(message);
    } catch (error) {
      report("Weekly email", error);
      return "failed";
    }
  }
  await admin().db.execute(
    sql`insert into public.account_settings (account_id, digest_sent_at)
        values (${row.account_id}::uuid, now())
        on conflict (account_id) do update set digest_sent_at = excluded.digest_sent_at`,
  );
  return message ? "sent" : "skipped";
}

export async function sendWeeklyDigests(now = new Date()): Promise<{
  sent: number;
  skipped: number;
}> {
  const due = await admin().db.execute<DueDigest>(
    sql`select * from private.weekly_digests(${DIGESTS_PER_RUN})`,
  );
  const week = isoWeek(now);
  const outcomes = { failed: 0, sent: 0, skipped: 0 };
  for (const row of due.rows) outcomes[await deliverDigest(row, week)] += 1;
  return { sent: outcomes.sent, skipped: outcomes.skipped };
}

const DONE = { success: true };

const MOMENT = z
  .string()
  .max(40)
  .refine((value) => !Number.isNaN(Date.parse(value)));

const oneOrAll = <One extends string, All extends string>(one: One, all: All) =>
  z.discriminatedUnion("action", [
    z.object({ action: z.literal(one), notificationId: ID }),
    z.object({ action: z.literal(all), until: MOMENT.optional() }),
  ]);

export const routes = {
  "/api/notifications": {
    GET: route(
      {
        caller: "user",
        query: z.object({ resource: z.string().optional() }),
      },
      async ({ query, user }) => {
        const session = viewer(user.id);
        if (query.resource === "unread-count") {
          return { data: await countUnread(session, user.id) };
        }
        return { data: await getNotifications(session, user.id) };
      },
    ),
    PATCH: route(
      {
        body: oneOrAll("mark-read", "mark-all-read"),
        caller: "user",
        limit: { perMinute: 60, scope: "notifications:patch" },
      },
      async ({ body, user }) => {
        await markNotificationsRead(viewer(user.id), user.id, body);
        return DONE;
      },
    ),
    DELETE: route(
      {
        caller: "user",
        limit: { perMinute: 60, scope: "notifications:delete" },
        query: oneOrAll("delete", "delete-all"),
      },
      async ({ query, user }) => {
        await deleteNotifications(viewer(user.id), user.id, query);
        return DONE;
      },
    ),
  },
};
