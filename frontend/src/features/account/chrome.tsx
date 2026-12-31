import { type JSX, useEffect, useState } from "react";
import { useStore } from "@omerdlw/core/hooks";
import { accountNote, comingMember, forgetMember } from "./ahead";
import {
  useAhead,
  usePathname,
  useRouter,
  useSearchParams,
} from "@/lib/router";
import { useDockRegistration, useDockSelector } from "@omerdlw/core/dock";
import { REGISTRY_SOURCES } from "@omerdlw/core/kernel";
import { Segmented } from "@omerdlw/ui-sdk";
import {
  accountMeta,
  DEFAULT_ACCOUNT_ICON,
  type PublicAccount,
} from "@guffin/shared/features/account/model";
import { MEDIA_PAGES, type Media } from "@guffin/shared/features/library/model";
import { type Inbox, useAccount, useInbox } from "./provider";
import { followsSurface } from "@/features/surfaces/handles";
import { accountHref } from "@guffin/shared/lib/site";
import { useFollow } from "@/features/follows/hooks";
import { useAuth } from "@/features/auth/provider";
import { useSafetyCommand } from "@/features/safety/hooks";
import { DockAction } from "@/design/dock/surface";
import { segment } from "@/design/primitives/segment";
type AccountTab = "films" | "inbox";

interface Switcher {
  items: readonly { icon?: string; key: string; label: string }[];
  label: string;
  href: (key: string) => string;
  value: string;
}

const MEDIA_ITEMS = [
  { icon: "solar:clapperboard-play-bold", key: "movies", label: "Movies" },
  { icon: "solar:tv-bold", key: "series", label: "Series" },
] as const satisfies readonly { icon: string; key: Media; label: string }[];

const SHOW_ITEMS = [
  { icon: "solar:play-circle-bold", key: "watching", label: "Watching" },
  { icon: "solar:check-circle-bold", key: "completed", label: "Completed" },
] as const;

const INBOX_ICON = "solar:inbox-archive-bold";

const FILMS_ITEM = {
  icon: "solar:clapperboard-play-bold",
  key: "films" as AccountTab,
  label: "Movies",
};

function AccountSwitch({
  inbox,
  inboxOpen,
  switcher,
}: {
  inbox: Inbox | null;
  inboxOpen: boolean;
  switcher: Switcher | null;
}): JSX.Element {
  const router = useRouter();
  const [aimed, aim] = useAhead(switcher?.value ?? "films");
  const items = [
    ...(switcher?.items ?? [FILMS_ITEM]),
    ...(inbox
      ? [
          {
            count: inbox.count,
            icon: INBOX_ICON,
            key: "inbox",
            label: "Inbox",
          },
        ]
      : []),
  ];
  const choose = (next: string) => {
    if (next === "inbox") inbox?.open();
    else if (switcher && next !== aimed) {
      aim(next);
      router.push(switcher.href(next));
    }
  };

  return (
    <DockAction>
      <Segmented
        aria-label={switcher?.label ?? "Movies or inbox"}
        className="h-ui-md"
        items={items.map(segment)}
        onChange={choose}
        value={inboxOpen ? "inbox" : aimed}
        width="full"
      />
    </DockAction>
  );
}

function switcherFor(
  pathname: string,
  root: string,
  search: ReturnType<typeof useSearchParams>,
): Switcher | null {
  const section = decodeURIComponent(pathname)
    .slice(decodeURIComponent(root).length + 1)
    .split("/");
  if (section.length !== 1) return null;
  const [first] = section;
  const page = first ? `${root}/${first}` : root;

  if (MEDIA_PAGES.has(first)) {
    return {
      href: (key) => (key === "series" ? `${page}?media=series` : page),
      items: MEDIA_ITEMS,
      label: "Movies or series",
      value: search.get("media") === "series" ? "series" : "movies",
    };
  }
  if (first !== "series") return null;
  return {
    href: (key) => (key === "watching" ? page : `${page}?show=${key}`),
    items: SHOW_ITEMS,
    label: "Series in progress or completed",
    value: search.get("show") === "completed" ? "completed" : "watching",
  };
}

export function AccountDockWaiting({ username }: { username: string }): null {
  const { account: own } = useAccount();
  const known = own?.username === username ? own : null;
  useDockRegistration(
    {
      description: known ? accountMeta(known) : `@${username}`,
      icon: known?.avatarUrl || DEFAULT_ACCOUNT_ICON,
      path: accountHref(username),
      title: known?.displayName || username,
    },
    { priority: 250, source: REGISTRY_SOURCES.DYNAMIC },
  );
  return null;
}

export function AccountDockAhead(): null {
  const coming = useStore(comingMember);
  const { account } = useAccount();
  const ownInbox = useInbox();
  const own = coming && coming.username === account?.username ? account : null;
  const inbox = own ? ownInbox : null;
  const url = coming ? new URL(coming.url) : null;
  const path = coming ? accountHref(coming.username) : "";
  const switcher = url
    ? switcherFor(url.pathname, path, url.searchParams)
    : null;
  const ahead = coming
    ? {
        action:
          inbox || switcher ? (
            <AccountSwitch
              inbox={inbox}
              inboxOpen={false}
              switcher={switcher}
            />
          ) : null,
        description: own ? accountMeta(own) : coming.description,
        icon: (own ?? coming).avatarUrl || DEFAULT_ACCOUNT_ICON,
        path,
        title: own ? own.displayName || own.username : coming.name,
      }
    : null;
  useDockRegistration(ahead, {
    priority: 250,
    source: REGISTRY_SOURCES.DYNAMIC,
  });
  return null;
}

export function AccountDock({
  account: served,
  blocked,
}: {
  account: PublicAccount;
  blocked: boolean;
}): null {
  const { account: own } = useAccount();
  const auth = useAuth();
  const isOwner = own?.id === served.id;
  const isVisitor = auth.isReady && auth.user?.id !== served.id;
  const account = isOwner ? { ...served, ...own } : served;
  const ownInbox = useInbox();
  const inboxOpen = useDockSelector((state) =>
    followsSurface.shows(state.activeSurfaceEntry?.component),
  );
  const [kept, setKept] = useState<Inbox | null>(null);
  if (ownInbox && ownInbox !== kept) setKept(ownInbox);
  const inbox = !isOwner
    ? null
    : (ownInbox ?? (inboxOpen && kept ? { ...kept, count: 0 } : null));
  useFollow({ account: served, enabled: isVisitor && !blocked });
  useSafetyCommand({ account: served, enabled: isVisitor });
  const { avatarUrl, displayName, username } = account;
  const note = useStore(accountNote);
  const description =
    note?.username === username ? note.text : accountMeta(account);
  const pathname = usePathname();
  const search = useSearchParams();
  const switcher = blocked
    ? null
    : switcherFor(pathname, accountHref(username), search);

  const config = {
    action:
      inbox || switcher ? (
        <AccountSwitch
          inbox={inbox}
          inboxOpen={inboxOpen}
          switcher={switcher}
        />
      ) : null,
    description,
    icon: avatarUrl || DEFAULT_ACCOUNT_ICON,
    path: accountHref(username),
    title: displayName || username,
  };

  useDockRegistration(config, {
    priority: 260,
    source: REGISTRY_SOURCES.DYNAMIC,
  });
  useEffect(() => () => forgetMember(served.username), [served.username]);
  return null;
}
