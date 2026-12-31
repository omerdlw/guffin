import type { movieActions as remote } from "@guffin/backend/features/log";
import { actions } from "@/lib/actions";

export const {
  deleteDiaryEntryAction,
  getLibraryMarksAction,
  removeMovieLogAction,
  saveMovieLogAction,
  setMovieLibraryAction,
} = actions<typeof remote>("log/movie");
