import { Children, isValidElement, type JSX, type ReactNode } from "react";
import { Carousel } from "@omerdlw/ui-sdk";
import { Part } from "@/motion/choreography/stage";
import { cn } from "@/design/tokens/recipe";
import { range, SkeletonBlock } from "@/design/primitives/skeleton";

const SHARE =
  "[--rail-item:calc((100cqw-(var(--n)-1)*0.75rem)/var(--n)-0.01px)]";
const POSTER = "[--ui-carousel-arrow:calc(var(--rail-item)*0.75)]";
const STILL = "[--ui-carousel-arrow:calc(var(--rail-item)*0.28125)]";

const ITEMS = {
  poster: `${SHARE} ${POSTER} [--n:3] @xl/rail:[--n:4] @3xl/rail:[--n:5] @5xl/rail:[--n:6] @6xl/rail:[--n:7]`,
  shelf: `${SHARE} ${POSTER} [--n:3] @2xl/rail:[--n:4] @4xl/rail:[--n:5]`,
  stamp: `${POSTER} [--rail-item:6rem] sm:[--rail-item:7rem]`,
  still: `${SHARE} ${STILL} [--n:2.25] @3xl/rail:[--n:3] @5xl/rail:[--n:4]`,
  whole: `${STILL} [--rail-item:100cqw]`,
  wide: `${SHARE} ${STILL} [--n:1.25] @2xl/rail:[--n:2] @4xl/rail:[--n:3]`,
} as const;

export type RailItem = keyof typeof ITEMS;

const HOST = "@container/rail w-full min-w-0";
const ITEM = "shrink-0 basis-(--rail-item)";

export function Rail({
  center = false,
  children,
  item = "poster",
  label,
  onNearEnd,
  part,
}: {
  center?: boolean;
  children: ReactNode;
  item?: RailItem;
  label: string;
  onNearEnd?: () => void;
  part: string;
}): JSX.Element {
  return (
    <div className={HOST}>
      <Carousel
        aria-label={label}
        className={ITEMS[item]}
        data-dock-scroll="x"
        look={{ slide: ITEM, track: center && "justify-center-safe" }}
        onNearEnd={onNearEnd}
      >
        {Children.toArray(children).map((child, index) => (
          <Part
            index={index}
            key={isValidElement(child) ? child.key : index}
            name={part}
          >
            {child}
          </Part>
        ))}
      </Carousel>
    </div>
  );
}

export function RailSkeleton({
  center = false,
  count,
  item = "poster",
}: {
  center?: boolean;
  count: number;
  item?: RailItem;
}): JSX.Element {
  const shape =
    item === "poster" || item === "shelf" || item === "stamp"
      ? "aspect-2/3"
      : "aspect-video";
  return (
    <div aria-hidden="true" className={HOST}>
      <div
        className={cn(
          "flex gap-3 overflow-hidden",
          ITEMS[item],
          center && "justify-center-safe",
        )}
      >
        {range(count).map((index) => (
          <SkeletonBlock
            className={cn(ITEM, shape, "rounded-ui-md")}
            key={index}
          />
        ))}
      </div>
    </div>
  );
}
