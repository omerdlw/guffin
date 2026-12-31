import type { actions as remote } from "@guffin/backend/features/posts";
import { actions } from "@/lib/actions";

export const {
  createPostAction,
  deletePostAction,
  editPostAction,
  getAccountPostsAction,
  getFeedPageAction,
  getRepliesAction,
  hasNewPostsAction,
  setPostLikeAction,
} = actions<typeof remote>("posts");
