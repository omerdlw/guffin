export const POSTER_FRAME = "h-[round(150cqw,1px)]";

export const REVIEW_POSTER = "w-14 sm:w-18";

export const DETAIL = {
  galleryWall: "max-w-[100rem]",
  galleryDialog: "w-[min(92vw,64rem)]",
  imageDialog: "max-h-[85vh] max-w-[92vw]",
  peopleDialog: "w-[min(40rem,calc(100vw-2rem))]",
  personPhoto: "h-19 w-14",
  personRow: "h-21",
  logo: "max-h-32 w-auto max-w-[min(calc(100vw/1.236),var(--container-measure))] object-contain lg:max-h-40",
  logoMono: "brightness-0 invert",
  logoArea:
    "h-auto max-h-40 max-w-full w-[min(calc(100vw-4rem),calc(var(--logo-span)*10rem))] object-contain sm:w-[min(40rem,calc(var(--logo-span)*13rem))] lg:max-h-56 lg:w-[min(42rem,calc(var(--logo-span)*18rem))]",
  logoLit: "brightness-0 invert",
} as const;

const HERO_HEAD =
  "flex min-h-[calc(100svh-10rem)] w-full flex-col items-center justify-end gap-8 pt-24";

export const MOVIE_HERO = {
  head: "flex min-h-[calc(100svh-9rem)] w-full flex-col items-center justify-end gap-5 pt-24",
  marquee: "mb-4 flex w-full flex-col items-center gap-5 sm:gap-6",
  masthead: "flex flex-col items-center gap-5 sm:gap-6",
  carousel:
    "grid w-full max-w-6xl grid-cols-[minmax(2.5rem,1fr)_auto_minmax(2.5rem,1fr)] items-center gap-1 sm:gap-8",
  carouselName: "col-start-2 row-start-1 min-w-0",
  carouselSide:
    "row-start-1 flex min-w-0 items-center justify-between sm:gap-4",
  carouselPrevious: "col-start-1",
  carouselNext: "col-start-3 flex-row-reverse",
  carouselPeek:
    "pointer-events-none flex w-[min(11.2rem,calc(var(--logo-span)*3.64rem),calc(var(--logo-aspect)*2.8rem))] min-w-0 items-center overflow-hidden opacity-30 lg:w-[min(11.76rem,calc(var(--logo-span)*5.04rem),calc(var(--logo-aspect)*3.92rem))]",
  carouselPeekPrevious:
    "justify-end [mask-image:linear-gradient(to_left,#000_50%,transparent)]",
  carouselPeekNext:
    "justify-start [mask-image:linear-gradient(to_right,#000_50%,transparent)]",
  carouselPeekLogo: "h-auto w-[250%] max-w-none shrink-0",
  carouselStep:
    "relative flex size-10 shrink-0 items-center justify-center rounded-ui-sm text-ui-foreground/70 after:absolute after:inset-x-0 after:-inset-y-12 hover:text-ui-foreground",
  kicker:
    "text-ui-xs font-semibold tracking-label uppercase text-center text-ui-foreground",
  facts:
    "flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-ui-md font-medium text-ui-foreground/80 tabular-nums sm:gap-x-2.5 sm:text-ui-lg",
  fact: "flex items-center gap-2 before:size-0.75 before:rounded-full before:bg-ui-foreground/35 first:before:hidden sm:gap-2.5",
  genres: "max-sm:basis-full max-sm:justify-center max-sm:before:hidden",
  plate:
    "inline-flex h-6 min-w-6 items-center justify-center rounded-mark px-1.5 pt-px font-rating text-ui-sm leading-none text-ui-foreground/80 uppercase ring-1 ring-ui-foreground/30 ring-inset",
  scores:
    "flex max-w-lg flex-wrap items-center justify-center gap-x-6 gap-y-3 empty:hidden sm:max-w-none",
  scoresGhost: "h-6",
  score: "flex items-center gap-2",
  scoreFigure: "text-ui-lg font-medium text-ui-foreground tabular-nums",
  scoreValue:
    "flex items-center gap-1 text-title font-medium text-ui-foreground tabular-nums",
  scoreLabel: "text-ui-xs tracking-label uppercase text-ui-foreground-muted",
  scoreSource: "flex h-6 items-center text-ui-foreground-muted/60",
  scoreMarkGuffin: "size-5 text-ui-foreground",
  scoreMarkCertified: "h-5.5 w-auto",
  scoreMarkRound: "h-4.5 w-auto",
  scoreMarkBadge: "h-4 w-auto",
  scoreMarkDots: "h-3 w-auto",
  scoreMarkWord: "h-2 w-auto",
  actions:
    "mt-4 flex flex-wrap-reverse items-center justify-center gap-3 max-sm:gap-2",
  actionGroup: "flex items-center justify-center gap-3 max-sm:gap-2",
  proof: "flex w-full max-w-sm justify-center empty:hidden",
  proofGhost: "h-ui-sm",
  proofLine:
    "group relative flex h-ui-sm max-w-full min-w-0 cursor-pointer items-center rounded-ui-sm pr-2 pl-1 text-ui-sm font-medium text-ui-foreground-muted hover:bg-ui-control hover:text-ui-foreground",
  proofBody: "relative flex min-w-0 items-center gap-2",
  proofArrow:
    "shrink-0 text-ui-foreground-muted group-hover:text-ui-foreground",
  lead: "mt-12 grid w-full gap-y-12 text-left sm:mt-16",
  leadSplit: "lg:grid-cols-[minmax(0,1fr)_21rem]",
  credits: "w-full self-start",
  credit:
    "grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-8 border-t border-ui-border py-3.5 first:border-t-0 first:pt-0",
  creditLabel:
    "text-ui-xs font-medium tracking-credit text-ui-foreground-muted uppercase",
  creditValue:
    "flex min-w-0 flex-col items-end gap-1.5 text-right text-ui-md font-semibold tracking-label text-ui-foreground uppercase tabular-nums",
  factGrid:
    "grid w-full grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-flow-col xl:auto-cols-auto xl:grid-cols-none",
  factCell: "flex min-w-0 flex-col gap-2.5 border-t border-ui-border pt-3.5",
  factValue:
    "flex min-w-0 flex-col items-start gap-1.5 text-ui-md font-semibold tracking-label text-ui-foreground uppercase tabular-nums",
  tagline:
    "max-w-measure font-serif text-title font-normal text-balance text-ui-foreground italic sm:text-heading",
  synopsis:
    "text-title leading-relaxed font-normal text-pretty text-ui-foreground",
} as const;

export const PERSON_HERO = {
  head: HERO_HEAD,
  stats: "flex items-stretch justify-center divide-x divide-ui-border",
  stat: "flex min-w-16 flex-col items-center gap-1 px-3 whitespace-nowrap sm:min-w-20 sm:px-7",
  statValue: MOVIE_HERO.scoreValue,
  statLabel: MOVIE_HERO.scoreLabel,
} as const;

export const ACCOUNT_SHELF =
  "grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6";

export const ACCOUNT_SHELF_SIZES =
  "(min-width: 1024px) 160px, (min-width: 640px) 24vw, 32vw";

export const STUDIO = {
  grid: "grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]",
  creditLogo: "max-h-7 w-auto max-w-28 object-contain",
  tileLogoBox: "max-w-[70%] justify-center",
  logoPlate: "invert mix-blend-screen",
} as const;
