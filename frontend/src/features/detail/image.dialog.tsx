import { Lightbox } from "@/design/primitives/dialog";
import { DETAIL } from "@/design/tokens";

export type ImageDialogData = {
  alt: string;
  src: string;
};

export function ImageDialog({
  image,
  onClose,
}: {
  image: ImageDialogData | null;
  onClose: () => void;
}) {
  return (
    <Lightbox item={image} label={image?.alt} onClose={onClose}>
      {({ alt, src }) => (
        <img
          alt={alt}
          src={src}
          fetchPriority="high"
          className={`${DETAIL.imageDialog} rounded-shell ring-1 ring-ui-border`}
        />
      )}
    </Lightbox>
  );
}
