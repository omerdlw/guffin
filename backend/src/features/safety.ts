import {
  type AnyColumn,
  type SQL,
  type SQLWrapper,
  sql,
  and,
  desc,
  eq,
  inArray,
  isNull,
} from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import { report as logError } from "@omerdlw/core/utils";
import { getReportsEmail } from "#env";
import { ID, readAction, writeAction } from "#lib/action";
import type { Session } from "#lib/db";
import { reportEmail, sendEmail } from "#lib/email";
import { afterResponse } from "#lib/request";
import {
  accountBlocks,
  accountMutes,
  accountReports,
  accounts,
  accountSeriesReviews,
  lists,
  posts,
  reviews,
} from "#lib/schema";
import {
  type ActionResult,
  BAD_REQUEST,
  fail,
  ok,
} from "@guffin/shared/lib/result";
import {
  accountHref,
  listHref,
  postHref,
  reviewHref,
  SITE,
} from "@guffin/shared/lib/site";
import { revalidateAccount } from "#features/account";
import { toPerson } from "@guffin/shared/features/follows/model";
import {
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  type ReportReason,
  type SafetyPeople,
  type SafetyState,
} from "@guffin/shared/features/safety/model";

export function unhidden(author: AnyColumn): SQL<boolean> {
  return sql<boolean>`not private.hides(${author})`;
}

const HIDING = {
  hidden: sql`private.hides(${accounts.id})`,
  blocked: sql`private.blocked_with(${accounts.id})`,
};

export async function namesKeptFrom(
  session: Session,
  usernames: Iterable<string | null>,
  why: keyof typeof HIDING,
): Promise<Set<string>> {
  const names = [...new Set(usernames)].filter((name) => name !== null);
  if (names.length === 0) return new Set();
  const rows = await session.db
    .select({ username: accounts.username })
    .from(accounts)
    .where(and(inArray(accounts.username, names), HIDING[why]));
  return new Set(rows.flatMap(({ username }) => username ?? []));
}

const PEOPLE_LIMIT = 200;

const TARGET = [ID, z.boolean(), z.string().optional()] as const;

const REPORT = z.object({
  details: z.string().trim().max(REPORT_DETAILS_MAX).catch(""),
  listId: ID.nullish(),
  postId: ID.nullish(),
  reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason]),
  reviewId: ID.nullish(),
});

const PERSON = {
  account_id: accounts.id,
  avatar_url: accounts.avatarUrl,
  display_name: accounts.displayName,
  username: accounts.username,
};

function relation(
  table: PgTable,
  owner: PgColumn,
  target: PgColumn,
  createdAt: PgColumn,
  insert: (session: Session, ownerId: string, targetId: string) => SQLWrapper,
) {
  const match = (ownerId: string, targetId: string) =>
    and(eq(owner, ownerId), eq(target, targetId));
  return {
    async has(session: Session, ownerId: string, targetId: string) {
      const rows = await session.db
        .select({ id: target })
        .from(table)
        .where(match(ownerId, targetId))
        .limit(1);
      return rows.length > 0;
    },
    async set(
      session: Session,
      ownerId: string,
      targetId: string,
      on: boolean,
    ): Promise<void> {
      if (on) await insert(session, ownerId, targetId);
      else await session.db.delete(table).where(match(ownerId, targetId));
    },
    async people(session: Session, ownerId: string) {
      const rows = await session.db
        .select(PERSON)
        .from(table)
        .innerJoin(accounts, eq(accounts.id, target))
        .where(eq(owner, ownerId))
        .orderBy(desc(createdAt))
        .limit(PEOPLE_LIMIT);
      return rows.flatMap((row) =>
        row.username ? [toPerson({ ...row, username: row.username })] : [],
      );
    },
  };
}

const blocks = relation(
  accountBlocks,
  accountBlocks.blockerId,
  accountBlocks.blockedId,
  accountBlocks.createdAt,
  (session, blockerId, blockedId) =>
    session.db
      .insert(accountBlocks)
      .values({ blockedId, blockerId })
      .onConflictDoNothing(),
);

