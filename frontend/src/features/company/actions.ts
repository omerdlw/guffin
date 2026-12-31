import type { actions as remote } from "@guffin/backend/features/company";
import { actions } from "@/lib/actions";

export const { getCompanyFilmsAction } = actions<typeof remote>("company");
