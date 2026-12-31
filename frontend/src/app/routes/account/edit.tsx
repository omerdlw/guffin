import type { JSX } from "react";
import { redirect } from "react-router";
import { accountHref } from "@guffin/shared/lib/site";
import { loadAccountPage } from "@/features/account/queries";
import { AccountEdit } from "@/features/settings/view";
import { Head } from "@/lib/head";
import type { Route } from "./+types/edit";

export async function loader({ params }: Route.LoaderArgs) {
  const { account, isOwner } = await loadAccountPage(params.username);
  if (!isOwner) throw redirect(accountHref(account.username));
  return { account };
}

export default function EditRoute({
  loaderData,
}: Route.ComponentProps): JSX.Element {
  return (
    <>
      <Head robots="noindex, nofollow" title="Edit profile" />
      <AccountEdit account={loaderData.account} />
    </>
  );
}
