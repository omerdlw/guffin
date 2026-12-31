import { useStore } from "@omerdlw/core/hooks";
import { createStore } from "@omerdlw/core/utils";
import { useAuth } from "@/features/auth/provider";
import { requestJson } from "@/lib/http";

const FRESH_MS = 5000;

export function createLogCache<Log>(endpoint: string) {
  const store = createStore<ReadonlyMap<string, { at: number; log: Log }>>(
    new Map(),
  );

  return {
    store,
    fetch: async (id: number): Promise<Log> => {
      const { log } = await requestJson<{ log: Log }>(`${endpoint}?id=${id}`, {
        notifyOnError: false,
      });
      return log;
    },
    keep: (key: string, log: Log) =>
      store.publish((current) =>
        new Map(current).set(key, { at: Date.now(), log }),
      ),
    isFresh: (key: string): boolean => {
      const entry = store.getSnapshot().get(key);
      return entry !== undefined && Date.now() - entry.at < FRESH_MS;
    },
  };
}

export function useLogKey(id: number): string | null {
  const auth = useAuth();
  const userId = auth.isAuthenticated ? (auth.user?.id ?? null) : null;
  return userId ? `${userId}:${id}` : null;
}

export function useCachedLog<Log>(
  cache: ReturnType<typeof createLogCache<Log>>,
  key: string | null,
) {
  return useStore(cache.store, (entries) =>
    key ? entries.get(key) : undefined,
  );
}
