import type { MovieListSummary } from "@guffin/shared/features/lists/model";

const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i").toLowerCase();

export function findLists(
  lists: readonly MovieListSummary[],
  query: string,
): MovieListSummary[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return lists.filter((list) => {
    const title = fold(list.title);
    return words.every((word) => title.includes(word));
  });
}
