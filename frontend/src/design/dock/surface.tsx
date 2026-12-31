import { type ComponentProps, type ReactNode, useState } from "react";
import { Input } from "@omerdlw/ui-sdk";
import { Spinner } from "@/design/primitives/spinner";
import { WELL_HOVER } from "@/design/tokens/surface";
import { cn, recipe } from "@/design/tokens/recipe";
import { useAheadOfOpen } from "@/design/dock/define";
import type { Followed } from "@/motion/choreography/choreo";
import { spring } from "@/motion/choreography/pace";
import { defineStage } from "@/motion/choreography/stage";
import { Icon } from "@/design/primitives/icon";

export const SURFACE_STACK = "flex w-full flex-col gap-2.5";
export const SURFACE_TILE_INNER = "rounded-tile";

export const ROW_REVEAL =
  "pointer-events-none opacity-0 group-hover/user:pointer-events-auto group-hover/user:opacity-100 group-has-focus-visible/user:pointer-events-auto group-has-focus-visible/user:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100";
export const SURFACE_TILE_END = "pr-5";
export const SURFACE_POSTER = "h-15 w-10 shrink-0 overflow-hidden";
export const SURFACE_TEXT =
  "flex min-w-0 flex-1 flex-col justify-center text-left";
export const SURFACE_TITLE =
  "truncate text-ui-md font-semibold text-ui-foreground";
export const SURFACE_META = "truncate text-ui-sm text-ui-foreground-muted";
const SOFT = "bg-ui-control";

export const SURFACE_PANEL = `rounded-ui-md ${SOFT}`;
export const SURFACE_SCROLL =
  "overflow-y-auto overscroll-contain rounded-ui-md [clip-path:inset(0_round_var(--radius-ui-md))]";

const TILE = "flex min-w-0 items-center gap-3 rounded-ui-md p-2";

export const SURFACE_GROUP = "flex w-full flex-col";
export const SURFACE_HALVES = "grid w-full auto-cols-fr grid-flow-col gap-2.5";
export const GROUP_HIGHLIGHT = "rounded-ui-md";

export const groupRowVariants = recipe({
  base: "group relative isolate flex w-full min-w-0 items-center gap-3 rounded-ui-md p-2 text-left select-none outline-none",
  variants: {
    action: {
      false: "",
      true: "cursor-pointer text-ui-foreground-muted hover:text-ui-foreground disabled:cursor-wait",
    },
  },
  defaultVariants: { action: false },
});

export const tileVariants = recipe({
  base: [TILE, SOFT],
  variants: {
    interactive: {
      false: "",
      true: WELL_HOVER,
    },
  },
  defaultVariants: { interactive: false },
});

export function SurfaceProse({ text }: { text: string }) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  return (
    <div className={cn(SURFACE_PANEL, SURFACE_SCROLL, "max-h-scroll-sm p-4")}>
      <div className="flex flex-col gap-3 text-ui-md leading-6 text-pretty wrap-anywhere text-ui-foreground-muted select-text">
        {paragraphs.map((paragraph, index) => (
          <p className="whitespace-pre-line" key={index}>
            {paragraph}
          </p>
        ))}
      </div>
    </div>
  );
}

const glow = (of: Followed[]) => ({
  follow: { of, ...spring("touch") },
  hover: { ...spring("touch") },
});

const REST = spring("smooth");
const grown = (scale: number) => ({
  hover: { scale, ...spring("smooth") },
  rest: REST,
});
const fan = {
  hover: {
    x: "calc(var(--fan, 0) * 15px)",
    ...spring("smooth"),
  },
  rest: REST,
};
const nudge = {
  hover: { x: 2, opacity: 1, ...spring("smooth") },
  rest: REST,
};

