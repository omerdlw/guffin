import type { actions as remote } from "@guffin/backend/features/account";
import { actions } from "@/lib/actions";

export const {
  getAlertSettingsAction,
  setAlertSettingAction,
  setFavoriteAction,
  setSeriesFavoriteAction,
  updateAccountAction,
} = actions<typeof remote>("account");
