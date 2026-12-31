export const ACCOUNT_HERO = {
  covered:
    "relative -mt-[max(26rem,66svh)] flex min-h-[max(26rem,66svh)] w-full flex-col justify-end pt-24",
  bare: "relative w-full pt-24",
  head: "flex w-full flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-12",
  identity: "flex min-w-0 flex-1 flex-col gap-5",
  top: "flex min-w-0 flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-7",
  avatar:
    "relative size-24 shrink-0 overflow-hidden rounded-full bg-ui-background shadow-xl ring-1 ring-ui-border sm:size-28 lg:size-32",
  nameRow: "flex max-w-full min-w-0 items-center gap-3",
  about: "flex w-full min-w-0 flex-col items-start gap-3",
  bio: "w-full max-w-measure-narrow",
  meta: "flex flex-wrap items-center gap-x-4 gap-y-1 text-ui-sm text-ui-foreground-muted",
  fact: "inline-flex min-w-0 items-center gap-1.5",
  social:
    "center size-6 rounded-ui-xs text-ui-foreground-muted hover:text-ui-foreground",
  person: "cursor-pointer hover:text-ui-foreground",
  personCount: "font-medium text-ui-foreground tabular-nums",
} as const;

export const ACCOUNT_RATINGS = {
  hero: "hidden w-52 shrink-0 lg:flex",
  beside: "flex flex-1",
  link: "flex w-full flex-1 flex-col gap-2",
  bars: "flex min-h-14 flex-1 items-end gap-0.5",
  foot: "flex items-center justify-between gap-3 text-ui-sm text-ui-foreground-muted tabular-nums",
} as const;

export const ACCOUNT_TABS = {
  frame:
    "-mx-4 overflow-x-auto border-b border-ui-border scrollbar-none sm:-mx-6 sm:px-2 lg:mx-0 lg:px-0",
  list: "-ml-4 flex w-max items-center max-lg:ml-0",
  item: "center relative h-ui-md gap-1.5 rounded-ui-xs px-4 text-ui-md font-medium whitespace-nowrap text-ui-foreground-muted hover:text-ui-foreground aria-[current=page]:text-ui-foreground",
  count: "text-ui-xs text-ui-foreground-muted tabular-nums",
  mark: "absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-ui-foreground",
} as const;

export const ACCOUNT_SECTION = {
  header:
    "relative z-10 mb-5 flex min-h-8 w-full flex-wrap items-center justify-between gap-x-6 gap-y-3",
  title: "min-w-0 text-heading text-ui-foreground",
  aside: "text-ui-sm font-medium text-ui-foreground-muted tabular-nums",
  more: "inline-flex items-center gap-1 text-ui-sm font-medium text-ui-foreground-muted tabular-nums hover:text-ui-foreground",
} as const;

export const ACCOUNT_BODY = "pt-10";

export const ACCOUNT_OVERVIEW = {
  page: "flex flex-col gap-16 lg:gap-20",
  year: "grid gap-x-8 gap-y-10 sm:grid-cols-[minmax(0,1fr)_11rem] lg:block",
  favorites: "grid grid-cols-5 gap-2 sm:gap-3",
  recent: "grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-3",
  watchlist: "grid grid-cols-3 gap-2 sm:grid-cols-9 lg:grid-cols-3",
} as const;

export const BACK_ICON_GHOST = "size-3";
