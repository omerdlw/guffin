import { foldText } from "@guffin/shared/features/search/model";

const MAX_EDITS = 3;

const MAX_LOOK_UPS = 3;

const wordsOf = (text: string) => foldText(text).split(" ").filter(Boolean);

const tolerance = (word: string) =>
  word.length <= 2 ? 0 : word.length <= 8 ? 1 : 2;

function distance(a: string, b: string): number {
  let before: number[] = [];
  let above = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const changed = a[i - 1] === b[j - 1] ? 0 : 1;
      let cost = Math.min(
        above[j]! + 1,
        row[j - 1]! + 1,
        above[j - 1]! + changed,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cost = Math.min(cost, before[j - 2]! + 1);
      }
      row.push(cost);
    }
    before = above;
    above = row;
  }
  return above[b.length]!;
}

function readAs(typed: readonly string[], name: readonly string[]) {
  const free = [...name];
  const spelled: string[] = [];
  let edits = 0;

  for (const [index, word] of typed.entries()) {
    const unfinished = index === typed.length - 1;
    let best = { at: -1, edits: tolerance(word) + 1 };
    free.forEach((candidate, at) => {
      const off =
        unfinished && candidate.startsWith(word)
          ? 0
          : distance(word, candidate);
      if (off < best.edits) best = { at, edits: off };
    });
    if (best.at < 0) return null;

    const [matched] = free.splice(best.at, 1);
    spelled.push(best.edits === 0 ? word : matched!);
    edits += best.edits;
  }

  return { edits, extra: free.length, text: spelled.join(" ") };
}

export function respell(
  query: string,
  names: readonly string[],
): string | null {
  const typed = wordsOf(query);
  if (typed.length === 0) return null;

  let closest: NonNullable<ReturnType<typeof readAs>> | null = null;
  for (const name of names) {
    const read = readAs(typed, wordsOf(name));
    if (!read || read.edits > MAX_EDITS) continue;
    if (read.edits === 0) return null;
    if (
      !closest ||
      read.edits < closest.edits ||
      (read.edits === closest.edits && read.extra < closest.extra)
    ) {
      closest = read;
    }
  }
  return closest?.text ?? null;
}

export function lookUps(query: string): string[] {
  const typed = wordsOf(query);
  if (typed.length === 1) {
    const [word] = typed;
    return word!.length < 5
      ? []
      : [word!.slice(0, Math.ceil(word!.length / 2))];
  }
  return typed
    .map((word, index) => ({ index, length: word.length }))
    .sort((a, b) => b.length - a.length)
    .slice(0, MAX_LOOK_UPS)
    .map(({ index }) => typed.filter((_, at) => at !== index).join(" "))
    .filter((left) => left.length > 2);
}
