import type { JSX, ReactNode } from "react";
import { Button, Input, Rating, Select } from "@omerdlw/ui-sdk";
import { SideButton, SurfaceEnds, TextBox } from "@/design/dock/form";
import { SURFACE_HALVES, SurfacePart } from "@/design/dock/surface";
import { Icon } from "@/design/primitives/icon";
import { cn } from "@/design/tokens";
import type {
  WatchedDay,
  WatchedDayOption,
} from "@guffin/shared/features/log/model";
import { formatDay } from "@guffin/shared/lib/format";
import {
  RATING_STEP,
  REVIEW_MAX_LENGTH,
  type ReviewInput,
} from "@guffin/shared/features/reviews/model";

export const reviewDraft = (
  review: Partial<ReviewInput> | null | undefined,
): ReviewInput => ({
  content: review?.content ?? "",
  isSpoiler: review?.isSpoiler ?? false,
  rating: review?.rating ?? null,
});

export const LOG_STACK = "flex w-full flex-col gap-4";

interface DayProps {
  chosen: string;
  day: WatchedDay;
  days: readonly WatchedDayOption[];
  disabled: boolean;
  max: string;
  min?: string;
  onChosen: (chosen: string) => void;
  onDay: (day: WatchedDay) => void;
  releaseDate?: string | null;
}

export function RatingPart({
  disabled = false,
  end,
  onChange,
  start,
  value,
}: {
  disabled?: boolean;
  end: ReactNode;
  onChange: (rating: number | null) => void;
  start: ReactNode;
  value: number | null;
}): JSX.Element {
  return (
    <SurfaceEnds end={end} start={start}>
      <Rating
        disabled={disabled}
        onChange={onChange}
        size="lg"
        step={RATING_STEP}
        value={value}
      />
    </SurfaceEnds>
  );
}

export function LikeButton({
  disabled,
  liked,
  onLiked,
}: {
  disabled: boolean;
  liked: boolean;
  onLiked: (liked: boolean) => void;
}): JSX.Element {
  return (
    <SideButton
      disabled={disabled}
      icon="solar:heart-linear"
      iconClassName="text-liked"
      iconOn="solar:heart-bold"
      label="Like"
      onClick={() => onLiked(!liked)}
      pressed={liked}
    />
  );
}

export function DayButton({
  disabled,
  onToggle,
  open,
}: {
  disabled?: boolean;
  onToggle: () => void;
  open: boolean;
}): JSX.Element {
  return (
    <SideButton
      disabled={disabled}
      icon="solar:calendar-linear"
      iconOn="solar:calendar-bold"
      label="Another day"
      onClick={onToggle}
      pressed={open}
    />
  );
}

export function ReviewPart({
  content,
  disabled,
  isSpoiler,
  onChange,
  problem,
}: {
  content: string;
  disabled: boolean;
  isSpoiler: boolean;
  onChange: (patch: Partial<ReviewInput>) => void;
  problem: string | null;
}): JSX.Element {
  const hasText = Boolean(content.trim());
  const marked = isSpoiler && hasText;
  return (
    <SurfacePart className="flex w-full flex-col gap-2.5" name="item">
      <TextBox
        disabled={disabled}
        label="Review"
        maxLength={REVIEW_MAX_LENGTH}
        onChange={(next) =>
          onChange({
            content: next,
            ...(next.trim() ? {} : { isSpoiler: false }),
          })
        }
        placeholder="Write a review…"
        value={content}
      >
        <Button
          aria-label="Contains spoilers"
          aria-pressed={marked}
          className={cn(marked && "bg-ui-control-active text-ui-foreground")}
          disabled={!hasText || disabled}
          intent="ghost"
          onClick={() => onChange({ isSpoiler: !isSpoiler })}
          size="xs"
        >
          <Icon
            icon={marked ? "solar:eye-closed-bold" : "solar:eye-closed-linear"}
            size={16}
          />
          Spoilers
        </Button>
      </TextBox>
      {problem ? (
        <p className="text-center text-ui-sm text-ui-danger" role="alert">
          {problem}
        </p>
      ) : null}
    </SurfacePart>
  );
}

const DAY_ICONS: Record<WatchedDay, string> = {
  choose: "solar:calendar-mark-linear",
  none: "solar:calendar-minimalistic-linear",
  now: "solar:calendar-linear",
  release: "solar:calendar-date-linear",
};

function DaySelect({
  day,
  days,
  disabled,
  onDay,
  releaseDate = null,
}: Pick<
  DayProps,
  "day" | "days" | "disabled" | "onDay" | "releaseDate"
>): JSX.Element {
  return (
    <Select
      aria-label="Watched on"
      className="justify-center"
      disabled={disabled}
      items={days.map(({ key, label }) => ({
        label: (
          <span className="flex items-center gap-2">
            <Icon
              className="text-ui-foreground-muted"
              icon={DAY_ICONS[key]}
              size={18}
            />
            {label}
            {key === "release" && releaseDate ? (
              <span className="text-ui-foreground-muted tabular-nums">
                {formatDay(releaseDate)}
              </span>
            ) : null}
          </span>
        ),
        text: label,
        value: key,
      }))}
      onChange={onDay}
      value={day}
      width="full"
    />
  );
}

function DayInput({
  chosen,
  disabled,
  max,
  min,
  onChosen,
}: Pick<
  DayProps,
  "chosen" | "disabled" | "max" | "min" | "onChosen"
>): JSX.Element {
  return (
    <Input
      aria-label="Day watched"
      disabled={disabled}
      look={{
        control:
          "flex items-center justify-center [&::-webkit-calendar-picker-indicator]:ms-2 [&::-webkit-datetime-edit]:flex-none",
      }}
      max={max}
      min={min}
      onChange={(event) => onChosen(event.target.value)}
      type="date"
      value={chosen}
      width="full"
    />
  );
}

export function DayPart(props: DayProps): JSX.Element {
  return (
    <SurfacePart className={SURFACE_HALVES} name="item">
      <DaySelect {...props} />
      {props.day === "choose" ? <DayInput {...props} /> : null}
    </SurfacePart>
  );
}
