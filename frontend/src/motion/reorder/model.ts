interface Row {
  height: number;
  top: number;
}

const EDGE = 40;
const FASTEST = 12;

const middle = ({ height, top }: Row) => top + height / 2;

/** The place of the row at `from`, moved `offset` pixels from where it lies. */
export function slotFor(
  rows: readonly Row[],
  from: number,
  offset: number,
): number {
  const held = middle(rows[from]) + offset;
  return rows.filter((row, index) => index !== from && middle(row) < held)
    .length;
}

/** Pixels to scroll this frame while the pointer is near or past an edge. */
export function edgeScroll(
  pointer: number,
  top: number,
  bottom: number,
): number {
  const near = (distance: number) =>
    (Math.min(Math.max(EDGE - distance, 0), EDGE) / EDGE) * FASTEST;
  return near(bottom - pointer) - near(pointer - top);
}
