import type { reads as remote } from "@guffin/backend/features/moderation";
import { reads } from "@/server/backend.server";

export const { getModeration } = reads<typeof remote>("moderation");
