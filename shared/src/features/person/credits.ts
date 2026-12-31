import {
  GENRE,
  type PersonCastCredit,
  type PersonCrewCredit,
  type PersonDetails,
  type PersonExternalIds,
  type PersonImage,
  type PersonSeriesCastCredit,
  type PersonSeriesCrewCredit,
  tmdbImageUrl,
} from "../../lib/tmdb";
import {
  ageOn,
  type Decade,
  type PersonAge,
  type PersonFilm,
  type PersonSeries,
  type PersonWork,
  type SocialLink,
} from "./model";
import { isoDay, pluralize, yearOf } from "../../lib/format";
import type { KnownTitle } from "../detail/model";

type SourceCredit = PersonCastCredit | PersonCrewCredit;

const PERSON_GALLERY_LIMIT = 18;

const PERSON_BACKDROP_MIN_VOTES = 50;

const DIRECTING = /^(?:co-)?director$/i;

const NOT_A_REAL_ROLE =
  /\b(?:uncredited|cameo|self|himself|herself|themselves|archive|archival)\b/i;

const VOICE = /\([^)]*\bvoice\b/i;

const social = (
  key: string,
  label: string,
  field: keyof PersonExternalIds,
  pattern: RegExp,
  base: string,
  { icon = key, suffix = "" } = {},
) => ({
  icon: `simple-icons:${icon}`,
  id: (ids: PersonExternalIds) => ids[field],
  key,
  label,
  pattern,
  url: (id: string) => `${base}${id}${suffix}`,
});

const SOCIAL_SOURCES = [
  social("imdb", "IMDb", "imdbId", /^nm\d+$/, "https://www.imdb.com/name/", {
    suffix: "/",
  }),
  social(
    "instagram",
    "Instagram",
    "instagramId",
    /^[A-Za-z0-9._]{1,30}$/,
    "https://www.instagram.com/",
    { suffix: "/" },
  ),
  social(
    "twitter",
    "Twitter",
    "twitterId",
    /^[A-Za-z0-9_]{1,15}$/,
    "https://twitter.com/",
    { icon: "x" },
  ),
  social(
    "facebook",
    "Facebook",
    "facebookId",
    /^[A-Za-z0-9.]{1,50}$/,
    "https://www.facebook.com/",
  ),
  social(
    "tiktok",
    "TikTok",
    "tiktokId",
    /^[A-Za-z0-9._]{1,24}$/,
    "https://www.tiktok.com/@",
  ),
  social(
    "youtube",
    "YouTube",
    "youtubeId",
    /^[A-Za-z0-9._-]{1,100}$/,
    "https://www.youtube.com/@",
  ),
  social(
    "wikidata",
    "Wikidata",
    "wikidataId",
    /^Q\d+$/,
    "https://www.wikidata.org/wiki/",
  ),
];

const byImpact = (a: PersonFilm, b: PersonFilm) =>
  b.impact - a.impact || a.title.localeCompare(b.title);

const byStanding = (a: PersonFilm, b: PersonFilm) =>
  b.standing - a.standing || byImpact(a, b);

const byDate = (a: PersonFilm, b: PersonFilm) =>
  (a.date ?? "").localeCompare(b.date ?? "") || byImpact(a, b);

function describeCredits(
  cast: readonly { character: string | null }[],
  crew: readonly { department: string | null; job: string | null }[],
): string | null {
  const parts: string[] = [];
  if (cast.length > 0) {
    const characters = [
      ...new Set(cast.map((c) => c.character).filter(Boolean)),
    ];
    parts.push(
      characters.length > 0 ? `as ${characters.join(" / ")}` : "Actor",
    );
  }
  const jobs = [
    ...new Set(crew.map((c) => c.job ?? c.department).filter(Boolean)),
  ];
  if (jobs.length > 0) parts.push(jobs.join(", "));
  return parts.length > 0 ? parts.join(" · ") : null;
}

function backdropScore(credit: SourceCredit, kind: "cast" | "crew"): number {
  let weight: number;
  if (kind === "cast") {
    const { order, character } = credit as PersonCastCredit;
    weight = order === 0 ? 1.6 : order <= 2 ? 1.3 : order <= 5 ? 1 : 0.7;
    if (order > 10) weight = 0.3;
    if (character && NOT_A_REAL_ROLE.test(character)) weight *= 0.2;
  } else {
    weight = (credit as PersonCrewCredit).job === "Director" ? 1.3 : 0.5;
  }
  const impact =
    Math.log10(Math.max(1, credit.voteCount)) * 25 +
    Math.log10(Math.max(1, credit.popularity)) * 10;
  return impact * weight;
}

