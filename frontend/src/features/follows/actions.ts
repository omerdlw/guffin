import type { actions as remote } from "@guffin/backend/features/follows";
import { actions } from "@/lib/actions";

export const { followUserAction, getSocialProofAction, unfollowUserAction } =
  actions<typeof remote>("follows");
