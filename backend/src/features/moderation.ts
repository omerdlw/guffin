import { asc, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import {
  type Moderation,
  type ModerationAccount,
  MODERATION_NOTE_MAX,
  type ModerationReport,
} from "@guffin/shared/features/moderation/model";
import type { ReportReason } from "@guffin/shared/features/safety/model";
import { mediaUrl } from "@guffin/shared/features/settings/media";
import { type ActionResult, fail, ok } from "@guffin/shared/lib/result";
import { removePostPictures } from "#features/posts.media";
import { reportedPath, subjectOf } from "#features/safety";
import { ID, writeAction } from "#lib/action";
import { getOptionalUser } from "#lib/auth";
import { admin } from "#lib/db";
import { afterResponse } from "#lib/request";
import {
  accountReports,
  accounts,
  accountSuspensions,
  moderators,
  postMedia,
  posts,
} from "#lib/schema";

const NO_PAGE = "That page is no longer there";

const REPORTS_AT_ONCE = 50;

const SUSPENDED_AT_ONCE = 200;

const NOTE = z.string().trim().max(MODERATION_NOTE_MAX);

async function isModerator(userId: string): Promise<boolean> {
  const rows = await admin()
    .db.select({ id: moderators.accountId })
    .from(moderators)
    .where(eq(moderators.accountId, userId));
  return rows.length > 0;
}

function decision<const I extends readonly z.ZodType[]>(
  { input, name }: { input: I; name: string },
  statement: (args: z.output<z.ZodTuple<I, null>>, moderatorId: string) => SQL,
  settle?: (rows: Record<string, unknown>[]) => void,
) {
  return writeAction(
    {
      fallback: "Couldn't save your decision. Please try again",
      input,
      name,
      perMinute: 60,
      scope: "moderation",
    },
    async (args, { userId }): Promise<ActionResult> => {
      if (!(await isModerator(userId))) return fail(NO_PAGE);
      const { rows } = await admin().db.execute(
        statement(args as z.output<z.ZodTuple<I, null>>, userId),
      );
      settle?.(rows);
      return ok();
    },
  );
}

const dismissReportAction = decision(
  { input: [ID], name: "Report dismissal" },
  ([reportId], moderatorId) =>
    sql`select private.dismiss_report(${moderatorId}::uuid, ${reportId}::uuid)`,
);

const removePostAction = decision(
  { input: [ID, NOTE], name: "Post removal" },
  ([postId, note], moderatorId) =>
    sql`select private.moderate_post(${moderatorId}::uuid, ${postId}::uuid, ${note}::text) as keys`,
  ([row]) =>
    afterResponse(() => removePostPictures((row?.keys as string[]) ?? [])),
);

const suspendAccountAction = decision(
  { input: [ID, NOTE], name: "Suspension" },
  ([accountId, reason], moderatorId) =>
    sql`select private.set_suspended(${moderatorId}::uuid, ${accountId}::uuid, true, ${reason}::text)`,
);

const restoreAccountAction = decision(
  { input: [ID], name: "Suspension end" },
  ([accountId], moderatorId) =>
    sql`select private.set_suspended(${moderatorId}::uuid, ${accountId}::uuid, false, '')`,
);

const ACCOUNT = {
  avatarUrl: accounts.avatarUrl,
  displayName: accounts.displayName,
  id: accounts.id,
  suspended: sql<boolean>`not private.may_post(${accounts.id})`,
  username: accounts.username,
};

const named = (
  account: Omit<ModerationAccount, "displayName"> & {
    displayName: string | null;
  },
): ModerationAccount => ({
  ...account,
  displayName: account.displayName?.trim() || account.username || "No name yet",
});

async function readReports(): Promise<ModerationReport[]> {
  const session = admin();
  const reporters = alias(accounts, "reporters");
  const rows = await session.db
    .select({
      account: ACCOUNT,
      post: { content: posts.content, deletedAt: posts.deletedAt },
      report: accountReports,
      reporter: reporters.username,
    })
    .from(accountReports)
    .innerJoin(accounts, eq(accounts.id, accountReports.accountId))
    .leftJoin(reporters, eq(reporters.id, accountReports.reporterId))
    .leftJoin(posts, eq(posts.id, accountReports.postId))
    .where(eq(accountReports.status, "open"))
    .orderBy(asc(accountReports.createdAt))
    .limit(REPORTS_AT_ONCE);
  const postIds = rows.flatMap(({ report }) => report.postId ?? []);
  const pictures = postIds.length
    ? await session.db
        .select()
        .from(postMedia)
        .where(inArray(postMedia.postId, postIds))
        .orderBy(asc(postMedia.position))
    : [];

  return Promise.all(
    rows.map(
      async ({
        account,
        post,
        report,
        reporter,
      }): Promise<ModerationReport> => ({
        account: named(account),
        createdAt: report.createdAt,
        details: report.details,
        href: account.username
          ? await reportedPath(session, account.username, report)
          : null,
        id: report.id,
        post:
          report.postId && post && !post.deletedAt
            ? {
                content: post.content,
                id: report.postId,
                pictures: pictures
                  .filter(({ postId }) => postId === report.postId)
                  .map(({ alt, height, id, key, width }) => ({
                    alt,
                    height,
                    id,
                    url: mediaUrl(key),
                    width,
                  })),
              }
            : null,
        reason: report.reason as ReportReason,
        reporter,
        subject: subjectOf(report),
      }),
    ),
  );
}

async function readSuspended(): Promise<ModerationAccount[]> {
  const rows = await admin()
    .db.select(ACCOUNT)
    .from(accountSuspensions)
    .innerJoin(accounts, eq(accounts.id, accountSuspensions.accountId))
    .orderBy(desc(accountSuspensions.createdAt))
    .limit(SUSPENDED_AT_ONCE);
  return rows.map(named);
}

async function getModeration(): Promise<Moderation | null> {
  const user = await getOptionalUser();
  if (!user || !(await isModerator(user.id))) return null;
  const [reports, suspended] = await Promise.all([
    readReports(),
    readSuspended(),
  ]);
  return { reports, suspended };
}

export const actions = {
  dismissReportAction,
  removePostAction,
  restoreAccountAction,
  suspendAccountAction,
};

export const reads = { getModeration };
