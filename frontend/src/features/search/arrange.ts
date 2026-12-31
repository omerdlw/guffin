import {
  ACTIVE_SEARCH_TYPES,
  MATCH_SCORE,
  SEARCH_PER_PAGE,
  type SearchEntry,
  type SearchResults,
  type SearchScope,
  type SearchType,
} from "@guffin/shared/features/search/model";
import {
  accountHref,
  listHref,
  movieHref,
  personHref,
  reviewHref,
  seriesHref,
} from "@guffin/shared/lib/site";

export interface SearchView {
  entries: SearchEntry[];
  lead: SearchEntry | null;
  page: number;
  pages: number;
  perPage: number;
  total: number;
}

export type SearchCounts = Partial<Record<SearchType, number>>;

const OVERVIEW_ROWS = 6;

const OVERVIEW_MOST: Readonly<Record<SearchType, number>> = {
  lists: 2,
  movies: 4,
  people: 3,
  reviews: 2,
  series: 4,
  users: 3,
};

const TMDB_SEARCH_TYPES: ReadonlySet<SearchType> = new Set([
  "movies",
  "series",
  "people",
]);

const DISTANT_MATCH = 0.6;

const entriesOf = (results: SearchResults, kind: SearchType) =>
  results[kind].map((hit) => ({ hit, kind }) as SearchEntry);

const byScore = (a: SearchEntry, b: SearchEntry) => b.hit.score - a.hit.score;

function answeringKinds(results: SearchResults): SearchEntry[][] {
  const ranked = ACTIVE_SEARCH_TYPES.map((kind) =>
    entriesOf(results, kind).sort(byScore),
  )
    .filter((entries) => entries.length > 0)
    .map((entries) => ({
      entries,
      match: Math.max(...entries.map(({ hit }) => hit.match)),
      score: entries[0]!.hit.score,
    }))
    .sort((a, b) => b.score - a.score);

  const closest = Math.max(0, ...ranked.map(({ match }) => match));
  const answering = ranked.filter(
    ({ match }) => closest < MATCH_SCORE.strong || match >= MATCH_SCORE.weak,
  );
  const best = answering[0]?.score ?? 0;
  return answering
    .filter(
      ({ entries, score }, index) =>
        index === 0 ||
        !TMDB_SEARCH_TYPES.has(entries[0]!.kind) ||
        score >= best * DISTANT_MATCH,
    )
    .map(({ entries }) => entries);
}

const isAbout = ({ kind }: SearchEntry) =>
  kind === "lists" || kind === "reviews";

const inOrder = (a: SearchEntry, b: SearchEntry) =>
  Number(isAbout(a)) - Number(isAbout(b)) || byScore(a, b);

function leadOf(entries: readonly SearchEntry[]): SearchEntry | null {
  const first = entries
    .filter(({ kind }) => ["movies", "people", "series"].includes(kind))
    .sort(byScore)[0];
  return first &&
    (first.kind === "movies" || first.kind === "series") &&
    first.hit.match >= MATCH_SCORE.partialPrefix &&
    first.hit.backdropPath
    ? first
    : null;
}

function overview(results: SearchResults) {
  const kinds = answeringKinds(results);
  const lead = leadOf(kinds.flat());

  const rows = kinds
    .map((entries) => entries.filter((entry) => entry !== lead))
    .filter((entries) => entries.length > 0)
    .map((entries) => entries.slice(0, OVERVIEW_MOST[entries[0]!.kind]));
  const sure = rows.map(([best]) => best!);
  const others = rows.flatMap((entries) => entries.slice(1)).sort(inOrder);

  const entries = [...sure, ...others].slice(0, OVERVIEW_ROWS).sort(inOrder);
  return { entries, lead };
}

export function arrange(
  scope: SearchScope,
  results: SearchResults | null,
  page: number,
): SearchView {
  const whole = { lead: null, page: 0, pages: 1, perPage: 0, total: 0 };
  if (!results) return { ...whole, entries: [] };
  if (scope === "all") return { ...whole, ...overview(results) };

  const hits = entriesOf(results, scope);
  const perPage = SEARCH_PER_PAGE[scope];
  const pages = Math.max(1, Math.ceil(hits.length / perPage));
  const safe = Math.min(Math.max(page, 0), pages - 1);
  return {
    entries: hits.slice(safe * perPage, (safe + 1) * perPage),
    lead: null,
    page: safe,
    pages,
    perPage,
    total: hits.length,
  };
}

export function hrefOf({ hit, kind }: SearchEntry): string {
  switch (kind) {
    case "movies":
      return movieHref(hit.id);
    case "series":
      return seriesHref(hit.id);
    case "people":
      return personHref(hit.id);
    case "users":
      return accountHref(hit.username);
    case "lists":
      return listHref(hit.owner.username, hit.slug);
    case "reviews":
      return reviewHref(hit.media, hit.tmdbId, hit.author.username);
  }
}

export function tabsOf(
  scope: SearchScope,
  counts: SearchCounts,
): { count?: number; scope: SearchScope }[] {
  return [
    { scope: "all" },
    ...ACTIVE_SEARCH_TYPES.filter(
      (kind) => kind === scope || counts[kind] !== 0,
    ).map((kind) => ({ count: counts[kind], scope: kind })),
  ];
}
