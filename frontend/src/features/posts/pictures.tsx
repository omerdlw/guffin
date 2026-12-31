import { type JSX, useState } from "react";
import type { PostPicture } from "@guffin/shared/features/posts/model";
import { Lightbox } from "@/design/primitives/dialog";
import { cn, DETAIL } from "@/design/tokens";

const TALLEST = 4 / 5;

export function Pictures({
  pictures,
}: {
  pictures: readonly PostPicture[];
}): JSX.Element {
  const [shown, setShown] = useState<PostPicture | null>(null);
  const [only] = pictures;
  const alone = pictures.length === 1 && only;

  return (
    <>
      <div
        className={cn(
          "overflow-hidden rounded-ui-md",
          alone ? "w-full" : "grid aspect-3/2 w-full grid-cols-2 gap-1",
        )}
        style={
          alone
            ? {
                aspectRatio: Math.max(TALLEST, only.width / only.height),
                maxWidth: only.width,
              }
            : undefined
        }
      >
        {pictures.map((picture, index) => (
          <button
            aria-label={
              picture.alt
                ? `Open picture: ${picture.alt}`
                : `Open picture ${index + 1} of ${pictures.length}`
            }
            className={cn(
              "block size-full min-h-0 min-w-0 cursor-zoom-in overflow-hidden bg-ui-control",
              pictures.length === 3 && index === 0 && "row-span-2",
            )}
            key={picture.id}
            onClick={() => setShown(picture)}
            type="button"
          >
            <img
              alt={picture.alt}
              className="size-full object-cover"
              decoding="async"
              height={picture.height}
              loading="lazy"
              src={picture.url}
              width={picture.width}
            />
          </button>
        ))}
      </div>
      <Lightbox
        item={shown}
        label={shown?.alt || "Picture"}
        onClose={() => setShown(null)}
      >
        {({ alt, height, url, width }) => (
          <img
            alt={alt}
            className={`${DETAIL.imageDialog} rounded-shell object-contain ring-1 ring-ui-border`}
            height={height}
            src={url}
            width={width}
          />
        )}
      </Lightbox>
    </>
  );
}
