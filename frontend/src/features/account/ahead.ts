import { accountMeta } from "@guffin/shared/features/account/model";
import type { PublicAccount } from "@guffin/shared/features/account/model";
import { createStore } from "@omerdlw/core/utils";
import { useDeparture } from "@omerdlw/core/navigation";
import { memberOf } from "@/motion/choreography/veil";

interface Coming {
  avatarUrl: string | null;
  description: string;
  name: string;
  url: string;
  username: string;
}

export const comingMember = createStore<Coming | null>(null);

export const accountNote = createStore<{
  text: string;
  username: string;
} | null>(null, { server: null });

export function guessMember(
  url: URL,
  { name, src }: { name: string; src: string },
): Coming {
  const username = decodeURIComponent(url.pathname.split("/")[2] ?? "");
  return {
    avatarUrl: src.startsWith("data:") ? null : src || null,
    description: `@${username}`,
    name: name || username,
    url: url.href,
    username,
  };
}

export function memberIn(pages: readonly unknown[], url: URL): Coming | null {
  for (const page of pages) {
    const account = (page as { account?: PublicAccount } | null | undefined)
      ?.account;
    if (account?.username)
      return {
        avatarUrl: account.avatarUrl ?? null,
        description: accountMeta(account) ?? "",
        name: account.displayName || account.username,
        url: url.href,
        username: account.username,
      };
  }
  return null;
}

export const forgetMember = (username: string): void =>
  void comingMember.publish((coming) =>
    coming?.username.toLowerCase() === username.toLowerCase() ? null : coming,
  );

export function useCardDeparture(): string | undefined {
  const href = useDeparture()?.href;
  return href && !memberOf(new URL(href, "http://site").pathname)
    ? href
    : undefined;
}
