import type { reads as remote } from "@guffin/backend/features/account";
import { reads } from "@/server/backend.server";

export type { AccountCounts } from "@guffin/backend/features/account";

export const { getActivityPage, getSignedInAccount, loadAccountPage } =
  reads<typeof remote>("account");
