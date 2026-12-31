import { useTask } from "@/lib/feedback";
import {
  type FormEvent,
  type JSX,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import { useSurfaceState } from "@omerdlw/core/dock";
import { globalEvents } from "@omerdlw/core/events";
import { report } from "@omerdlw/core/utils";
import { useConfirm } from "@/design/dock/confirm";
import { SurfaceDiscard } from "@/design/dock/header";
import { SurfaceSubject, useSurfaceDraft } from "@/features/surfaces/draft";
import { movieHref } from "@guffin/shared/lib/site";
import {
  getReviewValidationError,
  REVIEW_EVENTS,
  type ReviewInput,
} from "@guffin/shared/features/reviews/model";
import {
  formatDay,
  isReleased,
  localDiaryDate,
} from "@guffin/shared/lib/format";
import { Button, toast } from "@omerdlw/ui-sdk";
import { removeMovieLogAction, saveMovieLogAction } from "./actions";
import { defineSurface } from "@/design/dock/define";
import { SideButton } from "@/design/dock/form";
import { Icon } from "@/design/primitives/icon";
import {
  SurfaceActions,
  SurfacePart,
  SurfaceStage,
} from "@/design/dock/surface";
import {
  DayButton,
  DayPart,
  LikeButton,
  LOG_STACK,
  RatingPart,
  reviewDraft,
  ReviewPart,
} from "@/features/log/form";
import { fetchMovieLog } from "./state";
import {
  filmDays,
  type WatchedDay,
  watchedOnFor,
} from "@guffin/shared/features/log/model";
import {
  type MovieLog,
  watchCount,
} from "@guffin/shared/features/log/movie/model";

export interface MovieLogData {
  log?: MovieLog | null;
  movieId: number;
  posterPath?: string | null;
  releaseDate?: string | null;
  title: string;
}

interface MovieLogChange {
  log: MovieLog;
  rating: number | null;
  reason: "save";
  tmdbId: number;
}

const LOG_SURFACE_WIDTH = 560;

const LOG_ICON = "solar:clapperboard-play-bold";

interface Draft {
  chosen: string;
  day: WatchedDay;
  liked: boolean;
  rewatch: boolean;
  review: ReviewInput;
}

function draftOf(log: MovieLog | null, today: string): Draft {
  return {
    chosen: today,
    day: "now",
    liked: log?.library.liked ?? false,
    rewatch: false,
    review: reviewDraft(log?.review),
  };
}

export const movieLogSurface = defineSurface<{ data: MovieLogData }>({
  component: MovieLogSurface,
  description: ({ data }) => data.title,
  icon: LOG_ICON,
  id: "movie-log",
  resident: ({ data }) => ({
    key: `movie-log:${data.movieId}`,
    label: `Continue your log of ${data.title}`,
  }),
  title: ({ data }) => {
    const times = data.log ? watchCount(data.log) : 0;
    return times > 1 ? `${times}x Watched` : times ? "Watched" : "Log";
  },
  width: LOG_SURFACE_WIDTH,
});

function MovieLogSurface({
  close,
  data,
}: {
  close: (result?: unknown) => void;
  data: MovieLogData;
}): JSX.Element {
  const confirm = useConfirm();
  const [today] = useState(() => localDiaryDate());
  const releaseDate = data.releaseDate ?? null;
  const released = isReleased(releaseDate, today);
  const [log, setLog] = useState<MovieLog | null>(data.log ?? null);
  const { changed, draft, rebase, setDraft } = useSurfaceDraft<Draft>({
    close,
    icon: LOG_ICON,
    initial: () => draftOf(data.log ?? null, today),
    posterPath: data.posterPath,
    title: data.title,
  });
  const [dayOpen, setDayOpen] = useSurfaceState("day-open", false);
  const task = useTask({
    fallback: "Couldn't save your log. Please try again",
    name: "MovieLogSurface save",
  });

  const settle = useEffectEvent((next: MovieLog) => {
    setLog(next);
    rebase(draftOf(next, today));
  });

  useEffect(() => {
    if (data.log) return;
    let cancelled = false;
    fetchMovieLog(data.movieId)
      .then((log) => {
        if (!cancelled) settle(log);
      })
      .catch((error) => report("MovieLogSurface load", error));
    return () => {
      cancelled = true;
    };
  }, [data.log, data.movieId]);

  const loaded = log !== null;
  const watched = log?.library.watched ?? false;
  const dated = !watched || draft.rewatch;
  const showsDay = watched ? draft.rewatch : dayOpen || draft.day !== "now";
  const earliest =
    [releaseDate, watched ? (log?.lastWatchedOn ?? null) : null]
      .filter((day): day is string => Boolean(day))
      .sort()
      .at(-1) ?? undefined;
  const { content, isSpoiler, rating } = draft.review;
  const text = content.trim();
  const problem =
    text || rating !== null
      ? getReviewValidationError({ content, rating })
      : null;
  const locked = !loaded || task.pending;
  const disabled = locked || !released;

  const update = (patch: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const updateReview = (patch: Partial<ReviewInput>) =>
    setDraft((current) => ({
      ...current,
      review: { ...current.review, ...patch },
    }));

  const announce = (next: MovieLog) =>
    globalEvents.emit(REVIEW_EVENTS.CHANGE, {
      log: next,
      rating: next.review?.rating ?? null,
      reason: "save",
      tmdbId: data.movieId,
    } satisfies MovieLogChange);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;
    if (problem) {
      toast(problem);
      return;
    }
    const result = await task.run(
      () =>
        saveMovieLogAction(data.movieId, {
          liked: draft.liked,
          review: {
            content: text,
            isSpoiler: text ? isSpoiler : false,
            rating,
          },
          watchedOn: dated
            ? watchedOnFor(draft.day, {
                chosen: draft.chosen,
                releaseDate,
                today,
              })
            : null,
        }),
      { key: "save" },
    );
    if (!result) return;
    announce(result.log);
    close();
  }

  async function remove() {
    if (locked || !watched) return;
    const yes = await confirm({
      action: "Remove",
      description: log?.review
        ? "Your review, diary days and like go with it"
        : "Its diary days and like go with it",
      title: `Remove ${data.title} from Watched?`,
    });
    if (!yes) return;
    const result = await task.run(() => removeMovieLogAction(data.movieId), {
      fallback: "Couldn't remove this movie. Please try again",
      key: "remove",
      name: "MovieLogSurface remove",
    });
    if (!result) return;
    announce(result.log);
    close();
  }

  return (
    <SurfaceStage>
      <SurfaceSubject
        href={movieHref(data.movieId)}
        icon={LOG_ICON}
        posterPath={data.posterPath}
        title={data.title}
      >
        {changed ? (
          <SurfaceDiscard disabled={task.pending} onClick={() => close()} />
        ) : null}
      </SurfaceSubject>
      <form onSubmit={submit}>
        <div className={LOG_STACK}>
          <RatingPart
            disabled={disabled}
            end={
              <LikeButton
                disabled={disabled}
                liked={draft.liked}
                onLiked={(liked) => update({ liked })}
              />
            }
            onChange={(next) => updateReview({ rating: next })}
            start={
              watched ? (
                <SideButton
                  disabled={disabled}
                  icon="solar:restart-linear"
                  iconOn="solar:restart-bold"
                  label="Rewatch"
                  onClick={() => update({ rewatch: !draft.rewatch })}
                  pressed={draft.rewatch}
                />
              ) : (
                <DayButton
                  disabled={disabled}
                  onToggle={() => {
                    setDayOpen(!showsDay);
                    if (showsDay && draft.day !== "now") update({ day: "now" });
                  }}
                  open={showsDay}
                />
              )
            }
            value={rating}
          />

          {log && watchCount(log) > 1 ? (
            <SurfacePart
              className="w-full text-center text-ui-sm text-balance text-ui-foreground-muted tabular-nums"
              name="item"
            >
              {`Watched on ${log.watches
                .map(({ watchedOn }) => formatDay(watchedOn) ?? watchedOn)
                .join(" · ")}`}
            </SurfacePart>
          ) : null}

          <ReviewPart
            content={content}
            disabled={disabled}
            isSpoiler={isSpoiler}
            onChange={updateReview}
            problem={problem}
          />

          {showsDay ? (
            <DayPart
              chosen={draft.chosen}
              day={draft.day}
              days={filmDays({
                lastWatchedOn: log?.lastWatchedOn ?? null,
                releaseDate,
                today,
                watched,
              })}
              disabled={disabled}
              max={today}
              min={earliest}
              onChosen={(chosen) => update({ chosen })}
              onDay={(day) => update({ day })}
              releaseDate={releaseDate}
            />
          ) : null}

          <SurfaceActions>
            {!changed && watched ? (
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
              disabled={disabled || Boolean(problem)}
              intent="primary"
              loading={task.busy("save")}
              type="submit"
            >
              {!released
                ? `Out ${formatDay(releaseDate) ?? releaseDate}`
                : !watched
                  ? "Mark as Watched"
                  : draft.rewatch
                    ? "Log Rewatch"
                    : "Save"}
            </Button>
          </SurfaceActions>
        </div>
      </form>
    </SurfaceStage>
  );
}
