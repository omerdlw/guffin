import { memo, type ReactNode, useEffect, useRef, useState } from "react";
import { useGlobalEvent } from "@omerdlw/core/hooks";
import { USER_MESSAGES } from "@omerdlw/core/utils";
import { Button } from "@omerdlw/ui-sdk";
import { useConfirm } from "@/design/dock/confirm";
import { cn, SWELL_CLIP } from "@/design/tokens";

import { useAuth } from "@/features/auth/provider";
import { accountHref } from "@guffin/shared/lib/site";
import { fetchFollowPage } from "./api";
import { AccountAvatarImage, AvatarTile } from "@/features/account/avatar";
import {
  loadRequests,
  useCollection,
  useFollowStatuses,
  useSocialActions,
} from "./hooks";
import { type FollowUser } from "@guffin/shared/features/follows/model";
import {
  SOCIAL_EVENTS,
  type SocialAction,
  type SocialCollection,
  type SocialPageLoader,
} from "./client.model";
import { ActionLabel } from "@/design/dock/action";
import { defineSurface } from "@/design/dock/define";
import {
  GROUP_HIGHLIGHT,
  groupRowVariants,
  SURFACE_GROUP,
  ROW_REVEAL,
  SURFACE_META,
  SURFACE_SCROLL,
  SURFACE_TEXT,
  SURFACE_TILE_INNER,
  SURFACE_TITLE,
  SurfaceLoading,
  SurfaceNote,
  SurfacePart,
  SurfaceStage,
  SurfaceSwap,
  useSurfaceSearch,
} from "@/design/dock/surface";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import { LoadMoreSentinel } from "@/design/primitives/load-more";
import { SKELETON } from "@/design/primitives/skeleton";
import { SideButton } from "@/design/dock/form";
import { SurfaceTabs } from "@/design/dock/header";
import { DockLink } from "@/design/dock/link";

const FOLLOW_BUTTON = "min-w-22";

const FOLLOW_BUTTON_GHOST = "w-22";

type SocialTab = "followers" | "following" | "inbox";

interface UserActionProps {
  followStatus: string | null;
  onAction: (action: SocialAction, id: string) => void;
  ownAccount: boolean;
  pending: SocialAction | null;
  showFollow: boolean;
  tab: SocialTab;
  userId: string;
}

interface AccountSocialData {
  avatarUrl?: string;
  canManageRequests?: boolean;
  displayName: string;
  tab: SocialTab;
  userId: string;
  username?: string;
}

const SOCIAL_TAB_LABELS: Record<SocialTab, string> = {
  followers: "Followers",
  following: "Following",
  inbox: "Follow Requests",
};

const SOCIAL_BUTTON = FOLLOW_BUTTON;

const SWAP_DANGER =
  "hover:bg-ui-danger/15 hover:text-ui-danger hover:ring-ui-danger/25";

const SOCIAL_ROW = groupRowVariants();

function socialErrorMessage(error: unknown, tab: SocialTab): string {
  const status = (error as { status?: number } | null)?.status;
  if (status === 403) {
    return tab === "inbox"
      ? "You can't view these follow requests"
      : "This account is private";
  }
  if (status === 401) return USER_MESSAGES.unauthorized;
  return tab === "inbox"
    ? "Couldn't load your follow requests"
    : `Couldn't load ${tab}`;
}

function LoadingRow() {
  return (
    <div className={SOCIAL_ROW}>
      <div className={`${SKELETON} size-10 shrink-0 rounded-full`} />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        <div className={cn(SKELETON, "h-3 w-28 rounded-full")} />
        <div className={cn(SKELETON, "h-2.5 w-16 rounded-full")} />
      </div>
      <div
        className={`${SKELETON} h-ui-sm ${FOLLOW_BUTTON_GHOST} shrink-0 rounded-ui-sm`}
      />
    </div>
  );
}

const UserRow = memo(function UserRow({
  action,
  onNavigate,
  user,
}: {
  action: ReactNode;
  onNavigate?: () => void;
  user: FollowUser;
}) {
  const highlight = useHighlight(user.id, GROUP_HIGHLIGHT);

  return (
    <div className={`${SOCIAL_ROW} group/user`} {...highlight.props}>
      {highlight.node}
      <DockLink
        className={`relative z-10 flex h-full min-w-0 flex-1 items-center gap-3 ${SURFACE_TILE_INNER}`}
        href={accountHref(user.username || user.id)}
        onNavigated={onNavigate}
      >
        <AvatarTile>
          <AccountAvatarImage account={user} alt={user.displayName} />
        </AvatarTile>
        <div className={SURFACE_TEXT}>
          <span className={SURFACE_TITLE}>{user.displayName}</span>
          <span
            className={`${SURFACE_META} group-hover/user:text-ui-foreground-muted`}
          >
            @{user.username || "user"}
          </span>
        </div>
      </DockLink>
      {action ? (
        <div className="relative z-10 flex shrink-0 items-center">{action}</div>
      ) : null}
    </div>
  );
});