function standingOf(credit: SourceCredit, kind: "cast" | "crew"): number {
  let weight = 1;
  if (kind === "cast") {
    const { order, character } = credit as PersonCastCredit;
    weight = order <= 2 ? 1 : order <= 5 ? 0.9 : order <= 10 ? 0.75 : 0.4;
    if (character && NOT_A_REAL_ROLE.test(character)) weight *= 0.2;
  }
  return Math.log10(Math.max(1, credit.voteCount)) * weight;
}

const isRealRole = ({ character }: { character: string | null }): boolean =>
  !(character && NOT_A_REAL_ROLE.test(character));

interface Part {
  character: string | null;
  genreIds: readonly number[];
  id: number;
}

const isVoice = ({ character }: Part): boolean =>
  character !== null && VOICE.test(character);

function isVoiceActor({ credits, seriesCredits }: PersonDetails): boolean {
  const parts: Part[] = [...credits.cast, ...seriesCredits.cast];
  return parts.filter(isVoice).length > parts.length / 2;
}

function seenParts<Cast extends Part>(cast: readonly Cast[]): Cast[] {
  const drawn = new Set(
    cast
      .filter(
        (part) => isVoice(part) && part.genreIds.includes(GENRE.animation),
      )
      .map(({ id }) => id),
  );
  return cast.filter((part) => !isVoice(part) && !drawn.has(part.id));
}

function inTheirRole<
  Cast extends Part,
  Crew extends { department: string | null; job: string | null },
>(
  person: PersonDetails,
  { cast, crew }: { cast: readonly Cast[]; crew: readonly Crew[] },
): { cast: readonly Cast[]; crew: readonly Crew[] } {
  const known = person.knownForDepartment;
  if (known === "Acting") {
    const parts = isVoiceActor(person) ? cast : seenParts(cast);
    return { cast: parts.filter(isRealRole), crew: [] };
  }
  if (known === "Directing") {
    return {
      cast: [],
      crew: crew.filter(({ job }) => job !== null && DIRECTING.test(job)),
    };
  }
  const own = crew.filter(({ department }) => department === known);
  return own.length > 0 ? { cast: [], crew: own } : { cast, crew };
}

function groupByTitle<
  Title extends { id: number },
  Cast extends Title,
  Crew extends Title,
>(cast: readonly Cast[], crew: readonly Crew[]) {
  const titles = new Map<
    number,
    { cast: Cast[]; crew: Crew[]; title: Cast | Crew }
  >();
  const entry = (title: Cast | Crew) => {
    let found = titles.get(title.id);
    if (!found) {
      found = { cast: [], crew: [], title };
      titles.set(title.id, found);
    }
    return found;
  };
  cast.forEach((credit) => entry(credit).cast.push(credit));
  crew.forEach((credit) => entry(credit).crew.push(credit));
  return titles;
}

