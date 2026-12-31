import type { JSX } from "react";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { useBackdropPath } from "@/features/detail/artwork";
import { DetailIntermission } from "./stage";

/** The title's picture, as the room shows it between one page and the next. */
export function TitleProjection({
  artwork,
  backdropPath,
  title,
}: {
  artwork: { kind: Parameters<typeof useBackdropPath>[0]; id: number };
  backdropPath: string | null;
  title: string;
}): JSX.Element {
  const path = useBackdropPath(artwork.kind, artwork.id, backdropPath);

  return (
    <DetailIntermission
      image={tmdbImageUrl("backdrop", path, "original")}
      title={title}
    />
  );
}
