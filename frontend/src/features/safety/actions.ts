import type { actions as remote } from "@guffin/backend/features/safety";
import { actions } from "@/lib/actions";

export const {
  getSafetyPeopleAction,
  getSafetyStateAction,
  reportAction,
  setBlockAction,
  setMuteAction,
} = actions<typeof remote>("safety");
