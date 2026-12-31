import { type CSSProperties, type ReactNode, useState } from "react";
import { useNavigationIntent } from "@omerdlw/core/navigation";
import { report } from "@omerdlw/core/utils";
import { cn } from "@/design/tokens/recipe";
import { tmdbFit, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { bezier, clamp } from "@/motion/core/math";
import { readable } from "@/motion/webgl/gl";
import { carrying } from "@/motion/choreography/carry";
import { Projection } from "@/motion/webgl/projection";
import { withTimeout } from "@/lib/http";
import {
  backdropEntries,
  backdropKey,
  type BackdropKind,
} from "@/lib/backdrop-store";
import {
  type BackdropSize,
  PREMIERE_SCRIM,
  SIZES,
  TALL_FOOT,
  TALL_SCRIM,
} from "@/design/tokens/backdrop";
import { SKELETON } from "@/design/primitives/skeleton";

const DEFOCUS_FROM = 160;

const DEFOCUS_TO = 780;

const DEFOCUS = bezier(0.37, 0, 0.63, 1);

const defocusAt = (y: number) =>
  DEFOCUS(clamp((y - DEFOCUS_FROM) / (DEFOCUS_TO - DEFOCUS_FROM), 0, 1));

const CUT = 1.309;

const HALATION = 0.35;

const positionAt = (focus = 0.5) => `${focus * 100}% 20%`;

const TALL_SIZES = "max(100vw, 178svh)";

export function BackdropProjection({
  className,
  cut = CUT,
  focus,
  mask,
  onCut,
  onReady,
  premiere = false,
  settled = false,
  size = "default",
  src,
  still = null,
  upcoming = null,
  wipe = false,
}: {
  className?: string;
  cut?: number;
  focus?: number;
  mask?: CSSProperties;
  onCut?: (src: string) => void;
  onReady?: () => void;
  premiere?: boolean;
  settled?: boolean;
  size?: BackdropSize;
  src: string;
  still?: string | null;
  upcoming?: string | null;
  wipe?: boolean;
}) {
  const tall = size === "tall";
  return (
    <Projection
      className={cn(SIZES[size].className, className)}
      cut={cut}
      defocusAt={defocusAt}
      foot={tall ? TALL_FOOT : undefined}
      halation={HALATION}
      mask={mask ?? SIZES[size].mask}
      onCut={onCut}
      onReady={onReady}
      position={positionAt(focus)}
      premiere={premiere}
      reel={still}
      scrim={tall ? (premiere ? PREMIERE_SCRIM : TALL_SCRIM) : undefined}
      settled={settled}
      sizes={tall ? TALL_SIZES : undefined}
      src={src}
      upcoming={upcoming}
      wipe={wipe}
    />
  );
}

export function Backdrop({
  children,
  focus,
  premiere = false,
  size = "default",
  src,
  still = null,
}: {
  children?: ReactNode;
  focus?: number;
  premiere?: boolean;
  size?: Exclude<BackdropSize, "fill">;
  src: string;
  still?: string | null;
}) {
  const [ready, setReady] = useState(false);
  const [settled] = useState(carrying);

  return (
    <div
      className="relative"
      data-backdrop=""
      data-ready={ready ? "" : undefined}
    >
      <div data-scene-part="backdrop">
        <div className="relative">
          <BackdropProjection
            focus={focus}
            onReady={() => setReady(true)}
            premiere={premiere}
            settled={settled}
            size={size}
            src={src}
            still={still}
          />
        </div>
      </div>
      {children}
    </div>
  );
}

export function BackdropSkeleton({
  size = "default",
}: {
  size?: Exclude<BackdropSize, "fill">;
}) {
  return (
    <div aria-hidden="true" className="relative">
      <div className={SIZES[size].className}>
        <div
          className={cn(SKELETON, "absolute inset-0")}
          style={SIZES[size].mask}
        />
      </div>
    </div>
  );
}

const PRELOAD_PATTERN = /^\/(movie|person)\/([1-9]\d{0,9})$/;

const PRELOAD_LIMIT = 6;

const PRELOAD_DRAFT_WIDTH = 1280;

const preloaded = new Map<string, HTMLImageElement>();

function preload(src: string) {
  if (preloaded.has(src)) return;
  const image = new window.Image();
  image.crossOrigin = "anonymous";
  image.decoding = "async";
  image.src = readable(src);
  void image.decode().catch(() => {});
  preloaded.set(src, image);
  while (preloaded.size > PRELOAD_LIMIT) {
    preloaded.delete(preloaded.keys().next().value as string);
  }
}

async function backdropPathOf(
  kind: BackdropKind,
  id: number,
): Promise<string | null> {
  const chosen = backdropEntries.getSnapshot()[backdropKey(kind, id)]?.backdrop;
  if (chosen) return chosen;
  if (kind === "movie") return null;
  const response = await fetch(`/api/backdrop?kind=${kind}&id=${id}`, {
    signal: withTimeout(),
  });
  if (!response.ok) return null;
  const { path } = (await response.json()) as { path: unknown };
  return typeof path === "string" ? path : null;
}

async function preloadFor(pagePath: string) {
  const match = PRELOAD_PATTERN.exec(pagePath);
  if (!match) return;
  const path = await backdropPathOf(match[1] as BackdropKind, Number(match[2]));
  const src = path ? tmdbImageUrl("backdrop", path, "original") : null;
  if (!src) return;
  preload(tmdbFit("backdrop", src, PRELOAD_DRAFT_WIDTH));
  preload(src);
}

export function BackdropPreloader(): null {
  useNavigationIntent((path) => {
    preloadFor(path).catch((error) => report("BackdropPreloader", error));
  });
  return null;
}
