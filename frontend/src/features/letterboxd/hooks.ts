import { useEffect } from "react";
import { useRouter } from "@/lib/router";
import { type DockOperationLabels, useDockActions } from "@omerdlw/core/dock";
import { useStore } from "@omerdlw/core/hooks";
import { createStore } from "@omerdlw/core/utils";
import { useAuth } from "@/features/auth/provider";
import { importLetterboxdAction } from "./actions";
import { importFilms, type ImportProgress, NOTHING_IMPORTED } from "./import";
import type { LetterboxdFilm } from "@guffin/shared/features/letterboxd/model";

const IMPORT_ID = "letterboxd-import";

const IMPORT_TITLE = "Importing from Letterboxd";

type ImportStatus = "done" | "importing" | "stopped";

export interface ImportRun {
  owner: string;
  progress: ImportProgress;
  status: ImportStatus;
  total: number;
}

const current = createStore<ImportRun | null>(null, { server: null });

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const end = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", end);
      resolve();
    };
    const timer = setTimeout(end, ms);
    signal.addEventListener("abort", end);
  });
}

export function useLetterboxdImport() {
  const router = useRouter();
  const auth = useAuth();
  const { operations } = useDockActions();
  const run = useStore(current);
  const owner = auth.user?.id ?? null;

  const start = (films: readonly LetterboxdFilm[]) => {
    if (!owner || current.getSnapshot()?.status === "importing") return;
    const total = films.length;
    let latest: ImportRun = {
      owner,
      progress: NOTHING_IMPORTED,
      status: "importing",
      total,
    };
    current.publish(latest);
    const show = (patch: Partial<ImportRun>) => {
      const isShown = current.getSnapshot() === latest;
      latest = { ...latest, ...patch };
      if (isShown) current.publish(latest);
    };
    const labels: Partial<DockOperationLabels> = {
      failed: "The import stopped",
    };

    void operations.run(
      {
        icon: "solar:folder-open-bold",
        id: IMPORT_ID,
        label: IMPORT_TITLE,
        labels,
        progress: 0,
      },
      async ({ signal, update }) => {
        const tell = (progress: ImportProgress) => {
          show({ progress });
          update({
            description: `${progress.done} of ${total} films`,
            progress: progress.done / total,
          });
        };
        show({ status: "importing" });
        tell(latest.progress);
        try {
          const { done, missing } = await importFilms(films, latest.progress, {
            onProgress: tell,
            send: importLetterboxdAction,
            signal,
            wait: pause,
          });
          show({ status: done === total ? "done" : "stopped" });
          update({
            labels: {
              ...labels,
              done: `Matched ${total - missing.length} of ${total} films`,
            },
          });
        } catch (error) {
          show({ status: "stopped" });
          throw error;
        } finally {
          router.refresh();
        }
      },
    );
  };

  return { run: run?.owner === owner ? run : null, start };
}

export function LetterboxdImportGuard(): null {
  const auth = useAuth();
  const { operations } = useDockActions();
  const run = useStore(current);
  const isOthers =
    run !== null && auth.isReady && !auth.error && auth.user?.id !== run.owner;

  useEffect(() => {
    if (!isOthers) return;
    operations.cancel(IMPORT_ID);
    operations.clear(IMPORT_ID);
    current.publish(null);
  }, [isOthers, operations]);

  return null;
}