const mutes = relation(
  accountMutes,
  accountMutes.muterId,
  accountMutes.mutedId,
  accountMutes.createdAt,
  (session, muterId, mutedId) =>
    session.db
      .insert(accountMutes)
      .values({ mutedId, muterId })
      .onConflictDoNothing(),
);

function toggleAction<Key extends "blocked" | "muted">(
  key: Key,
  ties: ReturnType<typeof relation>,
  { fallback, name }: { fallback: string; name: string },
) {
  return writeAction(
    { fallback, input: TARGET, name, scope: "safety-change" },
    async (
      [accountId, on, username],
      { session, userId },
    ): Promise<ActionResult<Record<Key, boolean>>> => {
      if (accountId === userId) return fail(BAD_REQUEST);
      await ties.set(session, userId, accountId, on);
      revalidateAccount(username);
      return ok({ [key]: on } as Record<Key, boolean>);
    },
  );
}

const getSafetyStateAction = readAction(
  {
    fallback: "Couldn't load this account's settings. Please try again",
    input: [ID],
    name: "Safety state read",
  },
  async (
    [accountId],
    { session, userId },
  ): Promise<ActionResult<SafetyState>> => {
    if (!userId || accountId === userId)
      return ok({ blocked: false, muted: false });
    const [blocked, muted] = await Promise.all([
      blocks.has(session, userId, accountId),
      mutes.has(session, userId, accountId),
    ]);
    return ok({ blocked, muted });
  },
);

const setBlockAction = toggleAction("blocked", blocks, {
  fallback: "Couldn't change this block. Please try again",
  name: "Block",
});

const setMuteAction = toggleAction("muted", mutes, {
  fallback: "Couldn't change this mute. Please try again",
  name: "Mute",
});

async function isAuthor(
  session: Session,
  accountId: string,
  table:
    typeof accountSeriesReviews | typeof lists | typeof posts | typeof reviews,
  subjectId: string,
): Promise<boolean> {
  const [row] = await session.db
    .select({ accountId: table.accountId })
    .from(table as PgTable)
    .where(eq(table.id, subjectId))
    .limit(1);
  return row?.accountId === accountId;
}

interface ReportSubject {
  listId: string | null;
  postId: string | null;
  reviewId: string | null;
  seriesReviewId: string | null;
}

async function reportSubject(
  session: Session,
  accountId: string,
  { listId = null, postId = null, reviewId = null }: z.output<typeof REPORT>,
): Promise<ReportSubject | null> {
  if (listId && !(await isAuthor(session, accountId, lists, listId)))
    return null;
  if (postId && !(await isAuthor(session, accountId, posts, postId)))
    return null;
  if (!reviewId || (await isAuthor(session, accountId, reviews, reviewId)))
    return { listId, postId, reviewId, seriesReviewId: null };
  if (await isAuthor(session, accountId, accountSeriesReviews, reviewId))
    return { listId, postId, reviewId: null, seriesReviewId: reviewId };
  return null;
}

async function listPath(session: Session, id: string): Promise<string | null> {
  const [list] = await session.db
    .select({ owner: accounts.username, slug: lists.slug })
    .from(lists)
    .innerJoin(accounts, eq(accounts.id, lists.accountId))
    .where(eq(lists.id, id))
    .limit(1);
  return list?.owner ? listHref(list.owner, list.slug) : null;
}

export function subjectOf({
  listId,
  postId,
  reviewId,
  seriesReviewId,
}: ReportSubject): "account" | "list" | "post" | "review" {
  if (reviewId || seriesReviewId) return "review";
  if (postId) return "post";
  return listId ? "list" : "account";
}

