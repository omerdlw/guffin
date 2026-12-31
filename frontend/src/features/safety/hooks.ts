import { globalEvents } from "@omerdlw/core/events";
import { useAction } from "@omerdlw/core/action";
import { useDockActions } from "@omerdlw/core/dock";
import { useAuth } from "@/features/auth/provider";
import type { PublicAccount } from "@guffin/shared/features/account/model";
import { SOCIAL_EVENTS } from "@/features/follows/client.model";
import { safetySurface } from "@/features/surfaces/handles";

export function announceBlock(accountId: string): void {
  globalEvents.emit(SOCIAL_EVENTS.FOLLOW_CHANGE, {
    followingId: accountId,
    status: null,
  });
  globalEvents.emit(SOCIAL_EVENTS.NOTIFICATION_CHANGE);
}

const SAFETY_ORDER = 20;

export function useSafetyCommand({
  account,
  enabled,
}: {
  account: PublicAccount;
  enabled: boolean;
}): void {
  const { isAuthenticated } = useAuth();
  const { openSurface } = useDockActions();
  const { avatarUrl, displayName, id, username } = account;

  useAction({
    icon: "solar:shield-user-bold",
    id: "social.safety",
    in: ["dock", "spotlight"],
    label: "Mute, block or report",
    order: SAFETY_ORDER,
    run: () =>
      safetySurface.open(openSurface, {
        target: { avatarUrl, displayName, id, username },
      }),
    when: enabled && isAuthenticated,
  });
}
