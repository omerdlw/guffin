import { type ActionResult, RATE_LIMITED } from "@guffin/shared/lib/result";
import {
  EMPTY_COUNTS,
  IMPORT_BATCH,
  type ImportBatchResult,
  type ImportCounts,
  type LetterboxdFilm,
} from "@guffin/shared/features/letterboxd/model";

const RETRY_WAIT_MS = 15_000;
const RETRIES = 3;

export interface ImportProgress {
  counts: ImportCounts;
  done: number;
  missing: readonly string[];
}

export const NOTHING_IMPORTED: ImportProgress = {
  counts: EMPTY_COUNTS,
  done: 0,
  missing: [],
};

interface ImportOptions {
  onProgress: (progress: ImportProgress) => void;
  send: (films: LetterboxdFilm[]) => Promise<ActionResult<ImportBatchResult>>;
  signal: AbortSignal;
  wait: (ms: number, signal: AbortSignal) => Promise<void>;
}

async function sendBatch(
  films: LetterboxdFilm[],
  { send, signal, wait }: ImportOptions,
): Promise<ImportBatchResult | null> {
  for (let attempt = 0; !signal.aborted; attempt++) {
    const result = await send(films);
    if (result.success) return result;
    if (result.error !== RATE_LIMITED || attempt === RETRIES)
      throw new Error(result.error);
    await wait(RETRY_WAIT_MS, signal);
  }
  return null;
}

function addCounts(left: ImportCounts, right: ImportCounts): ImportCounts {
  return {
    diary: left.diary + right.diary,
    liked: left.liked + right.liked,
    reviews: left.reviews + right.reviews,
    watched: left.watched + right.watched,
    watchlist: left.watchlist + right.watchlist,
  };
}

export async function importFilms(
  films: readonly LetterboxdFilm[],
  from: ImportProgress,
  options: ImportOptions,
): Promise<ImportProgress> {
  let progress = from;
  while (progress.done < films.length && !options.signal.aborted) {
    const batch = films.slice(progress.done, progress.done + IMPORT_BATCH);
    const result = await sendBatch(batch, options);
    if (!result) break;
    progress = {
      counts: addCounts(progress.counts, result.counts),
      done: progress.done + batch.length,
      missing: [...progress.missing, ...result.missing],
    };
    options.onProgress(progress);
  }
  return progress;
}
