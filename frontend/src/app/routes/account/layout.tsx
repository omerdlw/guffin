import { type JSX, Suspense, use } from "react";
import { Outlet, type ShouldRevalidateFunctionArgs } from "react-router";
import { AppError } from "@/app/page";
import { DockClear } from "@/design/dock/control";
import { FILM_CONTAINER_CLASS, PAGE_CLASS } from "@/design/tokens";
import { AccountBlocked } from "@/features/account/blocked";
import { AccountDock, AccountDockWaiting } from "@/features/account/chrome";
import { AccountContent } from "@/features/account/content";
import { AccountHero } from "@/features/account/hero";
import { loadAccountHead } from "@/features/account/load";
import { AccountHeadSkeleton } from "@/features/account/skeleton";
import { AccountTabs } from "@/features/account/tabs";
import { AccountStage } from "@/features/account/theme";
import { found, orMissing } from "@/lib/errors";
import type { Route } from "./+types/layout";

export function loader({ params }: Route.LoaderArgs) {
  return { page: orMissing(loadAccountHead(params.username)) };
}

export function shouldRevalidate({
  currentParams,
  currentUrl,
  nextParams,
  nextUrl,
}: ShouldRevalidateFunctionArgs): boolean {
  return (
    currentParams.username !== nextParams.username ||
    currentUrl.href === nextUrl.href
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <AppError error={error} />;
}

function AccountHead({
  page,
}: {
  page: Route.ComponentProps["loaderData"]["page"];
}): JSX.Element {
  const { account, blocked, counts, isOwner, palette, ratings } = found(
    use(page),
  );
  return (
    <>
      <AccountDock account={account} blocked={blocked} />
      <AccountHero
        account={account}
        counts={counts}
        isOwner={isOwner}
        palette={palette}
        ratings={ratings}
      />
      <div className={`${FILM_CONTAINER_CLASS} pt-8`}>
        {blocked ? (
          <AccountBlocked account={account} />
        ) : (
          <AccountTabs counts={counts} username={account.username} />
        )}
      </div>
    </>
  );
}

export default function AccountLayout({
  loaderData,
  params,
}: Route.ComponentProps): JSX.Element {
  return (
    <AccountStage key={params.username}>
      <main id="main" className={`ui-scene overflow-x-clip ${PAGE_CLASS}`}>
        <DockClear extra="2rem" />
        <Suspense
          fallback={
            <>
              <AccountDockWaiting username={params.username} />
              <AccountHeadSkeleton />
            </>
          }
        >
          <AccountHead page={loaderData.page} />
        </Suspense>
        <AccountContent>
          <Outlet />
        </AccountContent>
      </main>
    </AccountStage>
  );
}
