import type { JSX } from "react";
import { redirect } from "react-router";
import { accountHref } from "@guffin/shared/lib/site";
import { getSignedInAccount } from "@/features/account/queries";
import { Head } from "@/lib/head";

export async function loader() {
  const signedIn = await getSignedInAccount();
  if (signedIn?.account.username)
    throw redirect(accountHref(signedIn.account.username));
  return null;
}

export default function AccountEntryRoute(): JSX.Element {
  return (
    <>
      <Head title="Account" />
      <main id="main" className="min-h-screen" />
    </>
  );
}
