import { toast } from "@omerdlw/ui-sdk";
import { usePages } from "@/lib/feedback";
import { useAction } from "@omerdlw/core/action";
import {
  type Dispatch,
  type SetStateAction,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { globalEvents } from "@omerdlw/core/events";
import { report, toUserMessage, UserError } from "@omerdlw/core/utils";
import { followUserAction, unfollowUserAction } from "./actions";
import {
  acceptFollowRequest,
  fetchFollowRequests,
  getFollowState,
  rejectFollowRequest,
  removeFollower,
} from "./api";
import { type FollowUser } from "@guffin/shared/features/follows/model";
import {
  SOCIAL_EVENTS,
  type SocialAction,
  type SocialCollection,
  type SocialPageLoader,
} from "./client.model";
import { useGlobalEvent } from "@omerdlw/core/hooks";
import type { PublicAccount } from "@guffin/shared/features/account/model";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";

interface SocialActionPlan {
  apply: () => () => void;
  failure: string;
  request: () => Promise<void>;
}

function snapshotState<T>(
  setter: Dispatch<SetStateAction<T>>,
  change: (value: T) => T,
) {
  let previous: T | undefined;
  setter((value) => {
    previous = value;
    return change(value);
  });
  return () => {
    if (previous !== undefined) setter(previous as T);
  };
}

const announceFollow = (followingId: string | null, status: string | null) =>
  globalEvents.emit(SOCIAL_EVENTS.FOLLOW_CHANGE, { followingId, status });

function succeeded<T extends { success: boolean }>(
  result: T,
): Extract<T, { success: true }> {
  if (!result.success) {
    throw new UserError((result as unknown as { error: string }).error);
  }
  return result as Extract<T, { success: true }>;
}

export const loadRequests: SocialPageLoader = async () => ({
  items: await fetchFollowRequests(),
  next: null,
  total: null,
});

export function useCollection(
  load: SocialPageLoader,
  enabled: boolean,
): SocialCollection {
  return usePages({
    enabled,
    id: (user) => user.id,
    key: load,
    load,
    name: "Social collection",
  });
}

export function useFollowStatuses(
  followers: FollowUser[],
  following: FollowUser[],
) {
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [seen, setSeen] = useState({ followers, following });

  if (seen.followers !== followers || seen.following !== following) {
    setSeen({ followers, following });
    setStatuses((current) => {
      const next = { ...current };
      for (const user of [...followers, ...following]) {
        next[user.id] = user.viewerStatus || "";
      }
      return next;
    });
  }

  return [statuses, setStatuses] as const;
}

export function useSocialActions({
  collections,
  ownAccount,
  setFollowStatus,
  viewerId,
}: {
  collections: Record<"followers" | "following" | "requests", SocialCollection>;
  ownAccount: boolean;
  setFollowStatus: Dispatch<SetStateAction<Record<string, string>>>;
  viewerId: string | null;
}) {
  const [pending, setPending] = useState<Record<string, SocialAction>>({});
  const { followers, following, requests } = collections;

  const dropThen = (
    collection: SocialCollection,
    id: string,
    failure: string,
    request: () => Promise<void>,
  ): SocialActionPlan => ({
    apply: () => collection.drop((user) => user.id === id),
    failure,
    request,
  });

  const planAction = (action: SocialAction, id: string): SocialActionPlan => {
    switch (action) {
      case "accept":
        return dropThen(
          requests,
          id,
          "Couldn't accept this request. Please try again",
          async () => {
            await acceptFollowRequest(id);
            announceFollow(viewerId, "accepted");
            globalEvents.emit(SOCIAL_EVENTS.INBOX_CHANGE);
          },
        );
      case "reject":
        return dropThen(
          requests,
          id,
          "Couldn't decline this request. Please try again",
          async () => {
            await rejectFollowRequest(id);
            globalEvents.emit(SOCIAL_EVENTS.INBOX_CHANGE);
          },
        );
      case "remove":
        return dropThen(
          followers,
          id,
          "Couldn't remove this follower. Please try again",
          async () => {
            await removeFollower(id);
            announceFollow(viewerId, null);
          },
        );
      case "unfollow":
        return {
          apply: () => {
            const revertStatus = snapshotState(
              setFollowStatus,
              ({ [id]: _, ...rest }) => rest,
            );
            const revertList = ownAccount
              ? following.drop((user) => user.id === id)
              : () => {};
            return () => {
              revertStatus();
              revertList();
            };
          },
          failure: "Couldn't unfollow this account. Please try again",
          request: async () => {
            succeeded(await unfollowUserAction(id));
            announceFollow(id, null);
          },
        };
      case "follow":
        return {
          apply: () =>
            snapshotState(setFollowStatus, (statuses) => ({
              ...statuses,
              [id]: "accepted",
            })),
          failure: "Couldn't follow this account. Please try again",
          request: async () => {
            const { status } = succeeded(await followUserAction(id));
            setFollowStatus((statuses) => ({ ...statuses, [id]: status }));
            announceFollow(id, status);
          },
        };
    }
  };

  const runAction = async (action: SocialAction, id: string) => {
    if (!viewerId || pending[id]) return;
    const { apply, failure, request } = planAction(action, id);
    setPending((current) => ({ ...current, [id]: action }));
    const revert = apply();
    try {
      await request();
    } catch (error) {
      revert();
      toast(toUserMessage(error, { fallback: failure }));
    } finally {
      setPending(({ [id]: _, ...rest }) => rest);
    }
  };

  return { pending, runAction };
}

type FollowStatus = "accepted" | "pending" | null;

const FOLLOW_ORDER = 10;

const PENDING_POLL_MS = 15_000;

const asStatus = (value: string | null | undefined): FollowStatus =>
  value === "accepted" || value === "pending" ? value : null;

function buttonOf(
  status: FollowStatus,
  username: string,
): { icon: string; tooltip: string } {
  if (status === "accepted") {
    return { icon: "solar:user-minus-bold", tooltip: `Unfollow @${username}` };
  }
  if (status === "pending") {
    return {
      icon: "solar:user-hand-up-bold",
      tooltip: "Requested · cancel request",
    };
  }
  return { icon: "solar:user-plus-bold", tooltip: `Follow @${username}` };
}

export function useFollow({
  account,
  enabled,
}: {
  account: PublicAccount;
  enabled: boolean;
}): void {
  const { id, isPrivate, username } = account;
  const auth = useAuth();
  const signedIn = auth.isAuthenticated;
  const active = enabled && signedIn;
  const openSignIn = useOpenSignIn();
  const [owned, setOwned] = useState<{ id: string; status: FollowStatus }>({
    id,
    status: null,
  });
  const status = active && owned.id === id ? owned.status : null;
  const setStatus = (next: FollowStatus) => setOwned({ id, status: next });
  const ticket = useRef(0);
  const writing = useRef(false);

  const read = () => {
    if (!active || writing.current) return;
    const mine = ++ticket.current;
    void getFollowState(id).then(
      (next) => {
        if (mine === ticket.current) setStatus(asStatus(next));
      },
      () => null,
    );
  };

  const reread = useEffectEvent(read);

  useEffect(() => {
    ticket.current += 1;
    reread();
  }, [active, id]);

  useEffect(() => {
    if (!active) return;
    const onFocus = () => reread();
    const onVisible = () => {
      if (document.visibilityState === "visible") reread();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active]);

  useEffect(() => {
    if (!active || status !== "pending") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") reread();
    }, PENDING_POLL_MS);
    return () => window.clearInterval(timer);
  }, [active, status]);

  useGlobalEvent(active ? SOCIAL_EVENTS.NOTIFICATION_CHANGE : null, read, {
    debounceMs: 150,
  });

  useGlobalEvent(active ? SOCIAL_EVENTS.FOLLOW_CHANGE : null, (payload) => {
    if (payload.followingId !== id || writing.current) return;
    ticket.current += 1;
    setStatus(asStatus(payload.status));
  });

  const toggle = async () => {
    if (!signedIn) {
      openSignIn();
      return;
    }
    if (writing.current) return;

    const previous = status;
    const following = previous !== null;
    const mine = ++ticket.current;
    writing.current = true;
    setStatus(following ? null : isPrivate ? "pending" : "accepted");

    let settled: FollowStatus = previous;
    try {
      const result = following
        ? await unfollowUserAction(id, username)
        : await followUserAction(id, username);
      settled = asStatus(succeeded(result).status);
    } catch (error) {
      report("Social follow status", error);
      toast(
        toUserMessage(error, {
          fallback: "Couldn't update this follow. Please try again",
        }),
      );
    } finally {
      writing.current = false;
      if (mine === ticket.current) setStatus(settled);
    }
    if (settled !== previous) announceFollow(id, settled);
  };

  const { icon, tooltip } = buttonOf(status, username);

  useAction({
    icon,
    id: "social.follow",
    in: ["dock", "spotlight"],
    label: tooltip,
    order: FOLLOW_ORDER,
    run: () => toggle(),
    when: enabled,
  });
}
