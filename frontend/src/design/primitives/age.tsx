import { useStore } from "@omerdlw/core/hooks";
import { createStore } from "@omerdlw/core/utils";
import { formatCompactAge } from "@guffin/shared/features/account/model";
import { formatShortDate } from "@guffin/shared/lib/format";

const clock = createStore<number | null>(() => Date.now(), {
  server: null,
  watch: (store) => {
    store.publish(Date.now());
    const timer = window.setInterval(() => store.publish(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  },
});

export const useNow = (): number | null => useStore(clock);

export function Age({ value }: { value: string }): string {
  const now = useNow();
  return now === null ? formatShortDate(value) : formatCompactAge(value, now);
}
