import { GENRE } from "./tmdb";

export const FEATURE_MINUTES = 60;

export const isShort = (minutes: number | null): boolean =>
  minutes !== null && minutes < FEATURE_MINUTES;

const NON_FILM_GENRES: ReadonlySet<number> = new Set([
  GENRE.news,
  GENRE.reality,
  GENRE.soap,
  GENRE.talk,
]);

const SCRIPTED_GENRES: ReadonlySet<number> = new Set([
  GENRE.action,
  GENRE.adventure,
  GENRE.animation,
  GENRE.comedy,
  GENRE.crime,
  GENRE.drama,
  GENRE.family,
  GENRE.fantasy,
  GENRE.horror,
  GENRE.mystery,
  GENRE.romance,
  GENRE.scienceFiction,
  GENRE.thriller,
  GENRE.war,
  GENRE.western,
]);

const EVENT_TITLE = new RegExp(
  [
    String.raw`\b\d{1,3}(?:st|nd|rd|th)\s+(?:annual\s+)?[\w'’&. -]*?\b(?:awards?|ceremony|gala)\b`,
    String.raw`\b(?:award|prize)s?\s+(?:ceremony|show|gala|night)\b`,
    String.raw`\b(?:academy|golden globe|bafta|emmy|grammy|tony|mtv (?:movie|video music)|critics'? choice|people'?s choice|kids'? choice|screen actors guild|sag|independent spirit|césar|cesar|goya|razzie|golden raspberry)s?\s+awards?\b`,
    String.raw`\bred carpet\b`,
    String.raw`\bbehind the scenes\b`,
    String.raw`\b(?:the )?making of\b`,
    String.raw`\b(?:blooper|gag) reel\b|\bbloopers\b`,
    String.raw`\bfeaturettes?\b`,
    String.raw`\bscreen tests?\b`,
    String.raw`\bpress (?:conference|junket|tour)\b`,
    String.raw`\bq\s*&\s*a\b`,
    String.raw`\bcomic[- ]con\b`,
    String.raw`\b(?:an )?evening with\b|\bin conversation with\b|\binterview with\b`,
    String.raw`\b(?:the )?(?:tonight show|late show|late late show|late night with|saturday night live|the view|good morning america|today show|jimmy kimmel live|the daily show|graham norton show|ellen degeneres show|oprah winfrey show|live with (?:regis|kelly|kathie))\b`,
  ].join("|"),
  "i",
);

const SELF_ROLE =
  /^\s*(?:as\s+)?(?:self|himself|herself|themselves?|themself)\b/i;

const ARCHIVE_ROLE = /\b(?:archive|archival|file footage|stock footage)\b/i;

const APPEARANCE_ROLE =
  /\b(?:host|co-?host|presenter|narrator|interviewee|interviewer|guest|contestant|panelist|announcer|commentator|moderator|participant|himself|herself|themselves?)\b/i;

const NOT_A_JOB =
  /\b(?:thanks|dedicatee|dedicated to|in memory of|acknowledg(?:e)?ments?|archival (?:footage|material)|stock footage|catering|craft service)\b/i;

const DOCUMENTARY_AUTHORSHIP =
  /^(?:co-)?director$|\bwriter\b|screenplay|\bstory\b|producer|\bediting?\b|editor|director of photography|cinematograph|composer|\bcreator\b/i;

interface TitleSignals {
  genreIds: readonly number[];
  originalTitle?: string | null;
  title: string;
  video: boolean;
}

const hasGenre = (signals: TitleSignals, genre: number) =>
  signals.genreIds.includes(genre);

const isScripted = (signals: TitleSignals) =>
  signals.genreIds.some((genre) => SCRIPTED_GENRES.has(genre));

const looksLikeEvent = (
  signals: Pick<TitleSignals, "originalTitle" | "title">,
) =>
  EVENT_TITLE.test(signals.title) ||
  (signals.originalTitle ? EVENT_TITLE.test(signals.originalTitle) : false);

export function isFilmTitle(signals: TitleSignals): boolean {
  if (signals.genreIds.some((genre) => NON_FILM_GENRES.has(genre))) {
    return false;
  }
  if (isScripted(signals)) return true;
  if (looksLikeEvent(signals)) return false;
  if (
    signals.video &&
    (hasGenre(signals, GENRE.documentary) || signals.genreIds.length === 0)
  ) {
    return false;
  }
  return true;
}

