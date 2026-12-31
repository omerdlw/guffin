import { recipe } from "@/design/tokens";

export const listRowVariants = recipe({
  base: "group/row relative flex h-auto w-full cursor-pointer items-center gap-3 rounded-ui-md p-2 pr-3 text-left select-none outline-none disabled:cursor-wait",
  variants: {
    chosen: {
      false: "text-ui-foreground-muted hover:text-ui-foreground",
      true: "bg-ui-primary/15 text-ui-foreground",
    },
  },
  defaultVariants: { chosen: false },
});

export const listMarkVariants = recipe({
  base: "center size-7 shrink-0 rounded-full",
  variants: {
    chosen: {
      false:
        "text-ui-foreground-muted ring-1 ring-ui-border ring-inset group-hover/row:text-ui-foreground",
      true: "bg-ui-primary text-ui-primary-foreground shadow-xl",
    },
  },
  defaultVariants: { chosen: false },
});

export const LIST_PICKER = {
  rows: "flex flex-col gap-1",
  scroll: "flex max-h-[min(52dvh,23.5rem)] flex-col",
  fan: "relative grid h-14 w-16 shrink-0 items-center",
  leaf: "col-start-1 row-start-1 aspect-2/3 h-14 origin-right overflow-hidden rounded-ui-xs shadow-xl ring-1 ring-ui-border ring-inset scale-[calc(1-var(--fan)*0.11)] [translate:calc(var(--fan)*12px)_0]",
} as const;

export const LIST_COVER = {
  fan: "flex h-40 items-center justify-center pt-1",
  leaf: "center aspect-2/3 shrink-0 overflow-hidden rounded-ui-sm bg-ui-control shadow-xl ring-1 ring-ui-border ring-inset",
  left: "z-0 -mr-6 h-30 -rotate-9 translate-y-2",
  right: "order-last z-0 -ml-6 h-30 rotate-9 translate-y-2",
  front: "z-10 h-36 text-ui-foreground-muted",
  empty:
    "border border-dashed border-ui-border text-ui-foreground-muted/60 shadow-none ring-0",
  name: {
    root: "h-12 w-fit bg-transparent ring-0 data-hovered:bg-ui-control data-focused:bg-transparent data-focused:data-hovered:bg-transparent",
    control:
      "field-sizing-content flex-none max-w-full text-center text-2xl font-semibold",
  },
} as const;

export const POSTER_STACK_SLOTS = 5;
