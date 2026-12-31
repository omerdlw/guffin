import type { JSX } from "react";
import { Button, Image } from "@omerdlw/ui-sdk";
import {
  cn,
  HEADLINE_CLASS,
  HEADLINE_LINE,
  LABEL,
  MOVIE_HERO,
} from "@/design/tokens";
import { HOME } from "./classes";
import { useOpenSignIn } from "@/features/auth/provider";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { formatCompact, formatWhole } from "@guffin/shared/lib/format";
import { titleHref } from "@guffin/shared/lib/site";
import {
  FAN_LIMIT,
  type HomeFeed,
  type HomeTitle,
  WALL_COLUMNS,
  WALL_LIMIT,
} from "@guffin/shared/features/home/model";
import { HomePart, HomeSection, HomeText } from "./theme";
import { GuestOnly, TitlePoster, titleKey } from "./parts";
import { DockLink } from "@/design/dock/link";

type Pulse = HomeFeed["pulse"];

const WALL_FADE = "mask-y-from-80%";
const WALL_COLUMN_CLASS =
  "flex min-w-0 flex-col gap-3 self-center even:translate-y-[-9%] odd:translate-y-[9%]";

function Wall({ films }: { films: HomeTitle[] }): JSX.Element {
  const posters = films
    .filter(
      (film, index) =>
        film.posterPath &&
        films.findIndex(
          (other) => other.id === film.id && other.media === film.media,
        ) === index,
    )
    .slice(0, WALL_LIMIT);
  const columns = Array.from({ length: WALL_COLUMNS }, (_, column) =>
    posters.filter((_, index) => index % WALL_COLUMNS === column),
  );

  return (
    <div
      className={cn(WALL_FADE, HOME.wall, "relative min-w-0 overflow-hidden")}
    >
      <div className="absolute inset-0 grid grid-cols-4 gap-3">
        {columns.map((column, columnIndex) => (
          <ul className={WALL_COLUMN_CLASS} key={columnIndex}>
            {column.map((film) => (
              <HomePart
                as="li"
                className="relative aspect-2/3 w-full shrink-0 overflow-hidden rounded-ui-md bg-ui-overlay"
                index={posters.indexOf(film)}
                key={titleKey(film)}
                name="slice"
              >
                <DockLink
                  aria-label={film.title}
                  className="absolute inset-0 block"
                  data-slot="frame"
                  href={titleHref(film.media, film.id)}
                >
                  <Image
                    alt=""
                    sizes="(min-width: 1024px) 140px, 25vw"
                    src={tmdbImageUrl("poster", film.posterPath, "w342")!}
                    className="absolute inset-0"
                    radius="none"
                  />
                </DockLink>
              </HomePart>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

const FIGURE_FLOOR = 25;

function Figures({ pulse }: { pulse: Pulse }): JSX.Element | null {
  const figures = [
    { label: "Members", value: pulse.members, floor: 1 },
    { label: "Public lists", value: pulse.lists, floor: 1 },
    { label: "Watched this week", value: pulse.events, floor: FIGURE_FLOOR },
    { label: "Reviews this week", value: pulse.reviews, floor: FIGURE_FLOOR },
  ].filter((figure) => figure.value >= figure.floor);
  if (figures.length === 0) return null;

  return (
    <dl className="flex items-stretch divide-x divide-ui-border">
      {figures.map((figure, index) => (
        <HomePart
          className="flex flex-col gap-1 px-5 first:pl-0 sm:px-7"
          index={index}
          key={figure.label}
          name="figure"
        >
          <dt className={`order-last ${MOVIE_HERO.scoreLabel}`}>
            {figure.label}
          </dt>
          <dd className={MOVIE_HERO.scoreValue}>
            {formatCompact(figure.value)}
          </dd>
        </HomePart>
      ))}
    </dl>
  );
}

export function HomeManifesto({
  films,
  pulse,
}: {
  films: HomeTitle[];
  pulse: Pulse;
}): JSX.Element {
  const openSignIn = useOpenSignIn();

  return (
    <GuestOnly>
      <HomeSection
        className={`grid w-full grid-cols-1 items-center gap-x-16 gap-y-12 ${HOME.manifesto}`}
        cue="manifesto"
      >
        <div className="flex min-w-0 flex-col items-start gap-8">
          <HomeText
            as="p"
            className={`${LABEL} text-ui-primary`}
            part="tag"
            text="Films and series, together"
          />
          <h2 className={cn(HEADLINE_LINE, "text-balance text-ui-foreground")}>
            <HomeText
              as="span"
              className="block"
              part="finale"
              text="Everything you’ve watched."
            />
            <HomeText
              as="span"
              className="block text-ui-foreground-muted"
              index={1}
              part="finale"
              text="Everything you’ll watch next."
            />
          </h2>
          <HomeText
            as="p"
            className="max-w-measure-narrow text-ui-lg text-pretty text-ui-foreground-muted sm:text-reading"
            part="pitch"
            text="Keep the films and series you’ve seen, the ones you want to see and what you thought of them, all on one profile. See what your friends are watching and find your next favourite."
          />
          <HomePart
            className="flex flex-wrap items-center gap-x-6 gap-y-4"
            name="cta"
          >
            <Button intent="primary" onClick={openSignIn} size="lg">
              Build your library
              <span className="font-normal opacity-70">· it’s free</span>
            </Button>
          </HomePart>
          <div className="mt-3 w-full border-t border-ui-border pt-8">
            <Figures pulse={pulse} />
          </div>
        </div>
        <Wall films={films} />
      </HomeSection>
    </GuestOnly>
  );
}

export function HomeJoin({
  films,
  members,
}: {
  films: HomeTitle[];
  members: number;
}): JSX.Element {
  const openSignIn = useOpenSignIn();
  const fan = films.filter((film) => film.posterPath).slice(0, FAN_LIMIT);

  return (
    <GuestOnly>
      <HomeSection
        className="flex w-full flex-col items-center text-center"
        cue="join"
      >
        {fan.length === FAN_LIMIT ? (
          <ul className="mb-22 flex items-start justify-center gap-2 sm:gap-3">
            {fan.map((film, index) => (
              <HomePart
                as="li"
                className={HOME.fanPoster}
                index={index}
                key={titleKey(film)}
                name="fan"
              >
                <span className={cn("block", HOME.fanTilt[index])}>
                  <TitlePoster sizes="128px" title={film} />
                </span>
              </HomePart>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-col items-center gap-8">
          <HomeText
            as="p"
            className={`${LABEL} text-ui-primary`}
            part="tag"
            text="Roll credits"
          />
          <HomeText
            as="h2"
            className={HEADLINE_CLASS}
            part="finale"
            text="Start your library tonight"
          />
          <HomeText
            as="p"
            className="max-w-measure-narrow text-ui-lg text-pretty text-ui-foreground-muted sm:text-reading"
            part="pitch"
            text={`${
              members > 0
                ? `Join ${formatWhole(members)} members who keep track of what they watch.`
                : "Keep track of what you watch."
            } It’s free, and your first title takes a minute to add.`}
          />
          <HomePart className="mt-2" name="cta">
            <Button intent="primary" onClick={openSignIn} size="lg">
              Create your account
            </Button>
          </HomePart>
        </div>
      </HomeSection>
    </GuestOnly>
  );
}
