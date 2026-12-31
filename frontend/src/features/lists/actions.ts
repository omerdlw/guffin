import type { actions as remote } from "@guffin/backend/features/lists";
import { actions } from "@/lib/actions";

export const {
  createListWithTitlesAction,
  deleteListAction,
  getListOrderAction,
  getTitleListsAction,
  reorderListAction,
  saveListAction,
  setListLikeAction,
  setListMembershipAction,
} = actions<typeof remote>("lists");
