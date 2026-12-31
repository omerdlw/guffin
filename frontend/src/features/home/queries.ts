import type { reads as remote } from "@guffin/backend/features/home";
import { reads } from "@/server/backend.server";

export const { getHomeFeed } = reads<typeof remote>("home");
