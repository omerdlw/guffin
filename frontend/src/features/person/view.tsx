import { type JSX, Suspense } from "react";
import {
  CHAPTERS_GAP,
  cn,
  CONTAINER_CLASS,
  PAGE_CLASS,
  pageBodyClass,
} from "@/design/tokens";
import { DockClear } from "@/design/dock/control";
import { SeenProvider } from "@/features/log/movie/state";
import {
  getAges,
  getBackdropPath,
  getFilms,
  getGalleryImages,
  getReleased,
  getSeries,
  getSocialLinks,
  getUpcoming,
  getWorks,
  isDirector,
} from "@guffin/shared/features/person/credits";
import {
  getLifeFacts,
  type PersonWork,
} from "@guffin/shared/features/person/model";
import { PersonAges } from "./ages";
import { PersonPageChrome } from "./chrome";
import { PersonCover } from "./cover";
import { PersonFilms } from "./films";
import { PersonLead } from "./lead";
import type { PersonPage } from "./load";
import { openingOf } from "./page.model";
import {
  PersonAwards,
  PersonBackdrop,
  PersonNext,
  PersonSeriesGrid,
  PersonSheet,
} from "./sections";
import { PersonStage } from "./theme";

const LEAST_PORTRAITS = 3;

function careerSpan(
  works: readonly PersonWork[],
  deathday: string | null,
): string | null {
  const first = works[0]?.year ?? null;
  const latest = works.at(-1)?.year ?? null;
  if (first === null || latest === null) return null;
  const last = deathday
    ? Math.min(latest, Number(deathday.slice(0, 4)))
    : latest;
  return last > first ? `${first} – ${last}` : String(first);
}

export function PersonView({
  awards,
  logos,
  palette,
  person,
  seasons,
}: PersonPage): JSX.Element {
  const films = getFilms(person);
  const released = getReleased(films);
  const works = getWorks(person);
  const series = getSeries(person);
  const portraits = getGalleryImages(person);
  const backdrop = getBackdropPath(person);
  const life = getLifeFacts(person);

  return (
    <>
      <PersonPageChrome awards={awards} palette={palette} person={person} />
      <PersonStage>
        <SeenProvider ids={released.map((film) => film.id)}>
          <main className={`overflow-x-clip ${PAGE_CLASS}`} id="main">
            <DockClear extra="2rem" />
            <div className={CONTAINER_CLASS}>
              {backdrop ? (
                <PersonBackdrop fallback={backdrop} person={person} />
              ) : null}
              <div
                className={cn(
                  pageBodyClass(Boolean(backdrop), true),
                  CHAPTERS_GAP,
                )}
              >
                <PersonCover person={person} />
                <PersonLead
                  aliases={person.alsoKnownAs}
                  awards={awards}
                  biography={openingOf(person.biography)}
                  career={careerSpan(works, person.deathday)}
                  life={life}
                  links={getSocialLinks(person.externalIds)}
                  name={person.name}
                />
                <PersonAges ages={getAges(person)} />
                {released.length > 0 ? (
                  <PersonFilms
                    films={released}
                    logos={logos}
                    wide={isDirector(person)}
                  />
                ) : null}
                {series.length > 0 ? (
                  <PersonSeriesGrid seasons={seasons} series={series} />
                ) : null}
                {portraits.length >= LEAST_PORTRAITS ? (
                  <PersonSheet name={person.name} portraits={portraits} />
                ) : null}
                <Suspense fallback={null}>
                  <PersonAwards awards={awards} personId={person.id} />
                </Suspense>
                <PersonNext released={released} upcoming={getUpcoming(films)} />
              </div>
            </div>
          </main>
        </SeenProvider>
      </PersonStage>
    </>
  );
}