export async function reportedPath(
  session: Session,
  username: string,
  { listId, postId, reviewId, seriesReviewId }: ReportSubject,
): Promise<string> {
  let path: string | null = null;
  if (seriesReviewId) {
    const [review] = await session.db
      .select({ tmdbId: accountSeriesReviews.tmdbId })
      .from(accountSeriesReviews)
      .where(eq(accountSeriesReviews.id, seriesReviewId))
      .limit(1);
    if (review) path = reviewHref("series", review.tmdbId, username);
  } else if (reviewId) {
    const [review] = await session.db
      .select({ listId: reviews.listId, tmdbId: reviews.tmdbId })
      .from(reviews)
      .where(eq(reviews.id, reviewId))
      .limit(1);
    if (review?.tmdbId) path = reviewHref("movie", review.tmdbId, username);
    else if (review?.listId) path = await listPath(session, review.listId);
  } else if (postId) path = postHref(postId);
  else if (listId) path = await listPath(session, listId);
  return path ?? accountHref(username);
}

async function mailReport(
  session: Session,
  sent: {
    accountId: string;
    details: string;
    id: string;
    reason: ReportReason;
    reporterId: string;
    subject: ReportSubject;
  },
): Promise<void> {
  const to = getReportsEmail();
  if (!to) throw new Error("Nobody is told of reports: set REPORTS_EMAIL");
  const people = await session.db
    .select({ id: accounts.id, username: accounts.username })
    .from(accounts)
    .where(inArray(accounts.id, [sent.accountId, sent.reporterId]));
  const nameOf = (id: string) =>
    people.find((person) => person.id === id)?.username ?? id;
  const account = nameOf(sent.accountId);
  await sendEmail(
    reportEmail(to, SITE.url, {
      account,
      details: sent.details,
      id: sent.id,
      path: await reportedPath(session, account, sent.subject),
      reason: REPORT_REASONS[sent.reason].label,
      reporter: nameOf(sent.reporterId),
      subject: subjectOf(sent.subject),
    }),
  );
}

const matches = (column: AnyColumn, value: string | null) =>
  value ? eq(column, value) : isNull(column);

const reportAction = writeAction(
  {
    fallback: "Couldn't send your report. Please try again",
    input: [ID, REPORT],
    name: "Report",
    perMinute: 10,
    scope: "safety-report",
  },
  async ([accountId, report], { session, userId }): Promise<ActionResult> => {
    if (accountId === userId) return fail(BAD_REQUEST);
    const subject = await reportSubject(session, accountId, report);
    if (!subject) return fail("That post is no longer there");

    const [open] = await session.db
      .select({ id: accountReports.id })
      .from(accountReports)
      .where(
        and(
          eq(accountReports.reporterId, userId),
          eq(accountReports.accountId, accountId),
          eq(accountReports.status, "open"),
          matches(accountReports.reviewId, subject.reviewId),
          matches(accountReports.seriesReviewId, subject.seriesReviewId),
          matches(accountReports.listId, subject.listId),
          matches(accountReports.postId, subject.postId),
        ),
      )
      .limit(1);
    if (open) return ok();

    const sent = {
      accountId,
      details: report.details,
      reason: report.reason,
      reporterId: userId,
    };
    const [made] = await session.db
      .insert(accountReports)
      .values({ ...subject, ...sent })
      .returning({ id: accountReports.id });
    afterResponse(() =>
      mailReport(session, { ...sent, id: made!.id, subject }).catch(
        (error: unknown) => logError("Report email", error),
      ),
    );
    return ok();
  },
);

const getSafetyPeopleAction = readAction(
  {
    fallback: "Couldn't load the accounts you blocked or muted",
    input: [],
    name: "Safety people read",
  },
  async (_, { session, userId }): Promise<ActionResult<SafetyPeople>> => {
    if (!userId) return ok({ blocked: [], muted: [] });
    const [blocked, muted] = await Promise.all([
      blocks.people(session, userId),
      mutes.people(session, userId),
    ]);
    return ok({ blocked, muted });
  },
);

export const actions = {
  getSafetyStateAction,
  setBlockAction,
  setMuteAction,
  reportAction,
  getSafetyPeopleAction,
};
