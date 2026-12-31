import { type CSSProperties, Fragment, type JSX, type ReactNode } from "react";
import { cn } from "@/design/tokens/recipe";

export const SKELETON = "skeleton";

export function SkeletonBlock({
  className,
  style,
}: {
  className?: string;
  style?: CSSProperties;
}): JSX.Element {
  return (
    <div aria-hidden="true" className={cn(SKELETON, className)} style={style} />
  );
}

export function SkeletonLines({
  className,
  height = "0.62em",
  phone,
  widths,
}: {
  className?: string;
  height?: string;
  phone?: readonly string[];
  widths: readonly string[];
}): JSX.Element {
  if (phone) {
    return (
      <>
        <SkeletonLines
          className={cn(className, "sm:hidden")}
          height={height}
          widths={phone}
        />
        <SkeletonLines
          className={cn(className, "hidden sm:block")}
          height={height}
          widths={widths}
        />
      </>
    );
  }

  return (
    <div aria-hidden="true" className={className}>
      {widths.map((width, index) => (
        <div className="flex h-lh items-center" key={index}>
          <SkeletonBlock className="rounded-full" style={{ height, width }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonText({
  as: Tag = "span",
  className,
  split = false,
  text,
}: {
  as?: "div" | "h1" | "h2" | "h3" | "p" | "span";
  className?: string;
  split?: boolean;
  text: ReactNode;
}): JSX.Element {
  return (
    <Tag aria-hidden="true" className={className}>
      <span className="skeleton-text">
        {split && typeof text === "string" ? <Letters text={text} /> : text}
      </span>
    </Tag>
  );
}

function Letters({ text }: { text: string }): JSX.Element {
  return (
    <>
      {text.split(" ").map((word, index) => (
        <Fragment key={index}>
          {index > 0 ? " " : null}
          <span className="inline-block whitespace-nowrap">
            {[...word].map((letter, at) => (
              <span className="inline-block" key={at}>
                {letter}
              </span>
            ))}
          </span>
        </Fragment>
      ))}
    </>
  );
}

export const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

export function SkeletonCircle({ size }: { size: number }): JSX.Element {
  return (
    <SkeletonBlock
      className="shrink-0 rounded-full"
      style={{ height: size, width: size }}
    />
  );
}

const BUTTON_SIZES = {
  sm: "h-ui-sm rounded-ui-sm gap-1.5 px-3 text-ui-sm",
  md: "h-ui-md rounded-ui-md gap-2 px-4 text-ui-md",
  lg: "h-ui-lg rounded-ui-lg gap-2.5 px-5 text-ui-lg",
} as const;

export function SkeletonButton({
  className,
  icon = false,
  label,
  size = "md",
}: {
  className?: string;
  icon?: boolean;
  label?: string;
  size?: keyof typeof BUTTON_SIZES;
}): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={cn(
        SKELETON,
        BUTTON_SIZES[size],
        "inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap text-transparent select-none",
        !label && "aspect-square px-0",
        className,
      )}
    >
      {icon ? <span className="size-4 shrink-0" /> : null}
      {label}
    </span>
  );
}
