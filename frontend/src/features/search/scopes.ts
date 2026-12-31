import {
  ACTIVE_SEARCH_TYPES,
  type SearchScope,
} from "@guffin/shared/features/search/model";

export const SCOPES: Readonly<
  Record<SearchScope, { hint: string; label: string }>
> = {
  all: { hint: "Check the spelling, or add a year: dune 1984", label: "All" },
  movies: {
    hint: "Check the spelling, or add a year: dune 1984",
    label: "Movies",
  },
  series: {
    hint: "Check the spelling, or add a year: severance 2022",
    label: "Series",
  },
  people: { hint: "Check the spelling of the name", label: "People" },
  users: { hint: "Try a username or a display name", label: "Users" },
  lists: { hint: "Try fewer words from the list's title", label: "Lists" },
  reviews: {
    hint: "Try a film's title or a few words from a review",
    label: "Reviews",
  },
};

export const SCOPE_ITEMS = (Object.keys(SCOPES) as SearchScope[])
  .filter((key) => key === "all" || ACTIVE_SEARCH_TYPES.includes(key))
  .map((key) => ({ key, label: SCOPES[key].label }));

export const nounOf = (scope: SearchScope) =>
  scope === "all" ? "results" : scope;