function bestPerTitle<T extends { score: number }>(
  entries: readonly (readonly [number, T])[],
  limit: number,
): T[] {
  const best = new Map<number, T>();
  for (const [id, entry] of entries) {
    const known = best.get(id);
    if (!known || entry.score > known.score) best.set(id, entry);
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

export function isDirector(person: PersonDetails): boolean {
  return person.knownForDepartment === "Directing";
}

export function getFilms(person: PersonDetails): PersonFilm[] {
  const { cast, crew } = inTheirRole(person, person.credits);
  const titles = groupByTitle(cast, crew);

  return [...titles.values()].map(({ cast, crew, title }) => ({
    backdropPath: title.backdropPath,
    date: title.releaseDate,
    detail: describeCredits(cast, crew),
    id: title.id,
    impact: title.voteCount,
    key: String(title.id),
    posterPath: title.posterPath,
    standing: Math.max(
      ...cast.map((credit) => standingOf(credit, "cast")),
      ...crew.map((credit) => standingOf(credit, "crew")),
    ),
    title: title.title,
    year: title.releaseYear,
  }));
}

const released = (film: PersonFilm, today: string) =>
  film.year !== null && film.date !== null && film.date <= today;

export function getReleased(
  films: readonly PersonFilm[],
  now: Date = new Date(),
): PersonFilm[] {
  const today = isoDay(now);
  return films.filter((film) => released(film, today)).sort(byDate);
}

export function rankFilms(films: readonly PersonFilm[]): PersonFilm[] {
  return [...films].sort(
    (a, b) =>
      Number(a.posterPath === null) - Number(b.posterPath === null) ||
      byStanding(a, b),
  );
}

export function getDecades(films: readonly PersonFilm[]): Decade[] {
  const decades = new Map<number, PersonFilm[]>();
  for (const film of films) {
    if (film.year === null) continue;
    const decade = Math.floor(film.year / 10) * 10;
    decades.set(decade, [...(decades.get(decade) ?? []), film]);
  }
  return [...decades]
    .sort(([a], [b]) => b - a)
    .map(([decade, members]) => ({
      films: rankFilms(members),
      key: String(decade),
      label: `${decade}s`,
    }));
}

export function getUpcoming(
  films: readonly PersonFilm[],
  now: Date = new Date(),
): PersonFilm[] {
  const today = isoDay(now);
  return films
    .filter((film) => film.posterPath && !released(film, today))
    .sort(
      (a, b) =>
        Number(a.date === null) - Number(b.date === null) || byDate(a, b),
    );
}

const GUEST_EPISODES = 2;

const GUEST_WEIGHT = 0.4;

function isVisit(
  person: PersonDetails,
  { character, episodes }: PersonSeriesCastCredit,
): boolean {
  return (
    episodes <= GUEST_EPISODES &&
    character !== null &&
    character.toLowerCase().includes(person.name.toLowerCase())
  );
}

function seriesInTheirRole(person: PersonDetails) {
  const { cast, crew } = inTheirRole(person, person.seriesCredits);
  return { cast: cast.filter((credit) => !isVisit(person, credit)), crew };
}

function getSeriesWorks(person: PersonDetails): PersonWork[] {
  const { cast, crew } = seriesInTheirRole(person);
  return [...groupByTitle(cast, crew).values()].map(({ cast, crew, title }) => {
    const isGuest = [...cast, ...crew].every(
      ({ episodes }) => episodes <= GUEST_EPISODES,
    );
    const [date = null] = [...cast, ...crew]
      .flatMap((credit) => credit.joinedDate ?? [])
      .sort();
    return {
      backdropPath: title.backdropPath,
      date,
      detail: describeCredits(cast, crew),
      id: title.id,
      impact: title.voteCount,
      key: `series-${title.id}`,
      media: "series",
      posterPath: title.posterPath,
      standing:
        Math.log10(Math.max(1, title.voteCount)) * (isGuest ? GUEST_WEIGHT : 1),
      title: title.title,
      year: yearOf(date),
    };
  });
}

export function getWorks(
  person: PersonDetails,
  now: Date = new Date(),
): PersonWork[] {
  const today = isoDay(now);
  const films = getFilms(person).map((film): PersonWork => ({
    ...film,
    media: "movie",
  }));
  return [...films, ...getSeriesWorks(person)]
    .filter((work) => released(work, today))
    .sort(byDate);
}

const AGES_LEAST = 3;

const AGES_MOST = 12;

function pickAges(ages: PersonAge[]): PersonAge[] {
  if (ages.length <= AGES_MOST) return ages;
  const pictured = ages.filter(({ work }) => work.backdropPath);
  const pool = pictured.length >= AGES_LEAST ? pictured : ages;
  const picked = new Set(
    [...pool].sort((a, b) => byStanding(a.work, b.work)).slice(0, AGES_MOST),
  );
  return ages.filter((age) => picked.has(age));
}

export function getAges(
  person: PersonDetails,
  now: Date = new Date(),
): PersonAge[] {
  const works = getWorks(person, now);
  if (works.length < AGES_LEAST) return [];
  return pickAges(
    works.map((work) => {
      const age = ageOn(work.date, person);
      return age === null || age < 0
        ? { figure: work.year!, kind: "year", work }
        : { figure: age, kind: "age", work };
    }),
  );
}

export function getSocialLinks(ids: PersonExternalIds): SocialLink[] {
  return SOCIAL_SOURCES.flatMap((source) => {
    const id = source.id(ids);
    if (!id || !source.pattern.test(id)) return [];
    return [
      {
        icon: source.icon,
        key: source.key,
        label: source.label,
        url: source.url(id),
      },
    ];
  });
}

export function countFilms(
  person: PersonDetails,
  now: Date = new Date(),
): number {
  return getReleased(getFilms(person), now).length;
}

export function getBackdropPath(person: PersonDetails): string | null {
  const own = inTheirRole(person, person.credits);
  const credits = own.cast.length + own.crew.length > 0 ? own : person.credits;
  const scored = (["cast", "crew"] as const).flatMap((kind) =>
    credits[kind]
      .filter(
        (credit) =>
          credit.backdropPath && credit.voteCount >= PERSON_BACKDROP_MIN_VOTES,
      )
      .map((credit) => {
        const entry = {
          path: credit.backdropPath,
          score: backdropScore(credit, kind),
        };
        return [credit.id, entry] as const;
      }),
  );
  return bestPerTitle(scored, 1)[0]?.path ?? null;
}

export function personSwatch(
  backdropPath: string | null,
  photoPath: string | null,
): string | null {
  return (
    tmdbImageUrl("backdrop", backdropPath, "w300") ??
    tmdbImageUrl("profile", photoPath, "w185")
  );
}

export function getGalleryImages(
  person: PersonDetails,
  limit = PERSON_GALLERY_LIMIT,
): PersonImage[] {
  return [...person.images.profiles]
    .sort((a, b) => b.voteAverage - a.voteAverage || b.voteCount - a.voteCount)
    .slice(0, limit);
}

function toKnownTitles(
  scored: readonly (readonly [number, KnownTitle & { score: number }])[],
  limit: number,
): KnownTitle[] {
  return bestPerTitle(scored, limit).map(
    ({ score: _score, ...title }) => title,
  );
}

export function getSeriesKnownFor(
  person: PersonDetails,
  kind: "cast" | "crew",
  skipId: number,
  limit: number,
): KnownTitle[] {
  const { cast, crew } = person.seriesCredits;
  const credits = kind === "cast" ? cast.filter(isRealRole) : crew;
  const scored = credits.flatMap((credit) => {
    const { episodes, id, posterPath, title, voteCount } = credit;
    if (!posterPath || id === skipId) return [];
    const score = voteCount * (episodes >= 3 ? 1 : 0.4);
    const known = { id, kind: "series" as const, posterPath, score, title };
    return [[id, known] as const];
  });
  return toKnownTitles(scored, limit);
}

export function getKnownFor(
  person: PersonDetails,
  kind: "cast" | "crew",
  skipId: number,
  limit: number,
): KnownTitle[] {
  const { cast, crew } = person.credits;
  const credits = kind === "cast" ? cast.filter(isRealRole) : crew;
  const scored = credits.flatMap((credit: SourceCredit) => {
    const { id, posterPath, title } = credit;
    if (!posterPath || id === skipId) return [];
    const score = backdropScore(credit, kind);
    return [[id, { id, posterPath, score, title }] as const];
  });
  return toKnownTitles(scored, limit);
}

const AUTHORED_JOB =
  /^(?:creator|(?:co-|series )?director|writer|screenplay|teleplay|story)$/i;

function seriesTier(
  person: PersonDetails,
  cast: readonly PersonSeriesCastCredit[],
  crew: readonly PersonSeriesCrewCredit[],
  show: PersonSeriesCastCredit | PersonSeriesCrewCredit,
): number {
  if (!show.firstAirDate || show.voteCount === 0) return 3;
  const lead =
    cast.some((credit) => credit.episodes > GUEST_EPISODES) ||
    crew.some(
      (credit) =>
        credit.department === person.knownForDepartment ||
        (credit.job !== null && AUTHORED_JOB.test(credit.job)),
    );
  if (lead) return 0;
  return cast.some(({ character }) => character) ? 1 : 2;
}

export function getSeries(person: PersonDetails): PersonSeries[] {
  const { cast, crew } = seriesInTheirRole(person);
  const shows = groupByTitle(cast, crew);

  return [...shows.values()]
    .filter(({ title }) => title.posterPath)
    .map(({ cast, crew, title: show }) => {
      const episodes = Math.max(
        0,
        ...[...cast, ...crew].map((credit) => credit.episodes),
      );
      const detail = [
        describeCredits(cast, crew),
        episodes > 0 ? pluralize(episodes, "episode") : null,
      ]
        .filter(Boolean)
        .join(" · ");
      return {
        detail: detail || null,
        id: show.id,
        impact: show.voteCount,
        posterPath: show.posterPath,
        tier: seriesTier(person, cast, crew, show),
        title: show.title,
        year: show.firstAirYear,
      };
    })
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        b.impact - a.impact ||
        a.title.localeCompare(b.title),
    )
    .map(({ tier: _tier, ...series }) => series);
}
