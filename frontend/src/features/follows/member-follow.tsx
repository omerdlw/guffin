import { type JSX, useState, useTransition } from "react";
import { globalEvents } from "@omerdlw/core/events";
import { toast } from "@omerdlw/ui-sdk";
import type { HomeMember } from "@guffin/shared/features/home/model";
import { Toggle } from "@/design/primitives/toggle";
import { useAuth, useOpenSignIn } from "@/features/auth/provider";
import { followUserAction, unfollowUserAction } from "./actions";
import { SOCIAL_EVENTS } from "./client.model";

type MemberFollowState = "accepted" | "pending" | null;

export function MemberFollow({
  member,
  onFollow,
}: {
  member: HomeMember;
  onFollow?: () => void;
}): JSX.Element {
  const auth = useAuth();
  const openSignIn = useOpenSignIn();
  const [status, setStatus] = useState<MemberFollowState>(null);
  const [pending, start] = useTransition();

  const toggle = () => {
    if (!auth.isAuthenticated) {
      openSignIn();
      return;
    }
    const was = status;
    if (!was) onFollow?.();
    setStatus(was ? null : "accepted");
    start(async () => {
      const result = was
        ? await unfollowUserAction(member.id, member.username)
        : await followUserAction(member.id, member.username);
      if (!result.success) {
        setStatus(was);
        toast(result.error);
        return;
      }
      const next: MemberFollowState = result.status;
      setStatus(next);
      globalEvents.emit(SOCIAL_EVENTS.FOLLOW_CHANGE, {
        followingId: member.id,
        status: next,
      });
    });
  };

  return (
    <Toggle pressed={status !== null} disabled={pending} onClick={toggle}>
      {status === "pending" ? (
        "Requested"
      ) : status ? (
        <>
          <svg
            aria-hidden="true"
            className="check-draw"
            fill="none"
            height="12"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            viewBox="0 0 12 12"
            width="12"
          >
            <path d="M2 6.5 5 9.5 10 3" />
          </svg>
          Following
        </>
      ) : (
        "Follow"
      )}
    </Toggle>
  );
}
