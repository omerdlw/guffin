import { useCardDeparture } from "@/features/account/ahead";
import { useTask } from "@/lib/feedback";
import { type JSX, type ReactNode, useState } from "react";
import { useDockActionClass } from "@omerdlw/core/dock";
import { usePage } from "@omerdlw/core/kernel";
import {
  cn,
  DETAIL,
  FILM_CONTAINER_CLASS,
  personNameClass,
  LABEL,
  PAGE_CLASS,
  pageBodyClass,
  STUDIO,
  VIEW_CLASS,
} from "@/design/tokens";
import { COMPANY_HERO } from "./classes";
import { SeenMark, SeenProvider, useSeen } from "@/features/log/movie/state";
import { SeriesPosterLink } from "@/features/title/series/poster";
import {
  type CompanyDetails,
  type LogoInk,
  tmdbImageUrl,
} from "@guffin/shared/lib/tmdb";
import { formatCompact, pluralize } from "@guffin/shared/lib/format";
import { Button, Image, Segmented } from "@omerdlw/ui-sdk";
import { uniqueBy } from "@guffin/shared/lib/array";
import { getCompanyFilmsAction } from "./actions";
import {
  COMPANY_DEFAULT_SORT,
  COMPANY_ICON,
  COMPANY_SORTS,
  type CompanyFilm,
  type CompanyPage,
  type CompanyScope,
  type CompanyShelf,
  type CompanyShelves,
  type CompanySort,
  SCOPE_NOUNS,
} from "@guffin/shared/features/company/model";
import {
  CompanyHeader,
  CompanyPart,
  CompanySection,
  CompanyStage,
} from "./theme";
import { ActionIcon, ActionLabel } from "@/design/dock/action";
import { DockAction } from "@/design/dock/surface";
import { DockClear } from "@/design/dock/control";
import { Backdrop } from "@/design/primitives/backdrop";
import { MoviePosterLink } from "@/design/primitives/media-card";
import { EmptyLine } from "@/design/primitives/empty-line";
import { Rail } from "@/design/primitives/rail";
import { segment } from "@/design/primitives/segment";

const keyOf = (film: CompanyFilm) => `${film.kind ?? "movie"}-${film.id}`;

const isFilm = (film: CompanyFilm) => film.kind !== "series";

