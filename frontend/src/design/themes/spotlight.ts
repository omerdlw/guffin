import { type SpotlightMotion, spotlightTheme } from "@omerdlw/core/spotlight";
import { defineTheme } from "@omerdlw/core/theme";
import {
  away,
  here,
  INSTANT,
  leave,
  light,
  spring,
  TRAVEL,
} from "@/design/tokens/motion";
import { WELL_CONTROL, WELL_HOVER } from "@/design/tokens/surface";

const LINE = "col-start-1 row-start-1 w-full whitespace-pre";

const SCROLL = "overflow-y-auto overscroll-contain";

const ROW =
  "relative isolate flex shrink-0 cursor-pointer items-center gap-3 rounded-ui-sm py-1.5 pr-3 pl-2 select-none";

const motion: SpotlightMotion = {
  view: {
    hidden: { opacity: 0 },
    visible: { opacity: 1, timing: light() },
    exit: { opacity: 0, timing: INSTANT },
  },
  entry: {
    hidden: away(TRAVEL.rise),
    visible: { ...here(), timing: spring("smooth") },
    exit: { opacity: 0, timing: leave("touch") },
  },
};

export const spotlightThemeConfig = defineTheme(spotlightTheme, {
  slots: {
    root: "flex w-full flex-col gap-2.5 text-ui-md text-ui-foreground",
    entries: `flex max-h-scroll-sm flex-col gap-2.5 rounded-ui-md ${SCROLL}`,
    entry:
      "flex shrink-0 flex-col gap-2 rounded-ui-md bg-ui-control p-3 data-[status=undone]:opacity-50",
    entryHead: "px-1 font-semibold text-pretty",
    entryBody: "min-w-0",
    entryFoot: "flex min-h-ui-xs items-center gap-2 px-1 empty:hidden",
    entryStatus:
      "flex items-center gap-1.5 text-ui-sm text-ui-foreground-muted",
    entryReason: "min-w-0 flex-1 text-ui-sm text-ui-foreground-muted",
    entryAction: `ml-auto center h-ui-xs rounded-ui-xs px-2.5 text-ui-xs font-medium ${WELL_CONTROL} [kbd+&]:ml-0`,
    entryKey: "ml-auto text-ui-xs text-ui-foreground-muted",
    note: "px-3 text-ui-sm text-ui-foreground-muted",
    problem: "px-3 text-ui-sm text-ui-danger",
    view: "relative",
    options: `relative isolate flex max-h-scroll-sm flex-col empty:hidden ${SCROLL}`,
    option: `min-h-ui-lg data-danger:text-ui-danger ${ROW}`,
    group: `${ROW}`,
    groupText: "flex min-w-0 flex-1 flex-col",
    groupTitle: "truncate font-semibold",
    groupMeta: "flex h-7 items-center text-ui-sm text-ui-foreground-muted",
    groupActions:
      "relative isolate flex h-7 items-center gap-1 overflow-x-auto",
    groupAction:
      "relative isolate flex h-full shrink-0 items-center rounded-ui-sm px-2.5 text-ui-sm font-medium text-ui-foreground-muted aria-selected:text-ui-foreground",
    optionPicture:
      "h-12 w-8 shrink-0 rounded-mark object-cover ring-1 ring-ui-border ring-inset",
    optionIcon: "center h-12 w-8 shrink-0 text-ui-foreground-muted",
    optionText: "min-w-0 flex-1 truncate text-ui-foreground-muted",
    optionLabel: "min-w-0 flex-1 truncate font-medium",
    optionDetail: "shrink-0 text-ui-sm text-ui-foreground-muted",
    optionShortcut:
      "shrink-0 rounded-ui-xs bg-ui-control px-2 py-0.5 text-ui-xs text-ui-foreground-muted ring-1 ring-ui-border ring-inset",
    optionValue: "font-semibold text-ui-foreground",
    optionBlank: "rounded-ui-xs bg-ui-control px-1.5 text-ui-foreground-muted",
    stars: "flex w-max px-2 select-none",
    star: "sentence-star h-ui-md w-4 cursor-pointer text-ui-control-active data-lit:text-ui-rating data-[half=right]:mr-1 [&>span]:hidden",
    date: "flex items-start gap-3 [&>ul]:w-36 [&>ul]:shrink-0",
    calendar: "flex min-w-0 flex-1 flex-col gap-1 px-1",
    calendarHeader: "flex items-center justify-between",
    calendarMonth: "text-ui-sm font-semibold",
    calendarStep: `center size-ui-sm cursor-pointer rounded-ui-sm text-ui-foreground-muted hover:text-ui-foreground ${WELL_HOVER}`,
    calendarGrid:
      "relative isolate grid grid-cols-7 text-center text-ui-sm tabular-nums",
    calendarWeekday: "py-1 text-ui-xs text-ui-foreground-muted",
    calendarDay: `h-ui-sm cursor-pointer rounded-ui-sm ${WELL_HOVER} disabled:pointer-events-none disabled:text-ui-foreground-muted/60 aria-pressed:bg-ui-control-active aria-pressed:font-semibold`,
    bar: "flex min-h-ui-lg items-center gap-2 rounded-ui-md bg-ui-control py-1.5 pr-2 pl-4 focus-within:bg-ui-control-hover",
    sentence: "flex min-w-0 flex-1 cursor-text flex-wrap items-center gap-1.5",
    word: "whitespace-pre text-ui-foreground-muted",
    chips: "flex min-w-0 flex-wrap gap-1",
    chip: "flex min-w-0 cursor-pointer items-center gap-1 rounded-ui-xs bg-ui-control-hover px-2 py-0.5 font-semibold hover:bg-ui-control-active data-active:ring-1 data-active:ring-ui-border-strong data-active:ring-inset data-empty:font-normal data-empty:text-ui-foreground-muted data-optional:opacity-60 [&>button]:cursor-pointer [&>button]:truncate",
    chipRemove: "center text-ui-foreground-muted hover:text-ui-foreground",
    inputBox: "grid min-w-2 flex-1 items-center data-inline:flex-none",
    completion: `pointer-events-none overflow-hidden text-ui-foreground-muted *:invisible ${LINE}`,
    input: `bg-transparent text-ui-foreground outline-none placeholder:text-ui-foreground-muted ${LINE}`,
    run: "center size-ui-sm shrink-0 cursor-pointer rounded-ui-sm bg-ui-primary text-ui-primary-foreground hover:bg-ui-primary-hover disabled:cursor-default disabled:opacity-50",
  },
  motion,
});
