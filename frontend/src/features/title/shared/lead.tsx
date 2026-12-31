import { type JSX, Suspense } from "react";
import type { LogoInk } from "@guffin/shared/lib/tmdb";
import { MOVIE_HERO } from "@/design/tokens";
import { Read } from "@/motion/effects/read";
import { DetailCredits } from "./layout";
import { DetailMadeBy } from "./maker";
import type { DetailMaker, Fact } from "@/features/detail/page.model";
import { DetailPart } from "@/features/detail/theme";

export function DetailLead({
  facts,
  ink,
  maker,
  overview,
}: {
  facts: readonly Fact[];
  ink: Promise<LogoInk>;
  maker: DetailMaker | null;
  overview: string | null;
}): JSX.Element | null {
  if (!overview && !maker && facts.length === 0) return null;

  return (
    <div className={MOVIE_HERO.lead}>
      {overview ? (
        <DetailPart as="p" className={MOVIE_HERO.synopsis} hero name="overview">
          <Read text={overview} />
        </DetailPart>
      ) : null}
      <DetailCredits facts={facts}>
        {maker ? (
          <Suspense fallback={null}>
            <DetailMadeBy index={facts.length} ink={ink} maker={maker} />
          </Suspense>
        ) : null}
      </DetailCredits>
    </div>
  );
}