const SURFACE = defineStage({
  scope: "surface",
  motion: {
    parts: {
      row: { slots: { leaf: fan } },
      tile: {
        ...glow(["background-color"]),
        slots: {
          caption: glow(["color"]),
          icon: nudge,
          frame: grown(1.04),
        },
      },
    },
  },
  parts: ["item", "row", "tile", "note", "meter"],
  sections: ["items", "rows"],
});

const SurfaceRoot = SURFACE.SurfaceRoot;

export function SurfaceLoading({ className }: { className?: string }) {
  return (
    <SurfacePart
      className={cn(SURFACE_PANEL, "center min-h-28 p-4", className)}
      name="note"
    >
      <Spinner />
    </SurfacePart>
  );
}

export function SurfaceNote({
  action,
  description,
  icon,
  title,
}: {
  action?: ReactNode;
  description?: ReactNode;
  icon: string;
  title: ReactNode;
}) {
  return (
    <div className="flex min-h-44 w-full flex-col items-center justify-center gap-3 px-6 py-8 text-center">
      <span className="center size-12 shrink-0 rounded-full bg-ui-control text-ui-foreground-muted ring-1 ring-ui-border ring-inset">
        <Icon icon={icon} size={22} />
      </span>
      <span className="flex max-w-80 flex-col gap-0.5">
        <span className="text-ui-md font-semibold text-ui-foreground">
          {title}
        </span>
        {description ? (
          <span className="text-ui-sm text-balance text-ui-foreground-muted">
            {description}
          </span>
        ) : null}
      </span>
      {action}
    </div>
  );
}

export function SurfaceMessage(props: {
  action?: ReactNode;
  description?: ReactNode;
  icon: string;
  title: ReactNode;
}) {
  return (
    <SurfacePart name="note">
      <SurfaceNote {...props} />
    </SurfacePart>
  );
}

export function SurfaceActions({ children }: { children: ReactNode }) {
  return (
    <SurfacePart className={SURFACE_HALVES} name="item">
      {children}
    </SurfacePart>
  );
}

export function SurfaceStyle() {
  return useAheadOfOpen() ? <SURFACE.Style /> : null;
}
export const SurfacePart = SURFACE.Part;
export const SurfaceSwap = SURFACE.Swap;

export function SurfaceScope({ children }: { children: ReactNode }) {
  return <SurfaceRoot>{children}</SurfaceRoot>;
}

export function SurfaceStage({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <SurfaceRoot>
      <div className={cn("dock-surface flow-root w-full", className)}>
        {children}
      </div>
    </SurfaceRoot>
  );
}

export function DockAction({ children }: { children: ReactNode }) {
  return <SurfaceStage>{children}</SurfaceStage>;
}

const SURFACE_SEARCH_MIN = 30;

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ı/g, "i")
    .toLowerCase();
}

export function useSurfaceSearch<T>(
  items: readonly T[],
  textOf: (item: T) => string,
  total: number = items.length,
) {
  const [query, setQuery] = useState("");
  const enabled = total >= SURFACE_SEARCH_MIN;
  const words = enabled ? fold(query).split(/\s+/).filter(Boolean) : [];
  const key = words.join(" ");

  const terms = key.split(" ");
  const matches = key
    ? items.filter((item) => {
        const text = fold(textOf(item));
        return terms.every((term) => text.includes(term));
      })
    : items;

  return {
    enabled,
    matches,
    query,
    searching: key !== "",
    setQuery,
  };
}

export function SurfaceSearch({
  autoFocus,
  className,
  label,
  maxLength = 80,
  onChange,
  size,
  value,
}: Pick<
  ComponentProps<typeof Input>,
  "autoFocus" | "className" | "maxLength" | "size"
> & {
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <Input
      aria-label={label}
      autoCapitalize="off"
      autoComplete="off"
      autoFocus={autoFocus}
      className={className}
      enterKeyHint="search"
      maxLength={maxLength}
      onChange={(event) => onChange(event.target.value)}
      placeholder={label}
      size={size}
      spellCheck={false}
      type="search"
      value={value}
      width="full"
    />
  );
}
