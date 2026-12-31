import { isValidRating, REVIEW_MAX_LENGTH } from "../reviews/model";
import { readCsvRecords } from "./csv";

const LETTERBOXD_FILES = [
  "diary",
  "likes",
  "ratings",
  "reviews",
  "watched",
  "watchlist",
] as const;

export type LetterboxdFile = (typeof LETTERBOXD_FILES)[number];

export const IMPORT_BATCH = 25;

export const IMPORT_MAX = 10_000;

export const EXPORT_LISTS = {
  films: {
    description: "Watched films, diary, ratings and reviews",
    file: "guffin-films.csv",
    title: "Films and diary",
  },
  watchlist: {
    description: "Films you want to watch",
    file: "guffin-watchlist.csv",
    title: "Watchlist",
  },
} as const;

export type ExportList = keyof typeof EXPORT_LISTS;

interface DiaryWatch {
  rewatch: boolean;
  watchedOn: string;
}

export interface LetterboxdFilm {
  diary: DiaryWatch[];
  liked: boolean;
  loggedOn: string | null;
  name: string;
  rating: number | null;
  review: string;
  reviewedOn: string | null;
  watched: boolean;
  watchlist: boolean;
  year: number | null;
}

export interface ImportCounts {
  diary: number;
  liked: number;
  reviews: number;
  watched: number;
  watchlist: number;
}

export const EMPTY_COUNTS: ImportCounts = {
  diary: 0,
  liked: 0,
  reviews: 0,
  watched: 0,
  watchlist: 0,
};

export interface ImportBatchResult {
  counts: ImportCounts;
  missing: string[];
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const SKIPPED_FOLDERS = new Set(["deleted", "lists", "orphaned"]);

export function letterboxdFileOf(path: string): LetterboxdFile | null {
  const parts = path.toLowerCase().split("/").filter(Boolean);
  const file = parts.pop();
  if (!file?.endsWith(".csv")) return null;
  if (parts.some((part) => SKIPPED_FOLDERS.has(part))) return null;
  const name = file.slice(0, -".csv".length);
  if (name === "films")
    return parts.length === 0 || parts.at(-1) === "likes" ? "likes" : null;
  return (LETTERBOXD_FILES as readonly string[]).includes(name)
    ? (name as LetterboxdFile)
    : null;
}

function day(value: string | undefined): string | null {
  const text = value?.trim() ?? "";
  return ISO_DAY.test(text) ? text : null;
}

function rating(value: string | undefined): number | null {
  if (!value?.trim()) return null;
  const number = Number(value.trim());
  return isValidRating(number) ? number : null;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

export function plainReview(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#\d+|[a-z]+);/gi, (entity, code: string) =>
      code.startsWith("#")
        ? String.fromCodePoint(Number(code.slice(1)))
        : (ENTITIES[code.toLowerCase()] ?? entity),
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function fitReview(text: string): string {
  if (text.length <= REVIEW_MAX_LENGTH) return text;
  const cut = text.slice(0, REVIEW_MAX_LENGTH - 1);
  const space = cut.search(/\s\S*$/);
  return `${(space > REVIEW_MAX_LENGTH / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

type CsvRecord = Record<string, string>;

const watchDay = (record: CsvRecord) =>
  day(record["Watched Date"]) ?? day(record.Date);

function logOn(film: LetterboxdFilm, value: string | null): void {
  if (value && (!film.loggedOn || value < film.loggedOn)) film.loggedOn = value;
}

function filmOf(
  films: Map<string, LetterboxdFilm>,
  record: CsvRecord,
): LetterboxdFilm | null {
  const name = record.Name?.trim();
  if (!name) return null;
  const year = Number(record.Year);
  const known = Number.isInteger(year) && year > 1800 ? year : null;
  const key = `${name.toLowerCase()}|${known ?? ""}`;
  let film = films.get(key);
  if (!film) {
    film = {
      diary: [],
      liked: false,
      loggedOn: null,
      name,
      rating: null,
      review: "",
      reviewedOn: null,
      watched: false,
      watchlist: false,
      year: known,
    };
    films.set(key, film);
  }
  return film;
}

const APPLY_RECORD: readonly [
  LetterboxdFile,
  (film: LetterboxdFilm, record: CsvRecord) => void,
][] = [
  [
    "watched",
    (film, record) => {
      film.watched = true;
      logOn(film, day(record.Date));
    },
  ],
  [
    "diary",
    (film, record) => {
      const watchedOn = watchDay(record);
      film.watched = true;
      if (!watchedOn) return;
      film.diary.push({
        rewatch: /^(yes|true)$/i.test(record.Rewatch?.trim() ?? ""),
        watchedOn,
      });
      film.rating ??= rating(record.Rating);
    },
  ],
  [
    "reviews",
    (film, record) => {
      const review = fitReview(plainReview(record.Review ?? ""));
      const reviewedOn = watchDay(record);
      film.watched = true;
      const isLatest =
        !film.reviewedOn || (reviewedOn ?? "") >= film.reviewedOn;
      if (review && isLatest) {
        film.review = review;
        film.reviewedOn = reviewedOn;
      }
    },
  ],
  [
    "ratings",
    (film, record) => {
      film.watched = true;
      film.rating = rating(record.Rating) ?? film.rating;
      logOn(film, day(record.Date));
    },
  ],
  [
    "likes",
    (film, record) => {
      film.liked = true;
      logOn(film, day(record.Date));
    },
  ],
  [
    "watchlist",
    (film, record) => {
      film.watchlist = true;
      logOn(film, day(record.Date));
    },
  ],
];

export function collectFilms(
  files: ReadonlyMap<LetterboxdFile, string>,
): LetterboxdFilm[] {
  const films = new Map<string, LetterboxdFilm>();

  for (const [file, apply] of APPLY_RECORD) {
    const text = files.get(file);
    if (!text) continue;
    for (const record of readCsvRecords(text)) {
      const film = filmOf(films, record);
      if (film) apply(film, record);
    }
  }

  return [...films.values()].map((film) => ({
    ...film,
    diary: film.diary.sort((a, b) => a.watchedOn.localeCompare(b.watchedOn)),
  }));
}
