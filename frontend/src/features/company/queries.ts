import type { reads as remote } from "@guffin/backend/features/company";
import { reads } from "@/server/backend.server";

export const { getCompany, getNetwork, readCompanyShelves } =
  reads<typeof remote>("company");
