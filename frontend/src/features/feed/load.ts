import { readPreferences } from "@omerdlw/core/persist";
import {
  feedTabPreference,
  readFeedTab,
} from "@guffin/shared/features/posts/model";
import { readParam, type SearchParams } from "@guffin/shared/lib/params";
import { AUTH_COOKIE_PREFIX } from "@guffin/shared/lib/site";
import { getFeed } from "@/features/posts/queries";
import { readCookie } from "@/server/request";

const isGuest = (): boolean =>
  !["", "__Secure-"].some((secure) =>
    readCookie(`${secure}${AUTH_COOKIE_PREFIX}.session_token`),
  );

export async function loadFeed(query: SearchParams) {
  const chosen = readFeedTab(readParam(query, "tab"));
  const kept = readPreferences(
    feedTabPreference,
    readCookie(feedTabPreference.key),
  );
  return {
    feed: await getFeed(chosen ?? kept, chosen !== null),
    isGuest: isGuest(),
  };
}
