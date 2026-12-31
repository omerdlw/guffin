import { type JSX, Suspense, use } from "react";
import { MOVIE_HERO } from "@/design/tokens";
import { Figure } from "@/motion/choreography/stage";
import { DetailPart } from "@/features/detail/theme";
import type { OutsideRating, TomatoTier } from "@/server/services";
import { Icon, LOGO } from "@/design/primitives/icon";

interface Mark {
  src: string;
  width: number;
  height: number;
  className: string;
}

interface Source {
  label: string;
  mark?: Mark;
}

const round = (src: string): Mark => ({
  className: MOVIE_HERO.scoreMarkRound,
  height: 24,
  src,
  width: 24,
});

const TOMATO: Record<TomatoTier, Mark> = {
  certified: {
    className: MOVIE_HERO.scoreMarkCertified,
    height: 28,
    src: "/brands/tomatoes-certified.svg",
    width: 28,
  },
  fresh: round("/brands/tomatoes-fresh.svg"),
  rotten: round("/brands/tomatoes-rotten.svg"),
};

const TMDB: Source = {
  label: "TMDB",
  mark: {
    className: MOVIE_HERO.scoreMarkWord,
    height: 12,
    src: "/brands/tmdb.svg",
    width: 92,
  },
};

const branded = (
  label: string,
  src: string,
  width: number,
  height: number,
  className: string,
): Source => ({ label, mark: { className, height, src, width } });

const IMDB = branded(
  "IMDb",
  "/brands/imdb.svg",
  40,
  20,
  MOVIE_HERO.scoreMarkBadge,
);

const LETTERBOXD = branded(
  "Letterboxd",
  "/brands/letterboxd.svg",
  38,
  14,
  MOVIE_HERO.scoreMarkDots,
);

const OUTSIDE: Record<Exclude<OutsideRating["source"], "tomatoes">, Source> = {
  imdb: IMDB,
  letterboxd: LETTERBOXD,
  metacritic: { label: "Metacritic", mark: round("/brands/metacritic.svg") },
  trakt: { label: "Trakt", mark: round("/brands/trakt.svg") },
};

const TOMATO_VERDICT: Record<TomatoTier, string> = {
  certified: "Certified Fresh",
  fresh: "Fresh",
  rotten: "Rotten",
};

function outsideSource(rating: OutsideRating): Source {
  if (rating.source !== "tomatoes") return OUTSIDE[rating.source];
  const tier = (rating.tier as TomatoTier | undefined) ?? "fresh";
  return {
    label: `Rotten Tomatoes, ${TOMATO_VERDICT[tier]}`,
    mark: TOMATO[tier],
  };
}

function Score({
  index,
  source,
  value,
}: {
  index: number;
  source: Source;
  value: string;
}): JSX.Element {
  return (
    <DetailPart as="li" className={MOVIE_HERO.score} index={index} name="score">
      <span className={MOVIE_HERO.scoreSource} title={source.label}>
        {source.mark ? (
          <img
            alt={source.label}
            height={source.mark.height}
            src={source.mark.src}
            width={source.mark.width}
            className={source.mark.className}
          />
        ) : (
          <>
            <Icon className={MOVIE_HERO.scoreMarkGuffin} svg={LOGO} />
            <span className="sr-only">{source.label}</span>
          </>
        )}
      </span>
      <Figure className={MOVIE_HERO.scoreFigure} text={value} />
    </DetailPart>
  );
}

function RatingsList({ guffin, outside, tmdb }: RatingsProps): JSX.Element {
  const own =
    guffin?.average && guffin.rated > 0 ? guffin.average.toFixed(1) : null;
  const tmdbScore =
    tmdb.average && (tmdb.votes ?? 0) > 0 ? tmdb.average.toFixed(1) : null;
  const scores: { key: string; source: Source; value: string }[] = [
    ...(own
      ? [{ key: "guffin", source: { label: "Guffin" }, value: own }]
      : []),
    ...use(outside).map((rating) => ({
      key: rating.source,
      source: outsideSource(rating),
      value: rating.value,
    })),
    ...(tmdbScore ? [{ key: "tmdb", source: TMDB, value: tmdbScore }] : []),
  ];

  return (
    <ul aria-label="Ratings" className={MOVIE_HERO.scores}>
      {scores.map((score, index) => (
        <Score
          index={index}
          key={score.key}
          source={score.source}
          value={score.value}
        />
      ))}
    </ul>
  );
}

interface RatingsProps {
  guffin: { average: number | null; rated: number } | null;
  outside: Promise<readonly OutsideRating[]>;
  tmdb: { average: number | null; votes: number | null };
}

export function DetailRatings(props: RatingsProps): JSX.Element {
  return (
    <Suspense
      fallback={<div aria-hidden="true" className={MOVIE_HERO.scoresGhost} />}
    >
      <RatingsList {...props} />
    </Suspense>
  );
}
