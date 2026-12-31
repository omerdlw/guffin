import {
  getBackdropPath,
  getFilms,
  getReleased,
  getSeries,
  isDirector,
  personSwatch,
  rankFilms,
} from "@guffin/shared/features/person/credits";
import { describePerson } from "@guffin/shared/features/person/model";
import { SITE } from "@guffin/shared/lib/site";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { dataOf, dataOrNull } from "@/lib/errors";
import { shareHead } from "@/lib/head";
import {
  getAmbientPalette,
  getFilmLogos,
  getPersonAwards,
  getSeasonCounts,
} from "@/server/services";
import { getPersonDetails } from "./queries";

export async function loadPerson(id: number) {
  const person = dataOf(await getPersonDetails(id), `Person ${id}`);
  const [palette, seasons, logos] = await Promise.all([
    getAmbientPalette(
      personSwatch(getBackdropPath(person), person.profilePath),
    ),
    getSeasonCounts(getSeries(person).map((show) => show.id)),
    isDirector(person)
      ? getFilmLogos(
          rankFilms(getReleased(getFilms(person))).map((film) => film.id),
        )
      : {},
  ]);

  return {
    awards: getPersonAwards(id).then(dataOrNull),
    head: shareHead({
      description:
        person.biography ??
        (describePerson(person) || `${person.name} on ${SITE.name}`),
      image: tmdbImageUrl("profile", person.profilePath, "h632"),
      title: person.name,
      type: "profile",
    }),
    logos,
    palette,
    person,
    seasons,
  };
}

export type PersonPage = Awaited<ReturnType<typeof loadPerson>>;
