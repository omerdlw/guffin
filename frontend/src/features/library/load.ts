import {
  LIBRARY_SORTS,
  type LibraryKind,
  LIBRARY_PAGE_SIZE,
  type LibrarySort,
  readSeriesSegment,
  readSort,
  readTitleFilters,
  type SeriesShelfKind,
  WATCHED_SORTS,
} from "@guffin/shared/features/library/model";
import { readPageNumber, type SearchParams } from "@guffin/shared/lib/params";
import { loadAccountPage } from "@/features/account/queries";
import {
  getLibraryFacets,
  getLibraryPage,
  getSeriesFavoriteIds,
  getSeriesProgress,
  getSeriesProgressFacets,
  getSeriesShelf,
  getSeriesShelfFacets,
} from "./queries";

const readFilters = (
  query: SearchParams,
  sorts: Record<LibrarySort, string>,
) => ({
  ...readTitleFilters(query),
  sort: readSort(query, sorts, "added_desc"),
});

export async function loadLibrary(
  kind: LibraryKind,
  username: string,
  query: SearchParams,
) {
  const { account, isOwner, visible } = await loadAccountPage(username);
  if (!visible) return null;
  const filters = readFilters(query, LIBRARY_SORTS);
  const shelf = { accountId: account.id, kind };
  const [facets, page] = await Promise.all([
    getLibraryFacets(shelf),
    getLibraryPage({
      ...shelf,
      filters,
      offset: (readPageNumber(query) - 1) * LIBRARY_PAGE_SIZE,
    }),
  ]);
  return { account, facets, filters, isOwner, kind, page };
}

export async function loadSeriesLibrary(username: string, query: SearchParams) {
  const { account, isOwner, visible } = await loadAccountPage(username);
  if (!visible) return null;
  const segment = readSeriesSegment(query);
  const filters = readFilters(query, WATCHED_SORTS);
  const [items, facets] = await Promise.all([
    getSeriesProgress(account.id, segment, { filters }),
    getSeriesProgressFacets(account.id, segment),
  ]);
  return { account, facets, filters, isOwner, items, segment };
}

export async function loadSeriesShelf(
  kind: SeriesShelfKind,
  username: string,
  query: SearchParams,
) {
  const { account, isOwner, visible } = await loadAccountPage(username);
  if (!visible) return null;
  const filters = readFilters(query, LIBRARY_SORTS);
  const [items, facets, favorites] = await Promise.all([
    getSeriesShelf(account.id, kind, filters),
    getSeriesShelfFacets(account.id, kind),
    kind === "likes"
      ? getSeriesFavoriteIds(account.id)
      : Promise.resolve<number[]>([]),
  ]);
  return { account, facets, favorites, filters, isOwner, items, kind };
}

export type LibraryPage = NonNullable<Awaited<ReturnType<typeof loadLibrary>>>;

export type SeriesLibraryPage = NonNullable<
  Awaited<ReturnType<typeof loadSeriesLibrary>>
>;

export type SeriesShelfPage = NonNullable<
  Awaited<ReturnType<typeof loadSeriesShelf>>
>;
