import { createContext, type ReactNode, use, useState } from "react";
import { PageDim } from "@/features/detail/house-lights";
import { useWall } from "@/motion/choreography/stage";
import { DetailStageRoot } from "@/features/detail/theme";
import { Intermission } from "@/features/detail/intermission";

interface StageWallSet {
  set: string | null;
  choose: (set: string) => void;
}

const INTERMISSION_TIMING = {
  after: 99.5,
  drift: 38,
  enter: 3.427,
  leave: 1.309,
};

const INTERMISSION_EASE = [0.5, 0.05, 0.1, 1] as const;

const WallSetContext = createContext<StageWallSet>({
  set: null,
  choose: () => {},
});

export const useWallSet = () => use(WallSetContext);

export function DetailStage({
  children,
  light,
  root: Root = DetailStageRoot,
}: {
  root?: typeof DetailStageRoot;
  children: ReactNode;
  light?: string | null;
}) {
  const [set, choose] = useState<string | null>(null);
  const wall = { choose, set };

  return (
    <Root light={light ?? undefined} lightLinger={0}>
      <PageDim />
      <WallSetContext value={wall}>{children}</WallSetContext>
    </Root>
  );
}

export function DetailIntermission({
  image,
  title,
}: {
  image: string | null;
  title: string;
}) {
  const away = (useWall()?.phase ?? "page") !== "page";

  return (
    <Intermission
      {...INTERMISSION_TIMING}
      ease={INTERMISSION_EASE}
      image={image}
      paused={away}
      title={title}
    />
  );
}
