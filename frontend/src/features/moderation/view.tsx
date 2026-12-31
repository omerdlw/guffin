import type { JSX, ReactNode } from "react";
import { Avatar, Button } from "@omerdlw/ui-sdk";
import { useDockRegistration } from "@omerdlw/core/dock";
import { REGISTRY_SOURCES } from "@omerdlw/core/kernel";
import type {
  Moderation,
  ModerationAccount,
  ModerationReport,
} from "@guffin/shared/features/moderation/model";
import { REPORT_REASONS } from "@guffin/shared/features/safety/model";
import { accountHref, MODERATION_HREF } from "@guffin/shared/lib/site";
import { useConfirm } from "@/design/dock/confirm";
import { DockClear } from "@/design/dock/control";
import { DockLink } from "@/design/dock/link";
import { Age } from "@/design/primitives/age";
import { EmptyLine } from "@/design/primitives/empty-line";
import { CONTAINER_CLASS, PAGE_CLASS, SECTION_TITLE } from "@/design/tokens";
import { FEED_COLUMN } from "@/features/posts/classes";
import { Pictures } from "@/features/posts/pictures";
import { useTask } from "@/lib/feedback";
import { useRouter } from "@/lib/router";
import {
  dismissReportAction,
  removePostAction,
  restoreAccountAction,
  suspendAccountAction,
} from "./actions";

const ICON = "solar:shield-check-bold";

const ROW =
  "flex flex-col gap-3 border-t border-ui-border py-5 first:border-t-0";

const nameOf = ({ displayName, username }: ModerationAccount): string =>
  username ? `@${username}` : displayName;

function useDecision() {
  const router = useRouter();
  const task = useTask({
    fallback: "Couldn't save your decision. Please try again",
    name: "Moderation",
  });
  const decide = async (
    work: () => ReturnType<typeof dismissReportAction>,
    success: string,
  ) => {
    if (await task.run(work, { success })) router.refresh();
  };
  return { decide, pending: task.pending };
}

function AccountLine({
  account,
  children,
}: {
  account: ModerationAccount;
  children?: ReactNode;
}): JSX.Element {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar
        className="size-8 shrink-0"
        name={account.displayName}
        src={account.avatarUrl}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        {account.username ? (
          <DockLink
            className="truncate text-ui-md font-semibold text-ui-foreground"
            href={accountHref(account.username)}
            variant="reveal"
          >
            {account.displayName}
          </DockLink>
        ) : (
          <span className="truncate text-ui-md font-semibold text-ui-foreground">
            {account.displayName}
          </span>
        )}
        <span className="truncate text-ui-sm text-ui-foreground-muted">
          {account.username ? `@${account.username}` : "No username yet"}
          {account.suspended ? " · Suspended" : ""}
        </span>
      </span>
      {children}
    </div>
  );
}

function Report({ report }: { report: ModerationReport }): JSX.Element {
  const { account, createdAt, details, href, post, reason, reporter, subject } =
    report;
  const confirm = useConfirm();
  const { decide, pending } = useDecision();

  const remove = async (id: string) => {
    const yes = await confirm({
      action: "Remove",
      description: "Its author is told, and it can't be brought back",
      title: "Remove this post?",
    });
    if (yes)
      await decide(
        () => removePostAction(id, REPORT_REASONS[reason].label),
        "Post removed",
      );
  };
  const suspend = async () => {
    const yes = await confirm({
      action: "Suspend",
      description: "They can read, but not post, reply or like posts",
      icon: "solar:forbidden-circle-bold",
      title: `Suspend ${nameOf(account)}?`,
    });
    if (yes)
      await decide(
        () => suspendAccountAction(account.id, REPORT_REASONS[reason].label),
        `Suspended ${nameOf(account)}`,
      );
  };

  return (
    <li className={ROW}>
      <AccountLine account={account}>
        <span className="shrink-0 text-ui-sm text-ui-foreground-muted tabular-nums">
          <Age value={createdAt} />
        </span>
      </AccountLine>
      <p className="text-ui-md text-ui-foreground">
        <span className="font-semibold">{REPORT_REASONS[reason].label}</span>
        <span className="text-ui-foreground-muted">
          {" "}
          · {subject} reported by {reporter ? `@${reporter}` : "a member"}
        </span>
      </p>
      {details ? (
        <p className="text-ui-md whitespace-pre-line wrap-anywhere text-ui-foreground-muted">
          “{details}”
        </p>
      ) : null}
      {post ? (
        <div className="flex flex-col gap-3 rounded-ui-md bg-ui-control p-4">
          {post.content ? (
            <p className="text-ui-md whitespace-pre-line wrap-anywhere text-ui-foreground">
              {post.content}
            </p>
          ) : null}
          {post.pictures.length ? <Pictures pictures={post.pictures} /> : null}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {post ? (
          <Button
            disabled={pending}
            intent="danger"
            onClick={() => void remove(post.id)}
            size="sm"
          >
            Remove post
          </Button>
        ) : null}
        {account.suspended ? null : (
          <Button disabled={pending} onClick={() => void suspend()} size="sm">
            Suspend account
          </Button>
        )}
        <Button
          disabled={pending}
          onClick={() =>
            void decide(
              () => dismissReportAction(report.id),
              "Report dismissed",
            )
          }
          size="sm"
        >
          Dismiss
        </Button>
        {href && !post ? (
          <DockLink
            className="inline-flex h-ui-sm items-center px-2 text-ui-sm"
            href={href}
            variant="quiet"
          >
            Open the {subject}
          </DockLink>
        ) : null}
      </div>
    </li>
  );
}

function Suspended({ account }: { account: ModerationAccount }): JSX.Element {
  const { decide, pending } = useDecision();
  return (
    <li className={ROW}>
      <AccountLine account={{ ...account, suspended: false }}>
        <Button
          disabled={pending}
          onClick={() =>
            void decide(
              () => restoreAccountAction(account.id),
              `${nameOf(account)} can post again`,
            )
          }
          size="sm"
        >
          Restore
        </Button>
      </AccountLine>
    </li>
  );
}

function ModerationDock({ waiting }: { waiting: number }): null {
  useDockRegistration(
    {
      description:
        waiting === 0
          ? "Nothing is waiting"
          : `${waiting} ${waiting === 1 ? "report" : "reports"} waiting`,
      icon: ICON,
      path: MODERATION_HREF,
      title: "Moderation",
    },
    { priority: 270, source: REGISTRY_SOURCES.DYNAMIC },
  );
  return null;
}

export function ModerationView({
  moderation: { reports, suspended },
}: {
  moderation: Moderation;
}): JSX.Element {
  return (
    <main className={`overflow-x-clip ${PAGE_CLASS}`} id="main">
      <DockClear extra="2rem" />
      <ModerationDock waiting={reports.length} />
      <div className={`${CONTAINER_CLASS} pt-10 sm:pt-14`}>
        <div className={`${FEED_COLUMN} gap-14`}>
          <section className="flex flex-col gap-2" data-section="reports">
            <h1 className={SECTION_TITLE}>Reports</h1>
            {reports.length ? (
              <ul>
                {reports.map((report) => (
                  <Report key={report.id} report={report} />
                ))}
              </ul>
            ) : (
              <EmptyLine>Nothing is waiting</EmptyLine>
            )}
          </section>
          {suspended.length ? (
            <section className="flex flex-col gap-2" data-section="suspended">
              <h2 className={SECTION_TITLE}>Suspended</h2>
              <ul>
                {suspended.map((account) => (
                  <Suspended account={account} key={account.id} />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </main>
  );
}
