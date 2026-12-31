import type { actions as remote } from "@guffin/backend/features/spotlight";
import { actions } from "@/lib/actions";

export const {
  addToListAction,
  createSpotlightListAction,
  getSpotlightCastAction,
  saveTitleAction,
  undoSpotlightAction,
} = actions<typeof remote>("spotlight");
