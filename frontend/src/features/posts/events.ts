import { globalEvents } from "@omerdlw/core/events";
import type { PostEvent } from "./page";

export const POST_EVENT = "posts:event";

export const tellPosts = (event: PostEvent): void =>
  globalEvents.emit(POST_EVENT, event);

export const hidePostsOf = (authorId: string): void =>
  tellPosts({ authorId, type: "hide" });
