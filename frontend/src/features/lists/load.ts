import {
  readMedia,
  readQuery,
  readSort,
  readTitleFilters,
} from "@guffin/shared/features/library/model";
import {
  ENTRY_SORTS,
  LIST_ITEMS_PAGE_SIZE,
  LIST_SORTS,
  LISTS_PAGE_SIZE,
} from "@guffin/shared/features/lists/model";
import { readPageNumber, type SearchParams } from "@guffin/shared/lib/params";
import { loadAccountPage } from "@/features/account/queries";
import { nameOf } from "@/features/account/title";
import { present } from "@/lib/errors";
import {
  getListComments,
  getListDetail,
  getListEntries,
  getListFacets,
  getListsPage,
} from "./queries";

export async function loadLists(username: string, search: SearchParams) {
  const { account, isOwner, visible } = await loadAccountPage(username);
  if (!visible) return null;
  const kind = readMedia(search) === "series" ? "series" : "movie";
  const query = readQuery(search);
  const sort = readSort(search, LIST_SORTS, "updated");
  const page = await getListsPage({
    accountId: account.id,
    kind,
    offset: (readPageNumber(search) - 1) * LISTS_PAGE_SIZE,
    query,
    sort,
  });
  return {
    account,
    isOwner,
    kind: kind as "movie" | "series",
    page,
    query,
    sort,
  };
}

export async function loadList(
  username: string,
  slug: string,
  search: SearchParams,
) {
  const { account, isOwner, viewerId, visible } =
    await loadAccountPage(username);
  if (!visible) return null;
  const filters = {
    ...readTitleFilters(search),
    sort: readSort(search, ENTRY_SORTS, "position"),
  };
  const list = present(await getListDetail({ accountId: account.id, slug }));
  const [entries, facets, { comments, own }] = await Promise.all([
    getListEntries({
      filters,
      listId: list.id,
      offset: (readPageNumber(search) - 1) * LIST_ITEMS_PAGE_SIZE,
    }),
    getListFacets({ listId: list.id }),
    getListComments({ listId: list.id }),
  ]);
  return {
    account,
    comments,
    entries,
    facets,
    filters,
    head: { title: `${list.title} · ${nameOf(account)}` },
    isOwner,
    list,
    own,
    viewerId,
  };
}

export type ListsPage = NonNullable<Awaited<ReturnType<typeof loadLists>>>;

export type ListPage = NonNullable<Awaited<ReturnType<typeof loadList>>>;
