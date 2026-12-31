const DRAWABLE = /^[\p{sc=Latin}\p{sc=Cyrillic}\p{sc=Greek}\p{M}\P{L}]*$/u;

export const isDrawable = (text: string): boolean => DRAWABLE.test(text);

export function columnsFor(width: number, cards: number): number {
  const room =
    width < 640
      ? 1
      : width < 1024
        ? 2
        : width < 1360
          ? 3
          : width < 1800
            ? 4
            : 5;
  return Math.max(1, Math.min(room, cards));
}

export const CARDS_MOST = 40;

export const cardsFor = (columns: number): number =>
  columns === 1 ? 10 : columns * 8;

interface ColumnShape {
  drop: number;
  gap: number;
  grow: number;
}

const SHAPES: readonly ColumnShape[] = [
  { drop: 0, gap: 3, grow: 1.08 },
  { drop: 9, gap: 4.5, grow: 0.9 },
  { drop: 2.5, gap: 3.5, grow: 1.16 },
  { drop: 13, gap: 5, grow: 0.86 },
  { drop: 5.5, gap: 3, grow: 1 },
];

const ALONE: ColumnShape = { drop: 0, gap: 3, grow: 1 };

export const shapesFor = (columns: number): readonly ColumnShape[] =>
  columns === 1 ? [ALONE] : SHAPES.slice(0, columns);

const FURNITURE = 170;

const REM_LETTERS = 32;

const FOLD_LETTERS = 450;
const NOTICE_LETTERS = 40;

export const lettersShown = (content: string, hidden: boolean): number =>
  hidden ? NOTICE_LETTERS : Math.min(FOLD_LETTERS, content.length);

export function dealColumns<T>(
  cards: readonly T[],
  shapes: readonly ColumnShape[],
  lettersOf: (card: T) => number,
): T[][] {
  const dealt = shapes.map(({ drop, gap, grow }) => ({
    cards: [] as T[],
    grow,
    room: FURNITURE + gap * REM_LETTERS,
    tall: drop * REM_LETTERS,
  }));
  for (const card of cards) {
    const next = dealt.reduce((low, column) =>
      column.tall < low.tall ? column : low,
    );
    next.cards.push(card);
    next.tall += next.room + lettersOf(card) / next.grow;
  }
  return dealt.map((column) => column.cards);
}
