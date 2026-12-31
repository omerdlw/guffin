import { readPreferences } from "@omerdlw/core/persist";
import {
  ambientImage,
  homeModePreference,
  modeOf,
} from "@guffin/shared/features/home/model";
import { readParam, type SearchParams } from "@guffin/shared/lib/params";
import { DISCOVER_HREF } from "@guffin/shared/lib/site";
import { readCookie } from "@/server/request";
import { getAmbientPalette } from "@/server/services";
import { getHomeFeed } from "./queries";

export async function loadHome(query: SearchParams) {
  const mode =
    modeOf(readParam(query, "m")) ??
    readPreferences(homeModePreference, readCookie(homeModePreference.key));
  const feed = await getHomeFeed(mode);
  const palette = await getAmbientPalette(
    ambientImage(feed.features[0]?.backdropPath ?? null),
  );
  return { feed, palette };
}

export async function loadDiscover(query: SearchParams) {
  return {
    ...(await loadHome(query)),
    head: { canonical: DISCOVER_HREF, title: "Discover" },
  };
}