const UserAction = memo(function UserAction({
  followStatus,
  onAction,
  ownAccount,
  pending,
  showFollow,
  tab,
  userId,
}: UserActionProps) {
  const busy = pending !== null;
  const confirm = useConfirm();

  const act = async (action: SocialAction) => {
    if (
      action === "unfollow" &&
      !(await confirm({
        action: "Unfollow",
        description: "You can follow them again any time",
        icon: "solar:user-minus-bold",
        title: "Unfollow this person?",
        tone: "neutral",
      }))
    )
      return;
    onAction(action, userId);
  };

  const button = (
    action: SocialAction,
    label: string,
    intent: "neutral" | "primary",
  ) => {
    return (
      <Button
        aria-label={label}
        className={SOCIAL_BUTTON}
        intent={intent}
        size="sm"
        disabled={busy}
        loading={pending === action}
        onClick={() => void act(action)}
      >
        <ActionLabel>{label}</ActionLabel>
      </Button>
    );
  };

  if (tab === "inbox") {
    return (
      <div className="flex shrink-0 items-center gap-2">
        <SideButton
          disabled={busy}
          icon="solar:close-bold"
          label="Reject"
          loading={pending === "reject"}
          onClick={() => void act("reject")}
        />
        <SideButton
          disabled={busy}
          icon="solar:check-bold"
          intent="primary"
          label="Accept"
          loading={pending === "accept"}
          onClick={() => void act("accept")}
        />
      </div>
    );
  }
  if (ownAccount) {
    const removal = tab === "following" ? "unfollow" : "remove";
    const label = tab === "following" ? "Unfollow" : "Remove";
    return (
      <span className={ROW_REVEAL}>
        <Button
          aria-label={label}
          className={cn(SOCIAL_BUTTON, SWAP_DANGER)}
          disabled={busy}
          loading={pending === removal}
          onClick={() => void act(removal)}
          size="sm"
        >
          <ActionLabel>{label}</ActionLabel>
        </Button>
      </span>
    );
  }
  if (!showFollow) return null;

  const requested = followStatus === "pending";
  const following = followStatus === "accepted";
  if (following) return button("unfollow", "Following", "neutral");
  return (
    <Button
      aria-label={requested ? "Requested" : "Follow"}
      className={SOCIAL_BUTTON}
      intent={requested ? "ghost" : "primary"}
      size="sm"
      disabled={busy || requested}
      onClick={() => act("follow")}
    >
      <ActionLabel>{requested ? "Requested" : "Follow"}</ActionLabel>
    </Button>
  );
});

const userText = (user: FollowUser) =>
  `${user.displayName} ${user.username ?? ""}`;

function SocialTabStatus({
  collection,
  query,
  tab,
}: {
  collection: SocialCollection;
  query?: string;
  tab: SocialTab;
}) {
  const isInbox = tab === "inbox";

  if (query) {
    return (
      <SurfaceNote
        description={`Nothing in ${tab} matches “${query}”`}
        icon="solar:magnifer-linear"
        title="No results"
      />
    );
  }

  if (collection.error) {
    return (
      <SurfaceNote
        description={socialErrorMessage(collection.error, tab)}
        icon="solar:danger-bold"
        title={`Couldn't load ${tab}`}
      />
    );
  }
  return (
    <SurfaceNote
      description={
        isInbox
          ? "Incoming follow requests will appear here"
          : `No ${tab} yet for this account`
      }
      icon={
        isInbox ? "solar:inbox-archive-bold" : "solar:users-group-rounded-bold"
      }
      title={isInbox ? "No pending follow requests" : `No ${tab} yet`}
    />
  );
}

function useLoadAllWhileSearching(
  { more, next, pending }: SocialCollection,
  searching: boolean,
): void {
  const attempted = useRef<unknown>(null);
  useEffect(() => {
    if (!searching) {
      attempted.current = null;
      return;
    }
    if (!next || pending || attempted.current === next) return;
    attempted.current = next;
    void more();
  }, [pending, next, more, searching]);
}

