export function uniqueBy<T>(
  items: readonly T[],
  keyOf: (item: T) => unknown,
): T[] {
  const seen = new Set<unknown>();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const uniqueById = <T extends { id: number }>(items: readonly T[]) =>
  uniqueBy(items, (item) => item.id);

export const compact = <T>(
  items: readonly (T | false | null | undefined | "")[],
): T[] => items.filter(Boolean) as T[];
