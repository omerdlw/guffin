import { ACTIVITY_PAGE_SIZE } from "@guffin/shared/features/account/model";
import { readPageNumber } from "@guffin/shared/lib/params";
import {
  accountCover,
  profileSwatch,
  readActivityGroup,
} from "@guffin/shared/features/account/model";
import { readMedia } from "@guffin/shared/features/library/model";
import type { SearchParams } from "@guffin/shared/lib/params";
import {
  activityDays,
  getAccountNumbers,
  getAccountOverview,
  getSeriesOverview,
} from "./overview/queries";
import { getActivityPage, loadAccountPage } from "./queries";
import {
  getReviewSummary,
  getSeriesReviewSummary,
} from "@/features/reviews/queries";
import { getCoverPalette } from "@/server/services";

export async function loadAccountHead(username: string) {
  const page = await loadAccountPage(username);
  const { account, visible } = page;
  const [palette, movie, series] = await Promise.all([
    getCoverPalette(profileSwatch(accountCover(account, visible))),
    visible ? getReviewSummary({ accountId: account.id }) : null,
    visible ? getSeriesReviewSummary({ accountId: account.id }) : null,
  ]);
  const ratings = movie && series ? { movie, series } : null;
  return { ...page, palette, ratings };
}

export async function loadOverview(username: string) {
  const { account, isOwner, viewerId, visible } =
    await loadAccountPage(username);
  if (!visible) return null;
  const [numbers, overview] = await Promise.all([
    getAccountNumbers({ accountId: account.id }),
    getAccountOverview({ accountId: account.id }),
  ]);
  if (!numbers) return null;
  return { account, isOwner, numbers, overview, signedIn: viewerId !== null };
}

export async function loadSeriesOverview(username: string) {
  const { account, isOwner, viewerId, visible } =
    await loadAccountPage(username);
  if (!visible) return null;
  const overview = await getSeriesOverview({ accountId: account.id });
  return { account, isOwner, overview, viewerId };
}

export async function loadActivity(username: string, query: SearchParams) {
  const { account, isOwner, visible } = await loadAccountPage(username);
  if (!visible) return null;
  const media = readMedia(query);
  const group = readActivityGroup(query, media);
  const [days, page] = await Promise.all([
    activityDays(account.id, media),
    getActivityPage({
      account,
      group,
      media,
      offset: (readPageNumber(query) - 1) * ACTIVITY_PAGE_SIZE,
    }),
  ]);
  return { account, days, group, isOwner, media, page };
}

export type ActivityLoaded = NonNullable<
  Awaited<ReturnType<typeof loadActivity>>
>;
