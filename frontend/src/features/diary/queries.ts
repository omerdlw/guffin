import type { reads as remote } from "@guffin/backend/features/diary";
import { reads } from "@/server/backend.server";

export const { getDiaryMonth, getSeriesDiaryMonth } =
  reads<typeof remote>("diary");
