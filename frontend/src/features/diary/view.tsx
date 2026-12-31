import type { JSX } from "react";
import { DIARY_PARAM } from "@guffin/shared/features/diary/model";
import { accountHref } from "@guffin/shared/lib/site";
import type { DiaryPage } from "./load";
import { DiaryMonthView } from "./months";

function emptyDiary(
  started: boolean,
  isOwner: boolean,
  media: DiaryPage["media"],
): string {
  if (started) return "Nothing logged this month";
  if (!isOwner) return "Nothing in the diary yet";
  return media === "series"
    ? "Mark episodes watched with a date to start your series diary"
    : "Log a film from its page to start your diary";
}

export function DiaryView({
  account,
  diary,
  isOwner,
  media,
}: DiaryPage): JSX.Element {
  const base = `${accountHref(account.username)}/diary`;
  const keep = media === "series" ? "media=series&" : "";
  const href = (month: string | null) =>
    month && `${base}?${keep}${DIARY_PARAM}=${month}`;

  const { next, previous } = diary;
  const started = Boolean(diary.entries.length || next || previous);
  const empty = emptyDiary(started, isOwner, media);

  return (
    <section className="flex flex-col gap-8" data-section="diary">
      <DiaryMonthView
        empty={empty}
        entries={diary.entries}
        isOwner={isOwner}
        journeys={diary.journeys}
        media={media}
        month={diary.month}
        next={href(next)}
        previous={href(previous)}
        username={account.username}
      />
    </section>
  );
}
