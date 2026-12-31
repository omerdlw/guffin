import type { reads as remote } from "@guffin/backend/features/posts";
import { reads } from "@/server/backend.server";

export const { getAccountPosts, getFeed, getPostThread } =
  reads<typeof remote>("posts");
