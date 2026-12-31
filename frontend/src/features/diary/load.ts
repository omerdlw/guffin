import { readDiaryMonth } from "@guffin/shared/features/diary/model";
import { readMedia } from "@guffin/shared/features/library/model";
import type { SearchParams } from "@guffin/shared/lib/params";
import { loadAccountPage } from "@/features/account/queries";
import { getDiaryMonth, getSeriesDiaryMonth } from "./queries";

export async function loadDiary(username: string, query: SearchParams) {
  const { account, isOwner, visible } = await loadAccountPage(username);
  if (!visible) return null;
  const media = readMedia(query) === "series" ? "series" : "movie";
  const read = media === "series" ? getSeriesDiaryMonth : getDiaryMonth;
  const diary = await read({
    accountId: account.id,
    month: readDiaryMonth(query),
  });

  return {
    account,
    diary,
    isOwner,
    media: media as "movie" | "series",
  };
}

export type DiaryPage = NonNullable<Awaited<ReturnType<typeof loadDiary>>>;
