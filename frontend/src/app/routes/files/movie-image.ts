import { movieShareImage } from "@/features/title/movie/share-image";
import type { Route } from "./+types/movie-image";

export const loader = ({ params }: Route.LoaderArgs) =>
  movieShareImage(params.id);
