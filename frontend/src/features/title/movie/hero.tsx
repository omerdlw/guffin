import { useState } from "react";
import {
  ImageDialog,
  type ImageDialogData,
} from "@/features/detail/image.dialog";
import { Button } from "@omerdlw/ui-sdk";
import { cn, LABEL, CONTROL } from "@/design/tokens";
import { TitleProjection } from "@/features/title/shared/projection";
import { DetailCount } from "@/features/detail/theme";
import { type MovieDetails, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import {
  formatMoney,
  type MovieArtwork,
} from "@guffin/shared/features/movie/model";
import { useReel } from "./reel";
import { useBackdropPath } from "@/features/detail/artwork";
import { backdropKey, carriedPicture } from "@/lib/backdrop-store";
import { Icon } from "@/design/primitives/icon";
import { Backdrop } from "@/design/primitives/backdrop";
import { tipProps } from "@/design/primitives/tip";

const REEL_IMAGE_SIZE = "original";

const formatMoneyOrZero = (amount: number) => formatMoney(amount) ?? "$0";

function Slate({ title }: { title: string }) {
  const { project, reel } = useReel();
  const [image, setImage] = useState<ImageDialogData | null>(null);
  if (!reel) return null;
  return (
    <>
      <div
        className={cn(
          "absolute top-6 right-4 z-20 flex items-center gap-1 p-1 sm:right-6 lg:right-8",
          CONTROL,
        )}
      >
        <span className={cn("px-3 text-ui-foreground-muted", LABEL)}>
          Still
        </span>
        <Button
          {...tipProps("View this still", { kind: "control" })}
          aria-label="View this still"
          icon
          intent="ghost"
          size="sm"
          onClick={() => {
            const src = tmdbImageUrl("backdrop", reel, "original");
            if (!src) return;
            setImage({ alt: `Still of ${title}`, src });
          }}
          type="button"
        >
          <Icon icon="solar:maximize-square-minimalistic-linear" size={16} />
        </Button>
        <Button intent="ghost" onClick={() => project(null)} size="sm">
          Back to the film
        </Button>
      </div>
      <ImageDialog image={image} onClose={() => setImage(null)} />
    </>
  );
}

export function MovieBackdropHero({
  focus,
  movie,
  tall = true,
}: {
  focus: number;
  movie: MovieArtwork;
  tall?: boolean;
}) {
  const path = useBackdropPath("movie", movie.id, movie.backdropPath);
  const { reel } = useReel();
  const image = tmdbImageUrl("backdrop", path, "original");
  const still = reel ? tmdbImageUrl("backdrop", reel, REEL_IMAGE_SIZE) : null;
  if (!image) return null;
  const carried = carriedPicture(backdropKey("movie", movie.id));
  const look =
    path === movie.backdropPath
      ? focus
      : path === carried?.path
        ? carried.focus
        : undefined;

  return (
    <Backdrop
      focus={look}
      premiere
      size={tall ? "tall" : "short"}
      src={image}
      still={still}
    >
      <Slate title={movie.title} />
    </Backdrop>
  );
}

export function MovieProjection({
  movie,
}: {
  movie: Pick<MovieDetails, "backdropPath" | "id" | "title">;
}) {
  return (
    <TitleProjection
      artwork={{ kind: "movie", id: movie.id }}
      backdropPath={movie.backdropPath}
      title={movie.title}
    />
  );
}

export function MoneyCount({ index, value }: { index: number; value: number }) {
  return (
    <DetailCount
      format={formatMoneyOrZero}
      index={index}
      part="value"
      value={value}
    />
  );
}
