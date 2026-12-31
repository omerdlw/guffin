import { type JSX, use } from "react";
import { cn, DETAIL, MOVIE_HERO, STUDIO } from "@/design/tokens";
import type { DetailMaker } from "@/features/detail/page.model";
import { DetailExpose, DetailPart } from "@/features/detail/theme";
import { tmdbImageUrl, type LogoInk } from "@guffin/shared/lib/tmdb";
import { DockLink } from "@/design/dock/link";

export function DetailMadeBy({
  index,
  ink: asked,
  maker,
}: {
  index: number;
  ink: Promise<LogoInk>;
  maker: DetailMaker;
}): JSX.Element {
  const ink = use(asked);
  const logo = tmdbImageUrl("logo", maker.logoPath, "w300");

  return (
    <DetailPart className={MOVIE_HERO.factCell} index={index} name="row">
      <dt className={MOVIE_HERO.creditLabel}>
        <DetailExpose index={index} part="label" text={maker.label} />
      </dt>
      <dd className={MOVIE_HERO.factValue}>
        <DockLink
          className="-my-3 flex min-h-11 items-center opacity-65 hover:opacity-100"
          href={maker.href}
        >
          {logo ? (
            <img
              alt={maker.name}
              src={logo}
              className={cn(
                STUDIO.creditLogo,
                ink === "dark" && DETAIL.logoLit,
                ink === "plate" && STUDIO.logoPlate,
              )}
            />
          ) : (
            maker.name
          )}
        </DockLink>
      </dd>
    </DetailPart>
  );
}
