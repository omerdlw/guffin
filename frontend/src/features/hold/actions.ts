import type { actions as remote } from "@guffin/backend/features/hold";
import { actions } from "@/lib/actions";

export const { getHoldFactsAction } = actions<typeof remote>("hold");