function describeCompany(
  company: Pick<CompanyDetails, "headquarters" | "originCountry">,
  counts: { films: number; series: number },
): string {
  return [
    counts.films > 0 ? pluralize(counts.films, "film") : null,
    counts.series > 0 ? pluralize(counts.series, "series", "series") : null,
    company.headquarters ?? company.originCountry,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Stat({
  index,
  label,
  value,
}: {
  index: number;
  label: string;
  value: ReactNode;
}) {
  return (
    <CompanyPart
      as="li"
      className={COMPANY_HERO.stat}
      index={index}
      name="stat"
    >
      <span className={COMPANY_HERO.statValue}>{value}</span>
      <span className={COMPANY_HERO.statLabel}>{label}</span>
    </CompanyPart>
  );
}

function SeenStat({ index }: { index: number }) {
  const { known, watched } = useSeen();
  if (!known || watched.size === 0) return null;
  return (
    <Stat
      index={index}
      label="Seen"
      value={
        <>
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-watched"
          />
          {watched.size}
        </>
      }
    />
  );
}

const inkClass = (ink: LogoInk) =>
  cn(ink === "dark" && DETAIL.logoLit, ink === "plate" && STUDIO.logoPlate);

function CompanyHero({
  company,
  films,
  ink,
  since,
  series,
}: {
  company: CompanyDetails;
  films: number;
  ink: LogoInk;
  series: number;
  since: number | null;
}) {
  const logo = tmdbImageUrl("logo", company.logoPath, "w500");
  const crisp = tmdbImageUrl("logo", company.logoPath, "original");
  const place = company.headquarters ?? company.originCountry;

  return (
    <header className={COMPANY_HERO.head} data-hero="">
      {logo ? (
        <CompanyPart name="logo">
          <img
            alt={company.name}
            src={logo}
            srcSet={crisp ? `${logo} 1x, ${crisp} 2x` : undefined}
            fetchPriority="high"
            className={cn(COMPANY_HERO.logo, inkClass(ink))}
          />
        </CompanyPart>
      ) : null}

      <CompanyPart
        as="h1"
        className={
          logo
            ? COMPANY_HERO.name
            : cn(
                personNameClass(company.name),
                "text-center text-ui-foreground",
              )
        }
        name="name"
      >
        {company.name}
      </CompanyPart>

      {place || company.parent ? (
        <CompanyPart as="ul" className={COMPANY_HERO.facts} name="facts">
          {place ? <li className={COMPANY_HERO.fact}>{place}</li> : null}
          {company.parent ? (
            <li className={COMPANY_HERO.fact}>
              <span>
                Part of{" "}
                <span className={COMPANY_HERO.parent}>
                  {company.parent.name}
                </span>
              </span>
            </li>
          ) : null}
        </CompanyPart>
      ) : null}

      <ul aria-label="Catalogue" className={COMPANY_HERO.stats}>
        {films > 0 ? (
          <Stat
            index={0}
            label={films === 1 ? "Film" : "Films"}
            value={formatCompact(films)}
          />
        ) : null}
        {series > 0 ? (
          <Stat index={1} label="Series" value={formatCompact(series)} />
        ) : null}
        {since !== null ? (
          <Stat index={2} label="Since" value={String(since)} />
        ) : null}
        <SeenStat index={3} />
      </ul>
    </header>
  );
}

function CompanyHeading({
  aside,
  title,
}: {
  aside?: ReactNode;
  title: string;
}) {
  return <CompanyHeader actions={aside} part="header" title={title} />;
}

function FilmPoster({ film, sizes }: { film: CompanyFilm; sizes: string }) {
  if (film.kind === "series") {
    return (
      <SeriesPosterLink
        seasons={film.seasons}
        series={{
          id: film.id,
          posterPath: film.posterPath,
          title: film.title,
          year: film.releaseYear,
        }}
        sizes={sizes}
      />
    );
  }
  return (
    <MoviePosterLink
      movie={{
        id: film.id,
        posterPath: film.posterPath,
        title: film.title,
        year: film.releaseYear,
      }}
      overlay={<SeenMark id={film.id} />}
      sizes={sizes}
    />
  );
}

function ShelfRow({ shelf }: { shelf: CompanyShelf }) {
  const { known, watched } = useSeen();
  const seen = known
    ? shelf.films.reduce(
        (n, film) => n + Number(isFilm(film) && watched.has(film.id)),
        0,
      )
    : 0;

  return (
    <CompanySection className="flex w-full flex-col" cue="shelf">
      <CompanyHeading
        aside={
          seen > 0 ? (
            <span className={cn(LABEL, "text-watched")}>{seen} seen</span>
          ) : undefined
        }
        title={shelf.title}
      />
      <Rail label={shelf.title} part="slide">
        {shelf.films.map((film) => (
          <FilmPoster
            film={film}
            key={keyOf(film)}
            sizes="(min-width: 768px) 22vw, 30vw"
          />
        ))}
      </Rail>
    </CompanySection>
  );
}

function FilmGrid({ films }: { films: readonly CompanyFilm[] }) {
  return (
    <ul className={COMPANY_HERO.grid}>
      {films.map((film, index) => (
        <CompanyPart as="li" index={index} key={keyOf(film)} name="film">
          <FilmPoster
            film={film}
            sizes="(min-width: 1024px) 160px, (min-width: 640px) 22vw, 30vw"
          />
        </CompanyPart>
      ))}
    </ul>
  );
}

type Catalogue = ReturnType<typeof useCatalogue>;

function useCatalogue(
  company: number,
  initial: CompanyPage,
  first: CompanyScope,
) {
  const [sort, setSort] = useState<CompanySort>(COMPANY_DEFAULT_SORT);
  const [scope, setScope] = useState<CompanyScope>(first);
  const [shelf, setShelf] = useState(initial);
  const films = uniqueBy(shelf.films, keyOf);
  const {
    busy,
    pending: loading,
    run,
  } = useTask({
    fallback: "Couldn't load these movies. Please try again",
    name: "Company films",
  });

  const load = async (
    page: number,
    nextSort: CompanySort,
    nextScope: CompanyScope,
  ) => {
    const more = page > 1;
    const result = await run(
      () => getCompanyFilmsAction(company, page, nextSort, nextScope),
      { key: more ? "more" : "sort" },
    );
    if (!result) return;
    setShelf((current) =>
      more
        ? {
            ...result.films,
            films: [...current.films, ...result.films.films],
          }
        : result.films,
    );
  };

  const [inView, setInView] = useState(false);
  const watch = (node: HTMLElement | null) => {
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) =>
      setInView(Boolean(entry?.isIntersecting)),
    );
    observer.observe(node);
    return () => observer.disconnect();
  };

  const hasMore = shelf.page < shelf.totalPages;
  const loadMore = () => {
    if (loading || !hasMore) return;
    void load(shelf.page + 1, sort, scope);
  };

  const chooseSort = (next: CompanySort) => {
    if (loading || next === sort) return;
    setSort(next);
    void load(1, next, scope);
  };

  const chooseScope = (next: CompanyScope) => {
    if (loading || next === scope) return;
    setScope(next);
    void load(1, sort, next);
  };

  return {
    chooseScope,
    chooseSort,
    films,
    hasMore,
    inView,
    loading,
    loadingMore: busy("more"),
    loadMore,
    scope,
    sort,
    watch,
  };
}

