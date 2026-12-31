import { DETAIL, MOVIE_HERO, PERSON_HERO, STUDIO } from "@/design/tokens";

export const COMPANY_HERO = {
  head: PERSON_HERO.head,
  logo: DETAIL.logo,
  name: "text-center text-title font-medium text-balance text-ui-foreground",
  facts: MOVIE_HERO.facts,
  fact: MOVIE_HERO.fact,
  parent: "font-medium text-ui-foreground-muted",
  stats: PERSON_HERO.stats,
  stat: PERSON_HERO.stat,
  statValue: PERSON_HERO.statValue,
  statLabel: PERSON_HERO.statLabel,
  intro:
    "mx-auto max-w-measure text-center text-ui-lg text-pretty text-ui-foreground-muted sm:text-reading",
  grid: `grid gap-3 ${STUDIO.grid}`,
} as const;