function AccountSocialSurface({
  close,
  data,
}: {
  close?: () => void;
  data: AccountSocialData;
}) {
  const auth = useAuth();
  const viewerId = auth.user?.id ?? null;
  const userId = data.userId;
  const ownAccount = viewerId !== null && viewerId === userId;
  const canManageRequests = Boolean(data.canManageRequests) || ownAccount;
  const signedIn = auth.isReady && auth.isAuthenticated && viewerId !== null;

  const [tab, setTab] = useState<SocialTab>(data.tab);

  const loadFollowers: SocialPageLoader = (cursor) =>
    fetchFollowPage("followers", userId, cursor);
  const loadFollowing: SocialPageLoader = (cursor) =>
    fetchFollowPage("following", userId, cursor);
  const followers = useCollection(loadFollowers, Boolean(userId));
  const following = useCollection(loadFollowing, Boolean(userId));
  const requests = useCollection(loadRequests, canManageRequests && signedIn);
  const [followStatus, setFollowStatus] = useFollowStatuses(
    followers.items,
    following.items,
  );

  const { pending, runAction } = useSocialActions({
    collections: { followers, following, requests },
    ownAccount,
    setFollowStatus,
    viewerId,
  });

  useGlobalEvent(
    SOCIAL_EVENTS.FOLLOW_CHANGE,
    () => {
      followers.reload();
      following.reload();
    },
    { debounceMs: 250 },
  );
  useGlobalEvent(
    SOCIAL_EVENTS.INBOX_CHANGE,
    () => {
      if (canManageRequests && viewerId) requests.reload();
    },
    { debounceMs: 250 },
  );

  const showInbox =
    canManageRequests &&
    (requests.loading || requests.items.length > 0 || Boolean(requests.error));

  const tabs = [
    {
      count: following.total ?? following.items.length,
      key: "following" as const,
      label: "Following",
    },
    {
      count: followers.total ?? followers.items.length,
      key: "followers" as const,
      label: "Followers",
    },
    ...(showInbox
      ? [
          {
            count: requests.items.length,
            key: "inbox" as const,
            label: "Inbox",
          },
        ]
      : []),
  ];

  const controllers = { followers, following, inbox: requests };
  const active = controllers[tab];
  const loadMore = active.more;

  const search = useSurfaceSearch(
    active.items,
    userText,
    active.total ?? active.items.length,
  );
  const { searching } = search;

  useLoadAllWhileSearching(active, searching);

  const { setQuery } = search;
  const changeTab = (next: SocialTab) => {
    setQuery("");
    setTab(next);
  };

  let view: string;
  let body: ReactNode;
  if (active.loading) {
    view = "loading";
    body = <SurfaceLoading />;
  } else if (active.error || active.items.length === 0) {
    view = "status";
    body = (
      <SurfacePart name="note">
        <SocialTabStatus collection={active} tab={tab} />
      </SurfacePart>
    );
  } else if (searching && search.matches.length === 0) {
    const more = Boolean(active.next || active.pending);
    view = more ? "searching" : "none";
    body = more ? (
      <SurfacePart className={SURFACE_GROUP} name="item">
        <LoadingRow />
      </SurfacePart>
    ) : (
      <SurfacePart name="note">
        <SocialTabStatus
          collection={active}
          query={search.query.trim()}
          tab={tab}
        />
      </SurfacePart>
    );
  } else {
    view = "list";
    body = (
      <div className={`${SURFACE_SCROLL} max-h-scroll-sm w-full touch-pan-y`}>
        <HighlightGroup className={SURFACE_GROUP}>
          {search.matches.map((user, index) => (
            <SurfacePart index={index} key={user.id} name="row">
              <UserRow
                action={
                  <UserAction
                    followStatus={followStatus[user.id] || null}
                    onAction={runAction}
                    ownAccount={ownAccount}
                    pending={pending[user.id] ?? null}
                    showFollow={viewerId !== null && viewerId !== user.id}
                    tab={tab}
                    userId={user.id}
                  />
                }
                onNavigate={close}
                user={user}
              />
            </SurfacePart>
          ))}
          {active.next && !searching ? (
            <LoadMoreSentinel onVisible={loadMore}>
              {active.pending ? <LoadingRow /> : null}
            </LoadMoreSentinel>
          ) : null}
        </HighlightGroup>
      </div>
    );
  }

  return (
    <SurfaceStage className={`flex flex-col ${SWELL_CLIP}`}>
      <SurfaceTabs
        items={tabs}
        label="Followers and following"
        onChange={changeTab}
        search={
          search.enabled
            ? {
                label: `Search ${tab}`,
                onChange: search.setQuery,
                value: search.query,
              }
            : null
        }
        value={tab}
      />
      <SurfaceSwap cue="items" id={`${tab}-${view}`}>
        {body}
      </SurfaceSwap>
    </SurfaceStage>
  );
}

export const followsSurface = defineSurface<{ data: AccountSocialData }>({
  component: AccountSocialSurface,
  description: ({ data }) => SOCIAL_TAB_LABELS[data.tab],
  icon: ({ data }) => data.avatarUrl ?? "solar:users-group-rounded-bold",
  title: ({ data }) => data.displayName.trim() || data.username || "Social",
});
