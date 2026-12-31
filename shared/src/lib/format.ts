export const DAY_MS = 86_400_000;

const COMPACT_NUMBER_FORMAT = new Intl.NumberFormat("en", {
  maximumFractionDigits: 1,
  notation: "compact",
});

const utcDateFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });

const RELEASE_DATE_FORMAT = utcDateFormat({ day: "numeric", month: "short" });

const PREMIERE_FORMAT = utcDateFormat({ day: "numeric", month: "long" });

const PREMIERE_YEAR_FORMAT = utcDateFormat({
  day: "numeric",
  month: "long",
  year: "numeric",
});

const SHORT_DATE_FORMAT = utcDateFormat({
  day: "numeric",
  month: "short",
  year: "numeric",
});

const LONG_DATE_FORMAT = utcDateFormat({ dateStyle: "long" });

const RELATIVE_TIME_FORMAT = new Intl.RelativeTimeFormat("en", {
  numeric: "auto",
});

const RELATIVE_TIME_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["minute", 60],
  ["hour", 24],
  ["day", 7],
  ["week", 4.35],
  ["month", 12],
];

export const formatCompact = (value: number) =>
  COMPACT_NUMBER_FORMAT.format(value);

export const formatWhole = (value: number) => value.toLocaleString("en-US");

export const formatReleaseDay = (iso: string) =>
  RELEASE_DATE_FORMAT.format(new Date(`${iso}T12:00:00Z`));

export function formatPremiere(
  iso: string | null | undefined,
  now = new Date(),
): string | null {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const date = new Date(`${match[0]}T12:00:00Z`);
  const format =
    Number(match[1]) === now.getFullYear()
      ? PREMIERE_FORMAT
      : PREMIERE_YEAR_FORMAT;
  return `In theaters on ${format.format(date)}`;
}

export function formatRelativeTime(iso: string, now = Date.now()): string {
  let value = (new Date(iso).getTime() - now) / 60_000;
  for (const [unit, next] of RELATIVE_TIME_STEPS) {
    if (Math.abs(value) < next)
      return RELATIVE_TIME_FORMAT.format(Math.round(value), unit);
    value /= next;
  }
  return RELATIVE_TIME_FORMAT.format(Math.round(value), "year");
}

const LETTER = /[\p{L}\p{N}]/u;

export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "")
    .split(/\s+/)
    .map((word) => Array.from(word).filter((char) => LETTER.test(char)))
    .filter((letters) => letters.length > 0);
  if (words.length === 0) return "?";
  const letters =
    words.length === 1
      ? words[0].slice(0, 2)
      : [words[0][0], words[words.length - 1][0]];
  return letters.join("").toUpperCase();
}

export function formatRuntime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

export function pluralize(
  count: number,
  one: string,
  many = `${one}s`,
): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

export function toLogline(
  overview: string | null | undefined,
  maxLength: number,
  enoughLength: number,
): string | null {
  const flat = overview?.replace(/\s+/g, " ").trim();
  if (!flat) return null;
  const sentences = flat.match(/.+?[.!?](?=\s+["“‘']?[A-Z]|$)|.+$/g) ?? [flat];
  let line = "";
  for (const sentence of sentences) {
    const next = `${line} ${sentence.trim()}`.trim();
    if (line && next.length > maxLength) break;
    line = next;
    if (line.length >= enoughLength) break;
  }
  if (line.length <= maxLength) return line;
  return `${line.slice(0, maxLength).replace(/\s+\S*$/, "")}…`;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function formatDay(
  iso: string | null | undefined,
  now = new Date(),
): string | null {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [, year, month, day] = match;
  const name = MONTHS[Number(month) - 1];
  if (!name) return null;
  const short = `${Number(day)} ${name}`;
  return Number(year) === now.getFullYear() ? short : `${short} ${year}`;
}

export function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatShortDate(value?: string | null): string {
  const date = parseDate(value);
  return date ? SHORT_DATE_FORMAT.format(date) : "";
}

export const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

export function parseDay(day: string | null): Date | null {
  return day ? parseDate(`${day}T00:00:00Z`) : null;
}

export function formatLongDate(day: string | null): string | null {
  const date = parseDay(day);
  return date ? LONG_DATE_FORMAT.format(date) : null;
}

export function localDiaryDate(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isReleased(releaseDate: string | null, today: string): boolean {
  return !releaseDate || releaseDate <= today;
}

export function yearOf(date: string | null | undefined): number | null {
  const year = Number(date?.slice(0, 4));
  return Number.isFinite(year) && year > 0 ? year : null;
}

export function pluralLabel(count: number, one: string, many: string): string {
  return count > 1 ? many : one;
}

const REGION_NAMES = new Intl.DisplayNames("en", { type: "region" });

const LANGUAGE_NAMES = new Intl.DisplayNames("en", { type: "language" });

function displayName(names: Intl.DisplayNames, code: string): string {
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

export const regionName = (code: string) => displayName(REGION_NAMES, code);

export const languageName = (code: string | null) =>
  code ? displayName(LANGUAGE_NAMES, code) : null;
