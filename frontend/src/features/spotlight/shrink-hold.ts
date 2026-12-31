export const EMPTY_SHRINK_MS = 600;

export const SHRINK_MS = 120;

export function createShrinkHold(keep: (height: number) => void) {
  let held = 0;
  let wanted = 0;
  let delay = EMPTY_SHRINK_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const settle = () => {
    stop();
    if (held === wanted) return;
    held = wanted;
    keep(held);
  };
  const start = () => {
    stop();
    timer = setTimeout(settle, delay);
  };

  return {
    measure(height: number, isEmpty: boolean) {
      const next = isEmpty ? EMPTY_SHRINK_MS : SHRINK_MS;
      const isChanged = height !== wanted || next !== delay;
      wanted = height;
      delay = next;
      if (height >= held) settle();
      else if (timer === null || isChanged) start();
    },
    stop,
    wait() {
      if (timer !== null) start();
    },
  };
}
