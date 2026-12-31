import { seriesShareImage } from "@/features/title/series/share-image";
import type { Route } from "./+types/series-image";

export const loader = ({ params }: Route.LoaderArgs) =>
  seriesShareImage(params.id);
