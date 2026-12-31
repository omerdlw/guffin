const OPENING_MOST = 520;

const SHORTENED = /(?:^|[\s(])(?:\p{Lu}|Dr|Jr|Mr|Mrs|Ms|Sr|St)\.$/u;

function sentencesOf(paragraph: string): string[] {
  const sentences: string[] = [];
  for (const piece of paragraph.split(/(?<=[.!?]["”’)]?)\s+/)) {
    const last = sentences.at(-1);
    if (last !== undefined && SHORTENED.test(last))
      sentences[sentences.length - 1] = `${last} ${piece}`;
    else sentences.push(piece);
  }
  return sentences;
}

export function openingOf(
  biography: string | null,
): { lead: string; rest: string[] } | null {
  const [first, ...rest] = (biography ?? "")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  if (!first) return null;
  if (first.length <= OPENING_MOST) return { lead: first, rest };

  const [opening, ...others] = sentencesOf(first);
  let lead = opening!;
  while (
    others.length > 0 &&
    lead.length + others[0]!.length + 1 <= OPENING_MOST
  )
    lead += ` ${others.shift()}`;
  return {
    lead,
    rest: others.length > 0 ? [others.join(" "), ...rest] : rest,
  };
}

const LEAST_BAR = 0.12;

interface CareerBar {
  height: number;
  key: string;
  mark: number | null;
}

const MARKS_APART = 0.06;

export function careerBars(
  ages: readonly {
    figure: number;
    work: { impact: number; key: string };
  }[],
): CareerBar[] {
  const peak = Math.max(1, ...ages.map(({ work }) => work.impact));
  let marked = -Infinity;
  let decade: number | null = null;
  return ages.map(({ figure, work }, at) => {
    const own = Math.floor(figure / 10) * 10;
    const begins = own !== decade && at - marked >= ages.length * MARKS_APART;
    if (begins) {
      decade = own;
      marked = at;
    }
    return {
      height: Math.max(LEAST_BAR, Math.sqrt(work.impact / peak)),
      key: work.key,
      mark: begins ? figure : null,
    };
  });
}
