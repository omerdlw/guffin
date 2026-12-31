import { Lightbox } from "@/design/primitives/dialog";
import { DETAIL } from "@/design/tokens";
import { useDimPage } from "./house-lights";
import type { VideoModalData } from "@guffin/shared/features/detail/model";

function Player({ video }: { video: VideoModalData }) {
  useDimPage();
  return (
    <div
      className={`aspect-video ${DETAIL.galleryDialog} overflow-hidden rounded-shell bg-ui-background ring-1 ring-ui-border ring-inset`}
    >
      <iframe
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        className="size-full"
        referrerPolicy="strict-origin-when-cross-origin"
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.key)}?autoplay=1&rel=0`}
        title={video.name}
      />
    </div>
  );
}

export function VideoDialog({
  video,
  onClose,
}: {
  video: VideoModalData | null;
  onClose: () => void;
}) {
  return (
    <Lightbox item={video} label={video?.name} onClose={onClose}>
      {(shown) => <Player video={shown} />}
    </Lightbox>
  );
}
