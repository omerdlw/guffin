import type { reads as remote } from "@guffin/backend/features/movie";
import { reads } from "@/server/backend.server";

export const { getCollection, getFilmStats, getMovieNeighbours } =
  reads<typeof remote>("movie");