export function isActingCredit(
  signals: TitleSignals & { character: string | null },
): boolean {
  if (!isFilmTitle(signals)) return false;
  const { character } = signals;
  if (character && ARCHIVE_ROLE.test(character)) return false;

  const self = character ? SELF_ROLE.test(character) : false;
  const documentary = hasGenre(signals, GENRE.documentary);
  const tvMovie = hasGenre(signals, GENRE.tvMovie);
  const scripted = isScripted(signals);

  if ((documentary || tvMovie) && !scripted) return false;
  if (documentary || tvMovie) {
    return !self && !(character && APPEARANCE_ROLE.test(character));
  }
  if (!scripted && self) return false;
  return true;
}

export function isCrewCredit(
  signals: TitleSignals & { job: string | null },
): boolean {
  if (!isFilmTitle(signals)) return false;
  const { job } = signals;
  if (job && NOT_A_JOB.test(job)) return false;

  if (hasGenre(signals, GENRE.documentary) && !isScripted(signals)) {
    return job ? DOCUMENTARY_AUTHORSHIP.test(job) : false;
  }
  return true;
}

const NON_SERIES_GENRES: ReadonlySet<number> = new Set([
  GENRE.news,
  GENRE.reality,
  GENRE.talk,
]);

const SCRIPTED_SERIES_GENRES: ReadonlySet<number> = new Set([
  ...SCRIPTED_GENRES,
  GENRE.actionAdventure,
  GENRE.kids,
  GENRE.sciFiFantasy,
]);

const isNonSeries = (genreIds: readonly number[]) =>
  genreIds.some((genre) => NON_SERIES_GENRES.has(genre));

const isScriptedSeries = (genreIds: readonly number[]) =>
  genreIds.some((genre) => SCRIPTED_SERIES_GENRES.has(genre));

const SHOW_FORMATS: ReadonlySet<string> = new Set([
  "News",
  "Reality",
  "Talk Show",
]);

const EXTRAS_TITLE = /\b(?:web|min)isodes?\b/i;

const EPISODE_MINUTES = 15;

const KNOWN_VOTES = 500;

export interface SeriesSignals {
  genreIds: readonly number[];
  originalTitle?: string | null;
  title: string;
}

export interface SeriesFacts extends SeriesSignals {
  episodes: number;
  format: string | null;
  minutes: number | null;
}

export function isSeriesAtSight(
  signals: SeriesSignals & { voteCount: number },
): boolean | null {
  const { genreIds, originalTitle, title } = signals;
  if ([title, originalTitle ?? ""].some((name) => EXTRAS_TITLE.test(name)))
    return false;
  const scripted = isScriptedSeries(genreIds);
  if (!scripted && looksLikeEvent(signals)) return false;
  if (
    !scripted &&
    isNonSeries(genreIds) &&
    !genreIds.includes(GENRE.documentary)
  )
    return false;
  if (isNonSeries(genreIds) || signals.voteCount < KNOWN_VOTES) return null;
  return true;
}

export function isSeries(facts: SeriesFacts): boolean {
  if (isSeriesAtSight({ ...facts, voteCount: 0 }) === false) return false;
  if (facts.format !== null && SHOW_FORMATS.has(facts.format)) return false;
  const { episodes, minutes } = facts;
  return !(
    minutes !== null &&
    minutes < EPISODE_MINUTES &&
    minutes * episodes < FEATURE_MINUTES
  );
}

export function isSeriesActingCredit(signals: {
  character: string | null;
  genreIds: readonly number[];
}): boolean {
  const { character, genreIds } = signals;
  if (isNonSeries(genreIds)) return false;
  const scripted = isScriptedSeries(genreIds);
  const documentary = genreIds.includes(GENRE.documentary);
  if (documentary && !scripted) return false;
  if (
    (documentary || !scripted) &&
    character &&
    APPEARANCE_ROLE.test(character)
  )
    return false;
  return !(
    character &&
    (SELF_ROLE.test(character) || ARCHIVE_ROLE.test(character))
  );
}

export function isSeriesCrewCredit(signals: {
  genreIds: readonly number[];
  job: string | null;
}): boolean {
  if (isNonSeries(signals.genreIds)) return false;
  return !(signals.job && NOT_A_JOB.test(signals.job));
}
