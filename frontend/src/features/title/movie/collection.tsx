import { type JSX, use, useEffect } from "react";
import { movieHref } from "@guffin/shared/lib/site";
import { cn, MOVIE_HERO } from "@/design/tokens";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { tipProps } from "@/design/primitives/tip";
import { LogoImage, logoMeasure } from "@/features/title/shared/layout";
import { detailPart } from "@/features/detail/theme";
import { useBackdropPath } from "@/features/detail/artwork";
import {
  backdropKey,
  carriedPicture,
  offerPicture,
} from "@/lib/backdrop-store";
import { useRouter } from "@/lib/router";
import { foretell } from "@/motion/choreography/reel";
import type { MoviePage } from "./load";

type Film = NonNullable<Awaited<NonNullable<MoviePage["collection"]>>["next"]>;

const FORETELL_AFTER_MS = 1200;

function useOpening({ id, picture }: Film): void {
  const path = useBackdropPath("movie", id, picture?.path ?? null);
  const { prefetch } = useRouter();
  useEffect(() => {
    if (!path) return;
    const key = backdropKey("movie", id);
    const own = [picture, carriedPicture(key)].find((at) => at?.path === path);
    const withdraw = offerPicture(key, own ?? { palette: null, path });
    const wait = setTimeout(() => {
      void foretell(path);
      prefetch(movieHref(id));
    }, FORETELL_AFTER_MS);
    return () => {
      clearTimeout(wait);
      withdraw();
    };
  }, [id, path, picture, prefetch]);
}

export function CollectionStep({
  collection,
  step,
}: {
  collection: NonNullable<MoviePage["collection"]>;
  step: "next" | "previous";
}): JSX.Element | null {
  const film = use(collection)[step];
  return film ? <FilmStep film={film} key={film.id} step={step} /> : null;
}

function FilmStep({
  film,
  step,
}: {
  film: Film;
  step: "next" | "previous";
}): JSX.Element {
  useOpening(film);
  const back = step === "previous";

  return (
    <div
      {...detailPart("control")}
      className={cn(
        MOVIE_HERO.carouselSide,
        back ? MOVIE_HERO.carouselPrevious : MOVIE_HERO.carouselNext,
      )}
      data-beside={step}
    >
      <DockLink
        {...tipProps(film.title, { kind: "control" })}
        aria-label={`${back ? "Previous" : "Next"} in the collection: ${film.title}`}
        className={MOVIE_HERO.carouselStep}
        href={movieHref(film.id)}
      >
        <Icon
          icon={
            back
              ? "solar:alt-arrow-left-linear"
              : "solar:alt-arrow-right-linear"
          }
          size={28}
        />
      </DockLink>
      {film.logo ? (
        <div
          aria-hidden="true"
          data-beside-peek=""
          className={cn(
            MOVIE_HERO.carouselPeek,
            back
              ? MOVIE_HERO.carouselPeekPrevious
              : MOVIE_HERO.carouselPeekNext,
          )}
          style={logoMeasure(film.logo)}
        >
          <LogoImage
            alt=""
            className={MOVIE_HERO.carouselPeekLogo}
            logo={film.logo}
            priority="low"
          />
        </div>
      ) : null}
    </div>
  );
}
