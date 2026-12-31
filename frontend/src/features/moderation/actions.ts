import type { actions as remote } from "@guffin/backend/features/moderation";
import { actions } from "@/lib/actions";

export const {
  dismissReportAction,
  removePostAction,
  restoreAccountAction,
  suspendAccountAction,
} = actions<typeof remote>("moderation");