function MoreFilmsAction({
  loading,
  noun,
  onClick,
}: {
  loading: boolean;
  noun: string;
  onClick: () => void;
}): JSX.Element {
  const actionClass = useDockActionClass();
  return (
    <DockAction>
      <Button
        className={actionClass({ className: "w-full" })}
        loading={loading}
        onClick={onClick}
        type="button"
      >
        <ActionIcon icon="solar:add-circle-bold" />
        <ActionLabel>{`More ${noun}`}</ActionLabel>
      </Button>
    </DockAction>
  );
}

const SCOPE_LABELS: Record<CompanyScope, string> = {
  films: "Films",
  network: "Series",
  series: "Series",
};

function CatalogueSection({
  catalogue,
  scopes,
}: {
  catalogue: Catalogue;
  scopes: readonly CompanyScope[];
}) {
  const { chooseScope, chooseSort, films, loading, scope, sort, watch } =
    catalogue;
  const noun = SCOPE_NOUNS[scope];
  return (
    <CompanySection className="flex w-full flex-col" cue="catalogue">
      <CompanyHeading
        aside={
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            {scopes.length > 1 ? (
              <Segmented
                size="sm"
                aria-label="Kind of titles"
                items={scopes
                  .map((key) => ({
                    disabled: loading,
                    key,
                    label: SCOPE_LABELS[key],
                  }))
                  .map(segment)}
                onChange={chooseScope}
                value={scope}
              />
            ) : null}
            <Segmented
              size="sm"
              aria-label={`Order of ${noun.many.toLowerCase()}`}
              items={COMPANY_SORTS.map((option) => ({
                disabled: loading,
                key: option.key,
                label: option.label,
              })).map(segment)}
              onChange={chooseSort}
              value={sort}
            />
          </div>
        }
        title={noun.title}
      />
      <div ref={watch}>
        {films.length > 0 ? (
          <FilmGrid films={films} />
        ) : (
          <EmptyLine>
            No {noun.many.toLowerCase()} from this{" "}
            {scope === "network" ? "network" : "company"} yet.
          </EmptyLine>
        )}
      </div>
    </CompanySection>
  );
}

export function CompanyView({
  company,
  ink,
  kind = "company",
  opening,
}: {
  company: CompanyDetails;
  ink: LogoInk;
  kind?: "company" | "network";
  opening: CompanyShelves;
}): JSX.Element {
  const departure = useCardDeparture();
  const {
    backdrop,
    catalogue: initial,
    scopes,
    seriesTotal,
    shelves,
    since,
  } = opening;
  const first = scopes[0] ?? "films";
  const filmTotal = first === "films" ? initial.totalResults : 0;
  const catalogue = useCatalogue(company.id, initial, first);
  const { films, hasMore, inView, loadingMore, loadMore, scope } = catalogue;
  const ids = [
    ...new Set(
      [...shelves.flatMap((row) => row.films), ...films]
        .filter(isFilm)
        .map((film) => film.id),
    ),
  ];
  const noun = SCOPE_NOUNS[scope].many.toLowerCase();
  const action =
    hasMore && inView ? (
      <MoreFilmsAction loading={loadingMore} noun={noun} onClick={loadMore} />
    ) : undefined;
  const still = tmdbImageUrl("backdrop", backdrop, "original");
  const mark = tmdbImageUrl("logo", company.logoPath, "w185");

  usePage({
    title: company.name,
    dock: {
      action,
      description:
        describeCompany(company, { films: filmTotal, series: seriesTotal }) ||
        (kind === "network" ? "Network" : "Production company"),
      icon: mark ? (
        <Image
          alt=""
          fit="contain"
          src={mark}
          className="size-12 p-2"
          look={{ picture: inkClass(ink) }}
          radius="none"
        />
      ) : (
        COMPANY_ICON
      ),
      name: `${kind}-${company.id}`,
      targetPath: departure,
    },
  });

  return (
    <CompanyStage>
      <SeenProvider ids={ids}>
        <main className={`overflow-x-clip ${PAGE_CLASS}`} id="main">
          <DockClear extra="2rem" />
          <div className={FILM_CONTAINER_CLASS}>
            {still ? <Backdrop size="tall" src={still} /> : null}
            <div className={pageBodyClass(Boolean(still), true)}>
              <CompanyHero
                company={company}
                films={filmTotal}
                ink={ink}
                series={seriesTotal}
                since={since}
              />
              {company.description ? (
                <CompanyPart
                  as="p"
                  className={COMPANY_HERO.intro}
                  hero
                  name="intro"
                >
                  {company.description}
                </CompanyPart>
              ) : null}
              <div className={VIEW_CLASS}>
                {shelves.map((shelf) => (
                  <ShelfRow key={shelf.key} shelf={shelf} />
                ))}
                <CatalogueSection catalogue={catalogue} scopes={scopes} />
              </div>
            </div>
          </div>
        </main>
      </SeenProvider>
    </CompanyStage>
  );
}
