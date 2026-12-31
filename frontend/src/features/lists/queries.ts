import type { reads as remote } from "@guffin/backend/features/lists";
import { reads } from "@/server/backend.server";

export const {
  getListComments,
  getListDetail,
  getListEntries,
  getListFacets,
  getListsPage,
  getPopularLists,
} = reads<typeof remote>("lists");
