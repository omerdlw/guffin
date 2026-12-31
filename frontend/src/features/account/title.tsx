import { type JSX, use } from "react";
import { useRouteLoaderData } from "react-router";
import { found, type Missing } from "@/lib/errors";
import { Head } from "@/lib/head";
import type { loadAccountPage } from "./queries";

interface LayoutData {
  page: Promise<Awaited<ReturnType<typeof loadAccountPage>> | Missing>;
}

interface Named {
  displayName: string | null;
  username: string;
}

export const nameOf = ({ displayName, username }: Named): string =>
  displayName?.trim() || `@${username}`;

export function accountTitle(account: Named, section?: string): string {
  const name = nameOf(account);
  const handle = `@${account.username}`;
  if (section) return `${name} · ${section}`;
  return name === handle ? handle : `${name} (${handle})`;
}

export function AccountTitle({
  section,
}: {
  section?: string;
}): JSX.Element | null {
  const data = useRouteLoaderData<LayoutData>("routes/account/layout");
  if (!data) return null;
  const { account } = found(use(data.page));
  return <Head title={accountTitle(account, section)} />;
}
