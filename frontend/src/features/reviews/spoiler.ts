import { useStore } from "@omerdlw/core/hooks";
import { createStore } from "@omerdlw/core/utils";

const NONE: ReadonlySet<string> = new Set();

const revealed = createStore<ReadonlySet<string>>(NONE, { server: NONE });

export function useSpoiler(
  id: string,
  isSpoiler: boolean,
): { hidden: boolean; reveal: () => void } {
  const shown = useStore(revealed);
  return {
    hidden: isSpoiler && !shown.has(id),
    reveal: () => revealed.publish((current) => new Set(current).add(id)),
  };
}
