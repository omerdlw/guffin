import { createContext, type ReactNode, use, useEffect, useState } from "react";
import { DetailStage } from "@/features/title/shared/stage";
import { FeatureStageRoot } from "@/features/title/shared/feature";
import { scrollPage } from "@/motion/core/scroll";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";

interface ReelState {
  project: (path: string | null) => void;
  reel: string | null;
}

const ReelContext = createContext<ReelState>({
  project: () => {},
  reel: null,
});

export const useReel = () => use(ReelContext);

export function ReelProvider({ children }: { children: ReactNode }) {
  const [reel, setReel] = useState<string | null>(null);
  const project = (path: string | null) => {
    setReel(path);
    if (!path) return;
    scrollPage(0);
  };

  useEffect(() => {
    if (!reel) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setReel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reel]);

  const value = { project, reel };
  return <ReelContext value={value}>{children}</ReelContext>;
}

export function MovieStage({
  board,
  children,
}: {
  board?: boolean;
  children: ReactNode;
}) {
  const { reel } = useReel();
  const light = reel ? tmdbImageUrl("backdrop", reel, "w300") : undefined;

  return (
    <DetailStage light={light} root={board ? undefined : FeatureStageRoot}>
      {children}
    </DetailStage>
  );
}
