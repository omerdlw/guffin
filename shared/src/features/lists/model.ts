import type { TitleFilters } from "../library/model";
import { pluralize } from "../../lib/format";
import { movieHref, seriesHref } from "../../lib/site";

export type ListKind = "movie" | "series";

export const LIST_KINDS: Record<
  ListKind,
  {
    all: string;
    emptyHint: string;
    fallbackIcon: string;
    href: (id: number) => string;
    label: string;
    noun: string;
    nouns: string;
    tagline: string;
  }
> = {
  movie: {
    all: "All films",
    emptyHint: "Add films from any film page with “Add to list”",
    fallbackIcon: "solar:clapperboard-play-bold",
    href: movieHref,
    label: "Films",
    noun: "film",
    nouns: "films",
    tagline: "Gather films under one title",
  },
  series: {
    all: "All series",
    emptyHint: "Add series from any series page with “Add to list”",
    fallbackIcon: "solar:tv-bold",
    href: seriesHref,
    label: "Series",
    noun: "series",
    nouns: "series",
    tagline: "Gather series under one title",
  },
};

export function countTitles(count: number, kind: ListKind): string {
  const { noun, nouns } = LIST_KINDS[kind];
  return pluralize(count, noun, nouns);
}

export function readListKind(value: unknown): ListKind {
  return value === "series" ? "series" : "movie";
}

export interface MovieListSummary {
  description?: string | null;
  id: string;
  isPrivate: boolean;
  itemsCount: number;
  posterPath: string | null;
  previewPosters?: (string | null)[];
  title: string;
}

export interface ListDraft {
  description: string;
  isPrivate: boolean;
  isRanked: boolean;
  kind: ListKind;
  title: string;
}

export interface PopularList {
  description: string;
  id: string;
  itemsCount: number;
  kind: ListKind;
  likesCount: number;
  owner: { avatarUrl: string | null; displayName: string; username: string };
  previews: (string | null)[];
  reviewsCount: number;
  slug: string;
  title: string;
}

export interface ListOrderItem {
  posterPath: string | null;
  title: string;
  tmdbId: number;
  year: string | null;
}

export interface HeldTitle {
  id: number;
  posterPath: string | null;
  title: string;
}

export interface ListFormData {
  kind?: ListKind;
  list?: {
    description: string;
    id: string;
    isPrivate: boolean;
    isRanked: boolean;
    itemsCount?: number;
    kind: ListKind;
    slug: string;
    title: string;
  };
  titles?: readonly HeldTitle[];
  posters?: readonly (string | null)[];
  returnsToOpener?: boolean;
  username: string;
}

export function listFormKey({ kind, list, titles }: ListFormData): string {
  if (list) return `list-form:${list.id}`;
  if (!titles) return "list-form:new";
  return `list-form:${kind}:${titles.map(({ id }) => id).join(",")}`;
}

export async function saveThenRelease<T>(
  save: () => Promise<T | null>,
  release: () => void,
): Promise<T | null> {
  const saved = await save();
  if (saved) release();
  return saved;
}

export const HELD_TITLES_MAX = 7;

export const LIST_TITLE_MAX = 120;

export const LIST_DESCRIPTION_MAX = 2000;

export function previewPosters(list: MovieListSummary): string[] {
  const posters = list.previewPosters?.length
    ? list.previewPosters
    : list.posterPath
      ? [list.posterPath]
      : [];
  return posters.filter((poster): poster is string => Boolean(poster));
}

export const LISTS_PAGE_SIZE = 24;

export const LIST_ITEMS_PAGE_SIZE = 36;

export const LIST_COMMENTS_SHOWN = 50;

export const LIST_SORTS = {
  updated: "Recently updated",
  newest: "Newest",
  likes: "Most liked",
  items: "Most titles",
  title: "A–Z",
} as const;

export const ENTRY_SORTS = {
  position: "List order",
  added: "Recently added",
  title: "A–Z",
  release_desc: "Newest release",
  release_asc: "Oldest release",
} as const;

export type ListSort = keyof typeof LIST_SORTS;

export type EntrySort = keyof typeof ENTRY_SORTS;

export interface EntryFilters extends TitleFilters {
  sort: EntrySort;
}

export interface AccountList {
  description: string;
  id: string;
  isPrivate: boolean;
  isRanked: boolean;
  kind: ListKind;
  itemsCount: number;
  likesCount: number;
  previews: (string | null)[];
  reviewsCount: number;
  slug: string;
  title: string;
  updatedAt: string;
}

export interface ListsPage {
  items: AccountList[];
  next: number | null;
  total: number;
}

export interface ListDetail extends Omit<AccountList, "previews"> {
  liked: boolean;
  posterPath: string | null;
  previews: (string | null)[];
}

export interface ListEntry {
  place: number;
  posterPath: string | null;
  title: string;
  tmdbId: number;
  year: string | null;
}

export interface ListEntriesPage {
  items: ListEntry[];
  next: number | null;
  total: number;
}

export interface ListComment {
  author: {
    avatarUrl: string | null;
    displayName: string;
    id: string;
    username: string;
  };
  content: string;
  createdAt: string;
  id: string;
  liked: boolean;
  likesCount: number;
}
