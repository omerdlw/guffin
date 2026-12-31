import { useTask } from "@/lib/feedback";
import {
  type FormEvent,
  type JSX,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import { useDockActions, useSurfaceState } from "@omerdlw/core/dock";
import { report } from "@omerdlw/core/utils";
import { Button, toast } from "@omerdlw/ui-sdk";
import { seriesHref } from "@guffin/shared/lib/site";
import { localDiaryDate } from "@guffin/shared/lib/format";
import {
  getReviewValidationError,
  type ReviewInput,
} from "@guffin/shared/features/reviews/model";
import {
  type WatchedDay,
  watchedOnFor,
} from "@guffin/shared/features/log/model";
import {
  FINISHED_DAYS,
  firstDayFor,
  heroLabel,
  type ProgressRequest,
  REACHED_DAYS,
  releaseDayOf,
  type SeasonCard,
  type SeriesLog,
} from "@guffin/shared/features/log/series/model";
import { useConfirm } from "@/design/dock/confirm";
import { defineSurface } from "@/design/dock/define";
import { SideButton } from "@/design/dock/form";
import {
  OVER_SURFACE,
  SurfaceHeaderActions,
  SurfaceHeaderStatus,
  SurfaceDiscard,
} from "@/design/dock/header";
import {
  SurfaceActions,
  SurfaceLoading,
  SurfaceMessage,
  SurfacePart,
  SurfaceStage,
} from "@/design/dock/surface";
import { Icon } from "@/design/primitives/icon";
import { SurfaceSubject, useSurfaceDraft } from "@/features/surfaces/draft";
import {
  getAiredSeasonsAction,
  removeSeriesLogAction,
  restartSeriesAction,
  saveSeriesLogAction,
  setSeriesRatingAction,
} from "./actions";
import {
  DayButton,
  DayPart,
  LikeButton,
  LOG_STACK,
  RatingPart,
  reviewDraft,
  ReviewPart,
} from "@/features/log/form";
import { EpisodeGrid, SeasonStrip, watchedIn } from "./picker";
import {
  fetchSeriesLog,
  useKeepSeriesLog,
  useSeriesMark,
  useStoredSeriesLog,
} from "./state";

export interface SeriesLogData {
  hasAired: boolean;
  log?: SeriesLog | null;
  posterPath?: string | null;
  seriesId: number;
  title: string;
}

export interface SeasonLogData extends SeriesLogData {
  season: number;
}

const SURFACE_WIDTH = 560;
const SERIES_ICON = "solar:tv-bold";
const WHOLE_SERIES = { kind: "series" } as const;

function useSeriesLog(data: SeriesLogData) {
  const { hasAired, seriesId } = data;
  const stored = useStoredSeriesLog(seriesId);
  const [seeded, setSeeded] = useSurfaceState("seeded", false);
  const [cards, setCards] = useState<SeasonCard[] | null>(hasAired ? null : []);
  const keep = useKeepSeriesLog(seriesId);

  useEffect(() => {
    if (!hasAired) return;
    let cancelled = false;
    getAiredSeasonsAction(seriesId)
      .then((result) => {
        if (!cancelled) setCards(result.success ? result.seasons : []);
      })
      .catch((error) => {
        report("SeriesLogSurface episodes", error);
        if (!cancelled) setCards([]);
      });
    return () => {
      cancelled = true;
    };
  }, [hasAired, seriesId]);

  const seed = useEffectEvent((log: SeriesLog) => {
    keep(log, { saved: false });
    setSeeded(true);
  });
  const isLive = seeded && stored !== null;
  useEffect(() => {
    if (isLive) return;
    if (data.log && !seeded) {
      seed(data.log);
      return;
    }
    let cancelled = false;
    fetchSeriesLog(seriesId)
      .then((log) => {
        if (!cancelled) seed(log);
      })
      .catch((error) => report("SeriesLogSurface load", error));
    return () => {
      cancelled = true;
    };
  }, [data.log, isLive, seeded, seriesId]);

  return { cards, log: seeded ? stored : data.log };
}

function Waiting({ hasAired }: { hasAired: boolean }): JSX.Element {
  return (
    <SurfaceStage>
      {hasAired ? (
        <SurfaceLoading />
      ) : (
        <SurfaceMessage
          description="You can log it once its first episode airs"
          icon={SERIES_ICON}
          title="Not out yet"
        />
      )}
    </SurfaceStage>
  );
}

export const seriesLogSurface = defineSurface<{ data: SeriesLogData }>({
  component: SeriesLogSurface,
  description: ({ data }) => data.title,
  icon: SERIES_ICON,
  id: "series-log",
  resident: ({ data }) => ({
    key: `series-log:${data.seriesId}`,
    label: `Continue your log of ${data.title}`,
  }),
  title: ({ data }) =>
    data.log?.completed ? "Watched" : data.log?.cursor ? "Watching" : "Log",
  width: SURFACE_WIDTH,
});

function SeriesLogSurface({
  close,
  data,
}: {
  close: () => void;
  data: SeriesLogData;
}): JSX.Element {
  const { cards, log } = useSeriesLog(data);
  if (!data.hasAired || !log) return <Waiting hasAired={data.hasAired} />;
  return <SeriesForm cards={cards} close={close} data={data} log={log} />;
}

const draftOf = (
  { liked, review }: Pick<SeriesLog, "liked" | "review">,
  today: string,
): Draft => ({
  chosen: today,
  day: firstDayFor(WHOLE_SERIES),
  liked,
  review: reviewDraft(review),
  watchedAll: false,
});

interface Draft {
  chosen: string;
  day: WatchedDay;
  liked: boolean;
  review: ReviewInput;
  watchedAll: boolean;
}

function SeriesForm({
  cards,
  close,
  data: { posterPath = null, seriesId, title },
  log,
}: {
  cards: readonly SeasonCard[] | null;
  close: () => void;
  data: SeriesLogData;
  log: SeriesLog;
}): JSX.Element {
  const confirm = useConfirm();
  const { openSurface } = useDockActions();
  const keep = useKeepSeriesLog(seriesId);
  const [today] = useState(() => localDiaryDate());
  const task = useTask({
    fallback: "Couldn't save your log. Please try again",
    name: "SeriesLogSurface save",
  });
  const { changed, draft, rebase, setDraft } = useSurfaceDraft<Draft>({
    close,
    icon: SERIES_ICON,
    initial: () => draftOf(log, today),
    posterPath,
    title,
  });
  const settle = useEffectEvent(() => rebase(draftOf(log, today)));
  useEffect(() => settle(), [log.liked, log.review]);

  const update = (patch: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const updateReview = (patch: Partial<ReviewInput>) =>
    setDraft((current) => ({
      ...current,
      review: { ...current.review, ...patch },
    }));

  const { completed } = log;
  const watchesAll = draft.watchedAll && !completed;
  const started = log.watchedCount > 0 || log.rewatchCount > 0;
  const logged =
    started ||
    log.liked ||
    log.review !== null ||
    Object.keys(log.seasonRatings).length > 0;
  const { content, isSpoiler, rating } = draft.review;
  const text = content.trim();
  const problem =
    text || rating !== null
      ? getReviewValidationError({ content, rating })
      : null;
  const locked = task.pending;
  const summary = heroLabel(log);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (locked) return;
    if (problem) {
      toast(problem);
      return;
    }
    const result = await task.run(
      () =>
        saveSeriesLogAction(seriesId, {
          liked: draft.liked,
          progress: watchesAll ? WHOLE_SERIES : null,
          review: {
            content: text,
            isSpoiler: text ? isSpoiler : false,
            rating,
          },
          watchedOn: watchesAll
            ? watchedOnFor(draft.day, {
                chosen: draft.chosen,
                releaseDate: null,
                today,
              })
            : null,
        }),
      { key: "save" },
    );
    if (!result) return;
    keep(result.log);
    close();
  }

  async function again() {
    if (locked) return;
    const yes = await confirm({
      action: "Watch again",
      description:
        "Its episodes start over at zero. Your rating, review and diary stay",
      icon: "solar:restart-bold",
      title: `Watch ${title} again?`,
      tone: "neutral",
    });
    if (!yes) return;
    const result = await task.run(() => restartSeriesAction(seriesId), {
      fallback: "Couldn't restart this series. Please try again",
      key: "again",
    });
    if (result) keep(result.log);
  }

  async function remove() {
    if (locked) return;
    const yes = await confirm({
      action: "Remove",
      description:
        "Your progress, ratings, review, diary days and like go with it",
      title: `Remove ${title} from your log?`,
    });
    if (!yes) return;
    const result = await task.run(() => removeSeriesLogAction(seriesId), {
      fallback: "Couldn't remove this series. Please try again",
      key: "remove",
      name: "SeriesLogSurface remove",
    });
    if (!result) return;
    keep(result.log);
    close();
  }

  return (
    <SurfaceStage>
      <SurfaceSubject
        href={seriesHref(seriesId)}
        icon={SERIES_ICON}
        posterPath={posterPath}
        title={title}
      >
        <SurfaceHeaderStatus
          label={
            started
              ? [summary.title, summary.detail].filter(Boolean).join(" · ")
              : "Not started"
          }
          value={summary.ring}
        />
        {changed ? (
          <SurfaceDiscard disabled={locked} onClick={() => close()} />
        ) : null}
      </SurfaceSubject>
      <form onSubmit={submit}>
        <div className={LOG_STACK}>
          <RatingPart
            disabled={locked}
            end={
              <LikeButton
                disabled={locked}
                liked={draft.liked}
                onLiked={(liked) => update({ liked })}
              />
            }
            onChange={(next) => updateReview({ rating: next })}
            start={
              completed ? (
                <SideButton
                  disabled={locked}
                  icon="solar:restart-linear"
                  label="Watch again"
                  onClick={() => void again()}
                />
              ) : (
                <SideButton
                  disabled={locked}
                  icon="solar:check-read-linear"
                  iconOn="solar:check-read-bold"
                  label="Watched it all"
                  onClick={() => update({ watchedAll: !draft.watchedAll })}
                  pressed={draft.watchedAll}
                />
              )
            }
            value={rating}
          />

          {cards === null ? (
            <SurfaceLoading />
          ) : cards.length > 0 ? (
            <SurfacePart name="item">
              <SeasonStrip
                cursor={log.cursor}
                onOpen={(card) =>
                  void seasonSurface.open(openSurface, {
                    data: { card, log, seriesId, title },
                  })
                }
                ratings={log.seasonRatings}
                seasons={cards}
              />
            </SurfacePart>
          ) : (
            <SurfaceMessage icon={SERIES_ICON} title="No episodes to show" />
          )}

          <ReviewPart
            content={content}
            disabled={locked}
            isSpoiler={isSpoiler}
            onChange={updateReview}
            problem={problem}
          />

          {watchesAll ? (
            <DayPart
              chosen={draft.chosen}
              day={draft.day}
              days={FINISHED_DAYS}
              disabled={locked}
              max={today}
              min={releaseDayOf(cards ?? [], WHOLE_SERIES) ?? undefined}
              onChosen={(chosen) => update({ chosen })}
              onDay={(day) => update({ day })}
            />
          ) : null}

          <SurfaceActions>
            {!changed && logged ? (
              <Button
                disabled={locked}
                loading={task.busy("remove")}
                onClick={() => void remove()}
              >
                <Icon icon="solar:trash-bin-minimalistic-bold" size={16} />
                Remove
              </Button>
            ) : null}
            <Button
              disabled={locked || Boolean(problem)}
              intent="primary"
              loading={task.busy("save")}
              type="submit"
            >
              Save
            </Button>
          </SurfaceActions>
        </div>
      </form>
    </SurfaceStage>
  );
}

export const seasonLogSurface = defineSurface<{ data: SeasonLogData }>({
  component: SeasonLogSurface,
  description: ({ data }) => data.title,
  icon: SERIES_ICON,
  title: ({ data }) => `Season ${data.season}`,
  width: SURFACE_WIDTH,
});

function SeasonLogSurface({ data }: { data: SeasonLogData }): JSX.Element {
  const { cards, log } = useSeriesLog(data);
  if (!data.hasAired || !cards || !log) {
    return <Waiting hasAired={data.hasAired} />;
  }
  const card = cards.find((entry) => entry.season === data.season);
  return card ? (
    <SeasonSurface
      data={{ card, log, seriesId: data.seriesId, title: data.title }}
    />
  ) : (
    <SurfaceStage>
      <SurfaceMessage icon={SERIES_ICON} title="No episodes out yet" />
    </SurfaceStage>
  );
}

interface SeasonData {
  card: SeasonCard;
  log: SeriesLog;
  seriesId: number;
  title: string;
}

const seasonSurface = defineSurface<{ data: SeasonData }>({
  component: SeasonSurface,
  description: ({ data }) => data.title,
  icon: SERIES_ICON,
  title: ({ data }) => data.card.name,
  width: SURFACE_WIDTH,
});

function SeasonSurface({
  data: { card, log: opened, seriesId },
}: {
  data: SeasonData;
}): JSX.Element {
  const log = useStoredSeriesLog(seriesId) ?? opened;
  const keep = useKeepSeriesLog(seriesId);
  const [today] = useState(() => localDiaryDate());
  const [day, setDay] = useState<WatchedDay>("now");
  const [chosen, setChosen] = useState(today);
  const [dayOpen, setDayOpen] = useState(false);
  const task = useTask({
    fallback: "Couldn't update your log. Please try again",
    name: "SeriesLogSurface season",
  });
  const { last, move, redate, undo } = useSeriesMark({
    cursor: log.cursor,
    onLog: keep,
    run: task.run,
    seriesId,
  });

  const { season } = card;
  const watched = watchedIn(log.cursor, card);
  const total = card.episodes.length;
  const complete = watched === total;

  const made = last?.isForward ? last : null;
  const earliest =
    made && log.cursor?.season === season
      ? releaseDayOf([card], { ...log.cursor, kind: "episode" })
      : null;

  async function watch(request: ProgressRequest) {
    const picked = dayOpen ? day : firstDayFor(request);
    const marked = await move(
      request,
      watchedOnFor(picked, { chosen, releaseDate: null, today }),
    );
    if (!marked) return;
    setDay(picked);
    if (request.kind === "season") setDayOpen(true);
  }

  async function takeBack(work: Promise<unknown>) {
    if ((await work) && day === "none") setDay("now");
  }

  const unwatch = (episode: number) =>
    takeBack(move({ episode, kind: "unmark", season }, null));

  async function changeDay(next: WatchedDay, nextChosen: string) {
    setDay(next);
    setChosen(nextChosen);
    if (!made) return;
    const watchedOn = watchedOnFor(next, {
      chosen: nextChosen,
      releaseDate: earliest,
      today,
    });
    if (next !== "none" && !watchedOn) return;
    if (await redate(made, watchedOn)) return;
    setDay(day);
    setChosen(chosen);
  }

  async function rate(next: number | null) {
    const result = await task.run(
      () => setSeriesRatingAction(seriesId, { kind: "season", season }, next),
      {
        fallback: "Couldn't save your rating. Please try again",
        key: "rate",
      },
    );
    if (result) keep(result.log);
  }

  return (
    <SurfaceStage>
      <SurfaceHeaderActions>
        <SurfaceHeaderStatus
          label={`${watched} / ${total}`}
          value={Math.floor((watched / total) * 100)}
        />
        {last ? (
          <Button
            className={OVER_SURFACE}
            onClick={() => void takeBack(undo(last))}
          >
            <Icon icon="solar:undo-left-round-bold" size={18} />
            <span className="max-sm:sr-only">Undo</span>
          </Button>
        ) : null}
      </SurfaceHeaderActions>
      <div className={LOG_STACK}>
        <RatingPart
          end={
            <DayButton
              disabled={complete && !made}
              onToggle={() => {
                if (!dayOpen && !made) setDay("now");
                setDayOpen(!dayOpen);
              }}
              open={dayOpen}
            />
          }
          onChange={(next) => void rate(next)}
          start={
            <SideButton
              icon="solar:check-read-linear"
              iconOn="solar:check-read-bold"
              label={complete ? "Unwatch all" : "Mark all"}
              onClick={() =>
                void (complete
                  ? unwatch(card.episodes[0]?.number ?? 1)
                  : watch({ kind: "season", season }))
              }
              pressed={complete}
            />
          }
          value={log.seasonRatings[season] ?? null}
        />
        {dayOpen ? (
          <DayPart
            chosen={chosen}
            day={day}
            days={complete ? FINISHED_DAYS : REACHED_DAYS}
            disabled={false}
            max={today}
            min={earliest ?? undefined}
            onChosen={(next) => void changeDay(day, next)}
            onDay={(next) => void changeDay(next, chosen)}
          />
        ) : null}
        <SurfacePart name="item">
          <EpisodeGrid
            card={card}
            cursor={log.cursor}
            onPick={(episode, isWatched) =>
              void (isWatched
                ? unwatch(episode)
                : watch({ episode, kind: "episode", season }))
            }
          />
        </SurfacePart>
      </div>
    </SurfaceStage>
  );
}
