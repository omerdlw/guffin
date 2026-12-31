import {
  type SeriesSearchPage,
  type FeaturedMovie,
  type FeaturedMoviePage,
  type MovieDetails,
  type SeriesDetails,
} from "@guffin/shared/lib/tmdb";
import {
  getSeriesAired,
  getSeriesAiring,
  getSeriesList,
  getTrendingSeries,
  getMovieDetails,
  getMovieList,
  getSeriesDetails,
  getSeriesImages,
  getTitleLogo,
  getTrendingMovies,
  getTitleVideos,
  type TmdbError,
} from "#lib/tmdb";
import {
  type FreshEpisode,
  type HomeTitle,
  type ReturningShow,
  type Action,
  type ActivityEntry,
  type Circle,
  type Feature,
  FEATURE_LIMIT,
  type HomeFeed,
  type HomeMember,
  type HomeMode,
  type HomeReview,
  mediaOf,
  type Media,
  type Member,
  MEMBER_LIMIT,
  type Picks,
  POPULAR_LIMIT,
  type ShowingFilm,
  type Trailer,
} from "@guffin/shared/features/home/model";
import {
  DAY_MS,
  formatWhole,
  toLogline,
  yearOf,
} from "@guffin/shared/lib/format";
import { afterResponse, perRequest } from "#lib/request";
import { onlyFeatures } from "#lib/tmdb.length";
import type { Result } from "@omerdlw/core/result";
import { report } from "@omerdlw/core/utils";
import { inArray } from "drizzle-orm";
import { getOptionalUser, getViewerSession } from "#lib/auth";
import { admin } from "#lib/db";
import { filmStats } from "#lib/schema";
import { namesKeptFrom } from "#features/safety";
import { readListKind } from "@guffin/shared/features/lists/model";

type Summary = SeriesSearchPage["results"][number];

const FRESH_DAYS = 7;

const FRESH_LOOKUPS = 30;

const FRESH_LIMIT = 20;

const RETURNING_DAYS = 150;

const RETURNING_LOOKUPS = 48;

const RETURNING_LIMIT = 20;

const HIATUS_DAYS = 28;

const SHELF_LIMIT = 20;

const PAGES = [1, 2, 3] as const;

const DAILY_GENRES: ReadonlySet<number> = new Set([10767, 10763, 10766]);

interface SeriesShelves {
  fresh: FreshEpisode[];
  returning: ReturningShow[];
  top: HomeTitle[];
  trending: HomeTitle[];
}

function uniqueBy<T>(items: readonly T[], key: (item: T) => unknown): T[] {
  const seen = new Set<unknown>();
  return items.filter((item) => {
    const id = key(item);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

const byId = (item: { id: number }) => item.id;

const byPopularity = (a: { popularity: number }, b: { popularity: number }) =>
  b.popularity - a.popularity;

const toIsoDate = (time: number) => new Date(time).toISOString().slice(0, 10);

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

const shiftDay = (day: string, days: number) =>
  toIsoDate(Date.parse(day) + days * DAY_MS);

type SeriesPageResult =
  { success: true; data: SeriesSearchPage } | { success: false };

const inPages = async (
  load: (page: number) => Promise<SeriesPageResult>,
): Promise<Summary[]> =>
  (await Promise.all(PAGES.map(load))).flatMap((outcome) =>
    outcome.success ? outcome.data.results : [],
  );

const toSeriesTitle = (series: Summary): HomeTitle => ({
  backdropPath: series.backdropPath,
  id: series.id,
  media: "series",
  posterPath: series.posterPath,
  title: series.title,
  year: series.firstAirYear,
});

const shelfReady = (series: readonly Summary[]): Summary[] =>
  uniqueBy(
    series.filter(
      (item) =>
        item.posterPath &&
        !item.genreIds.some((genre) => DAILY_GENRES.has(genre)),
    ),
    byId,
  );

async function readAiring(candidates: readonly Summary[]) {
  const lookups = await Promise.all(
    shelfReady(candidates).map(async (series) => ({
      airing: await getSeriesAiring(series.id),
      id: series.id,
    })),
  );
  return new Map(
    lookups.flatMap(({ airing, id }) =>
      airing.success ? [[id, airing.data] as const] : [],
    ),
  );
}

type AiringById = Awaited<ReturnType<typeof readAiring>>;

type Airing = AiringById extends Map<number, infer V> ? V : never;

function freshEpisodes(
  candidates: readonly Summary[],
  airing: AiringById,
  following: ReadonlySet<number>,
  today: string,
): FreshEpisode[] {
  return candidates
    .flatMap((series) => {
      const last = airing.get(series.id)?.last;
      if (!last?.airDate) return [];
      const age = daysBetween(last.airDate, today);
      if (age < 0 || age > FRESH_DAYS) return [];
      return [
        {
          ...toSeriesTitle(series),
          airDate: last.airDate,
          episode: last.episode,
          following: following.has(series.id),
          name: last.name,
          season: last.season,
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.following) - Number(a.following) ||
        b.airDate.localeCompare(a.airDate),
    )
    .slice(0, FRESH_LIMIT);
}

function returnKind(
  next: { episode: number; season: number },
  gapDays: number,
): ReturningShow["kind"] | null {
  if (next.episode <= 1) return next.season <= 1 ? "premiere" : "season";
  return gapDays >= HIATUS_DAYS ? "return" : null;
}

function upcomingReturn(
  series: Summary,
  info: Airing | undefined,
  today: string,
): ReturningShow | null {
  const next = info?.next;
  if (!info || !next?.airDate || next.airDate <= today) return null;
  if (info.status === "Ended" || info.status === "Canceled") return null;
  const gap = info.last?.airDate
    ? daysBetween(info.last.airDate, next.airDate)
    : Infinity;
  const kind = returnKind(next, gap);
  if (!kind) return null;
  return {
    ...toSeriesTitle(series),
    airDate: next.airDate,
    episode: next.episode,
    kind,
    season: next.season,
  };
}

async function getSeriesShelves(
  following: ReadonlySet<number>,
): Promise<SeriesShelves> {
  const today = toIsoDate(Date.now());
  const list = (name: Parameters<typeof getSeriesList>[0]) =>
    inPages((page) => getSeriesList(name, { page }));
  const aired = (from: string, to: string) =>
    inPages((page) => getSeriesAired({ from, page, to }));

  const [trending, airingToday, week, onAir, upcoming, popular, topRated] =
    await Promise.all([
      inPages((page) => getTrendingSeries({ page })),
      list("airing_today"),
      aired(shiftDay(today, -FRESH_DAYS), today),
      list("on_the_air"),
      aired(shiftDay(today, 1), shiftDay(today, RETURNING_DAYS)),
      list("popular"),
      list("top_rated"),
    ]);

  const freshCandidates = shelfReady([...airingToday, ...week])
    .sort(byPopularity)
    .slice(0, FRESH_LOOKUPS);
  const returningCandidates = shelfReady([
    ...upcoming.sort(byPopularity).slice(0, RETURNING_LOOKUPS),
    ...onAir,
    ...popular,
    ...trending,
  ]).slice(0, RETURNING_LOOKUPS);
  const airing = await readAiring([...freshCandidates, ...returningCandidates]);

  return {
    fresh: freshEpisodes(freshCandidates, airing, following, today),
    returning: returningCandidates
      .flatMap(
        (series) => upcomingReturn(series, airing.get(series.id), today) ?? [],
      )
      .sort((a, b) => a.airDate.localeCompare(b.airDate))
      .slice(0, RETURNING_LIMIT),
    top: shelfReady(topRated).slice(0, SHELF_LIMIT).map(toSeriesTitle),
    trending: shelfReady(trending).slice(0, SHELF_LIMIT).map(toSeriesTitle),
  };
}

const TRAILER_LIMIT = 12;

const RECENT_DAYS = 270;

const RECENT_MIN = 4;

const KINDS = ["Trailer", "Teaser"] as const;

const stamp = (value: string | null) => (value ? Date.parse(value) : 0);

type TitleClips = Extract<
  Awaited<ReturnType<typeof getTitleVideos>>,
  { success: true }
>["data"];

function bestClip(clips: TitleClips) {
  const onYouTube = clips.filter((clip) => clip.site === "YouTube");
  for (const kind of KINDS) {
    const best = onYouTube
      .filter((clip) => clip.type === kind)
      .sort(
        (a, b) =>
          Number(b.official) - Number(a.official) ||
          stamp(b.publishedAt) - stamp(a.publishedAt),
      )[0];
    if (best) return best;
  }
  return null;
}

async function readTrailer(title: HomeTitle): Promise<Trailer | null> {
  const outcome = await getTitleVideos(title.media, title.id);
  const clip = outcome.success ? bestClip(outcome.data) : null;
  return (
    clip && {
      ...title,
      name: clip.name,
      publishedAt: clip.publishedAt,
      videoKey: clip.key,
    }
  );
}

async function getTrailers(
  titles: readonly HomeTitle[],
  limit = TRAILER_LIMIT,
): Promise<Trailer[]> {
  const distinct = uniqueBy(titles, (title) =>
    keyOf(title.media, title.id),
  ).filter((title) => title.backdropPath);
  const trailers = (await Promise.all(distinct.map(readTrailer)))
    .filter((trailer) => trailer !== null)
    .sort((a, b) => stamp(b.publishedAt) - stamp(a.publishedAt));

  const cutoff = Date.now() - RECENT_DAYS * DAY_MS;
  const recent = trailers.filter(
    (trailer) => stamp(trailer.publishedAt) >= cutoff,
  );
  return (recent.length >= RECENT_MIN ? recent : trailers).slice(0, limit);
}

interface MemberRow {
  avatar_url: string | null;
  display_name: string | null;
  username: string;
}

interface TitleRow {
  backdrop_path?: string | null;
  media: Media;
  poster_path: string | null;
  release_date: string | null;
  title: string;
  tmdb_id: number;
}

interface ActivityRow extends TitleRow {
  action: Action;
  at: string;
  author: MemberRow;
  id: string;
  rating: number | null;
}

interface PulseRow {
  computed_at?: string;
  counts: {
    events: number;
    lists: number;
    members: number;
    reviews: number;
    titles: number;
  };
  lists: {
    description: string;
    id: string;
    items_count: number;
    kind?: string;
    likes_count: number;
    owner: MemberRow;
    previews: (string | null)[];
    slug: string;
    title: string;
  }[];
  popular: (TitleRow & {
    faces: MemberRow[];
    members: number;
    rating: number | null;
    watchers: number;
  })[];
  reviewers: (MemberRow & {
    bio: string | null;
    followers: number;
    id: string;
    likes: number;
    reviews: number;
    watched: number;
  })[];
  reviews: (TitleRow & {
    author: MemberRow;
    content: string;
    created_at: string;
    id: string;
    likes_count: number;
    rating: number | null;
  })[];
  rising: (TitleRow & { lift: number; week: number })[];
  top_rated: (TitleRow & { rating: number; ratings: number })[];
}

interface SocialRow extends TitleRow {
  faces: MemberRow[];
  friends: number;
  rating?: number | null;
}

interface CircleRow {
  continuing: (Omit<TitleRow, "media"> & {
    aired: number;
    at: string | null;
    episode: number | null;
    season: number | null;
    watched: number;
  })[];
  followed: string[];
  following: number;
  friends: ActivityRow[];
  library: {
    films: number;
    reviews: number;
    series: number;
    watchlist: number;
  } | null;
  matches: (TitleRow & { faces: MemberRow[]; fans: number })[];
  seeds: { media: Media; title: string; tmdb_id: number }[];
  seen: number[];
  seen_series: number[];
  shared: SocialRow[];
  suggested: (MemberRow & {
    bio: string | null;
    followers: number;
    id: string;
    mutual: number;
    reviews: number;
    shared: number;
    via: MemberRow[];
    watched: number;
  })[];
  viewer: { display_name: string | null; username: string | null };
  waiting: SocialRow[];
}

interface FeatureCandidate {
  backdropPath: string;
  id: number;
  media: Media;
  social: PulseRow["popular"][number] | null;
  trending: number | null;
}

type PulseShelves = Pick<
  HomeFeed,
  "lists" | "popular" | "rated" | "reviews" | "rising"
>;

const LOGLINE_LENGTH = 180;

const LOGLINE_ENOUGH_LENGTH = 80;

const EMPTY_PULSE: PulseRow = {
  counts: { events: 0, lists: 0, members: 0, reviews: 0, titles: 0 },
  lists: [],
  popular: [],
  reviewers: [],
  reviews: [],
  rising: [],
  top_rated: [],
};

const PULSE_STALE_MS = 30 * 60_000;

const PULSE_LOCK_MS = 180_000;

const FEATURE_SPARE_CANDIDATES = 2;

const FEATURE_GENRE_LIMIT = 3;

const REVIEW_LIMIT = 8;

const PICKS_MIN_TITLES = 4;

const PICKS_RANK_CONSTANT = 10;

const ROW_LIMIT = 16;

const SHOWING_LIMIT = 20;

const TRAILER_CANDIDATES = 30;

const RISING_LIMIT = 10;

const SEED_LIMIT = 3;

const THEATRES_MIN_VOTES = 25;

const SHARED_NAMES = 2;

const keyOf = (media: Media, id: number) => `${media}:${id}`;

function fuseRankings<T>(
  lists: readonly (readonly T[])[],
  key: (item: T) => string,
  k = 60,
): { item: T; score: number }[] {
  const scores = new Map<string, { item: T; score: number }>();
  for (const list of lists) {
    list.forEach((item, rank) => {
      const id = key(item);
      const entry = scores.get(id) ?? { item, score: 0 };
      entry.score += 1 / (k + rank + 1);
      scores.set(id, entry);
    });
  }
  return [...scores.values()].sort((a, b) => b.score - a.score);
}

const rotate = <T>(items: readonly T[], by: number): T[] => [
  ...items.slice(by),
  ...items.slice(0, by),
];

function takeUnseen<T extends { id: number; media: Media }>(
  items: readonly T[],
  shown: Set<string>,
  limit: number,
): T[] {
  const kept = items
    .filter((item) => !shown.has(keyOf(item.media, item.id)))
    .slice(0, limit);
  kept.forEach((item) => shown.add(keyOf(item.media, item.id)));
  return kept;
}

const featureLogline = (overview: string | null | undefined) =>
  toLogline(overview, LOGLINE_LENGTH, LOGLINE_ENOUGH_LENGTH);

const resultsOf = (
  outcome: Result<FeaturedMoviePage, TmdbError>,
): FeaturedMovie[] => (outcome.success ? outcome.data.results : []);

const toMember = (row: MemberRow): Member => ({
  avatarUrl: row.avatar_url,
  displayName: row.display_name || row.username,
  username: row.username,
});

const toTitle = (row: TitleRow): HomeTitle => ({
  backdropPath: row.backdrop_path ?? null,
  id: row.tmdb_id,
  media: row.media,
  posterPath: row.poster_path,
  title: row.title,
  year: yearOf(row.release_date),
});

const fromTmdb = (movie: FeaturedMovie): HomeTitle => ({
  backdropPath: movie.backdropPath,
  id: movie.id,
  media: "movie",
  posterPath: movie.posterPath,
  title: movie.title,
  year: movie.releaseYear,
});

const toActivity = (row: ActivityRow): ActivityEntry => ({
  action: row.action,
  at: row.at,
  author: toMember(row.author),
  id: row.id,
  rating: row.rating,
  subject: toTitle(row),
});

const firstName = (member: MemberRow) =>
  (member.display_name || member.username).split(/\s+/)[0] ?? member.username;

function suggestionReason(row: CircleRow["suggested"][number]): string {
  if (row.via.length > 0 && row.mutual >= 2) {
    const names = row.via.slice(0, SHARED_NAMES).map(firstName);
    const rest = row.mutual - names.length;
    return rest > 0
      ? `Followed by ${names.join(", ")} + ${rest}`
      : `Followed by ${names.join(" and ")}`;
  }
  if (row.shared > 0) return `${formatWhole(row.shared)} titles in common`;
  return `Followed by ${row.mutual} you follow`;
}

const toHomeMember = (
  row: PulseRow["reviewers"][number] | CircleRow["suggested"][number],
  reason: string,
): HomeMember => ({
  ...toMember(row),
  bio: row.bio,
  followers: row.followers,
  id: row.id,
  reason,
  reviews: row.reviews,
  watched: row.watched,
});

function selectMembers(
  pulse: PulseRow,
  circle: CircleRow | null,
): HomeMember[] {
  const self = circle?.viewer.username ?? null;
  const followed = new Set(circle?.followed ?? []);
  const suggested = (circle?.suggested ?? []).map((row) =>
    toHomeMember(row, suggestionReason(row)),
  );
  const taken = new Set(suggested.map((member) => member.id));
  const reviewers = pulse.reviewers
    .filter(
      (row) =>
        row.username !== self && !followed.has(row.id) && !taken.has(row.id),
    )
    .map((row) =>
      toHomeMember(row, `${formatWhole(row.likes)} likes this month`),
    );
  return [...suggested, ...reviewers].slice(0, MEMBER_LIMIT);
}

const releasedBy = (movie: FeaturedMovie) => movie.releaseDate ?? "";

const mostPopular = (
  movies: readonly FeaturedMovie[],
  keep: (movie: FeaturedMovie) => boolean,
): FeaturedMovie[] =>
  uniqueBy(movies, byId)
    .filter((movie) => movie.posterPath && keep(movie))
    .sort(byPopularity)
    .slice(0, SHOWING_LIMIT);

function pickShowing(
  playing: readonly FeaturedMovie[],
  upcoming: readonly FeaturedMovie[],
  today: string,
): { soon: FeaturedMovie[]; theatres: FeaturedMovie[] } {
  return {
    soon: mostPopular(upcoming, (movie) => releasedBy(movie) > today).sort(
      (a, b) => releasedBy(a).localeCompare(releasedBy(b)),
    ),
    theatres: mostPopular(
      playing,
      (movie) =>
        movie.voteCount >= THEATRES_MIN_VOTES && releasedBy(movie) <= today,
    ).sort((a, b) => releasedBy(b).localeCompare(releasedBy(a))),
  };
}

function mergeFeatureCandidates(
  trending: readonly { backdropPath: string | null; id: number }[],
  popular: PulseRow["popular"],
  media: Media,
): FeatureCandidate[] {
  const world: FeatureCandidate[] = trending.map((title, rank) => ({
    backdropPath: title.backdropPath ?? "",
    id: title.id,
    media,
    social: null,
    trending: rank + 1,
  }));
  const members: FeatureCandidate[] = popular
    .filter((title) => title.media === media)
    .map((title) => ({
      backdropPath: title.backdrop_path ?? "",
      id: title.tmdb_id,
      media: title.media,
      social: title,
      trending: null,
    }));
  const find = (list: FeatureCandidate[], candidate: FeatureCandidate) =>
    list.find(
      (other) => other.media === candidate.media && other.id === candidate.id,
    );

  const fused = fuseRankings([world, members], (c) => keyOf(c.media, c.id))
    .map(({ item }) => ({
      ...item,
      social: item.social ?? find(members, item)?.social ?? null,
      trending: item.trending ?? find(world, item)?.trending ?? null,
      backdropPath:
        item.backdropPath || find(members, item)?.backdropPath || "",
    }))
    .filter((candidate) => candidate.backdropPath);

  return fused.slice(0, FEATURE_LIMIT + FEATURE_SPARE_CANDIDATES);
}

type FeatureSource =
  | { media: "movie"; movie: MovieDetails }
  | { media: "series"; series: SeriesDetails };

async function toFeature(
  candidate: FeatureCandidate,
  source: FeatureSource,
): Promise<Feature | null> {
  const detail = source.media === "movie" ? source.movie : source.series;
  const backdropPath = detail.backdropPath ?? candidate.backdropPath;
  if (!backdropPath) return null;
  const { social } = candidate;
  return {
    backdropPath,
    genres: detail.genres.slice(0, FEATURE_GENRE_LIMIT).map(({ name }) => name),
    id: detail.id,
    logline: featureLogline(detail.overview),
    logo: await getTitleLogo(detail.images.logos),
    media: source.media,
    posterPath: detail.posterPath,
    runtime: detail.runtimeMinutes,
    seasons: source.media === "series" ? source.series.seasonCount : null,
    social: social
      ? {
          faces: social.faces.map(toMember),
          rating: social.rating,
          watchers: social.members,
        }
      : null,
    title: detail.title,
    trending: candidate.trending,
    year:
      source.media === "movie"
        ? source.movie.releaseYear
        : source.series.firstAirYear,
  };
}

const toListCard = (row: PulseRow["lists"][number]) => ({
  description: row.description,
  films: row.items_count,
  id: row.id,
  kind: readListKind(row.kind),
  likes: row.likes_count,
  owner: toMember(row.owner),
  previews: row.previews,
  slug: row.slug,
  title: row.title,
});

const toReview = (row: PulseRow["reviews"][number]) => ({
  author: toMember(row.author),
  content: row.content,
  createdAt: row.created_at,
  id: row.id,
  likes: row.likes_count,
  rating: row.rating,
  subject: toTitle(row),
});

const withPoster = <T extends TitleRow>(rows: readonly T[]) =>
  rows.filter((row) => row.poster_path);

function toPulseShelves(pulse: PulseRow): PulseShelves {
  const shown = new Set<string>();
  const popular = takeUnseen(
    withPoster(pulse.popular).map((row) => ({
      ...toTitle(row),
      faces: row.faces.map(toMember),
      members: row.members,
      rating: row.rating,
      watchers: row.watchers,
    })),
    shown,
    POPULAR_LIMIT,
  );
  const rising = takeUnseen(
    withPoster(pulse.rising)
      .filter((row) => row.lift >= 1)
      .map((row) => ({ ...toTitle(row), lift: row.lift, week: row.week })),
    shown,
    RISING_LIMIT,
  );

  return {
    lists: pulse.lists.map(toListCard),
    popular,
    rated: withPoster(pulse.top_rated)
      .slice(0, ROW_LIMIT)
      .sort((a, b) => b.rating - a.rating || b.ratings - a.ratings)
      .map((row) => ({
        ...toTitle(row),
        rating: row.rating,
        ratings: row.ratings,
      })),
    reviews: pulse.reviews.slice(0, REVIEW_LIMIT).map(toReview),
    rising,
  };
}

let pulseLockedUntil = 0;

async function recompute(): Promise<void> {
  if (Date.now() < pulseLockedUntil) return;
  pulseLockedUntil = Date.now() + PULSE_LOCK_MS;
  await admin().call("refresh_home_pulse");
}

function recomputeLater(): void {
  afterResponse(() =>
    recompute().catch((error: unknown) => report("Home pulse refresh", error)),
  );
}

export async function orFallback<T>(
  label: string,
  fallback: T,
  read: () => Promise<T>,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    report(label, error);
    return fallback;
  }
}

const getPulse = (media: Media): Promise<PulseRow> =>
  orFallback("Home pulse read", EMPTY_PULSE, async () => {
    const data = (await admin().call("get_home_pulse", {
      p_media: media,
    })) as PulseRow | null;
    const at = data?.computed_at ? Date.parse(data.computed_at) : NaN;
    if (!data || !Number.isFinite(at)) {
      recomputeLater();
      return EMPTY_PULSE;
    }
    if (Date.now() - at > PULSE_STALE_MS) recomputeLater();
    return { ...EMPTY_PULSE, ...data };
  });

const getCircle = (): Promise<CircleRow | null> =>
  orFallback("Home circle read", null, async () => {
    if (!(await getOptionalUser())) return null;
    const session = await getViewerSession();
    return (
      ((await session.call("get_home_circle")) as CircleRow | null) ?? null
    );
  });

const getLive = (): Promise<ActivityRow[]> =>
  orFallback(
    "Home live read",
    [],
    async () =>
      ((await admin().call("get_home_live")) as ActivityRow[] | null) ?? [],
  );

async function withoutHidden(
  pulse: PulseRow,
  live: ActivityRow[],
): Promise<{ live: ActivityRow[]; pulse: PulseRow }> {
  if (!(await getOptionalUser())) return { live, pulse };
  const names = [
    ...live.map((row) => row.author),
    ...pulse.lists.map((row) => row.owner),
    ...pulse.popular.flatMap((row) => row.faces),
    ...pulse.reviewers,
    ...pulse.reviews.map((row) => row.author),
  ].map((person) => person.username);
  const hidden = await orFallback(
    "Home hidden people read",
    new Set(names),
    async () => namesKeptFrom(await getViewerSession(), names, "hidden"),
  );
  if (hidden.size === 0) return { live, pulse };
  const shown = (person: MemberRow) => !hidden.has(person.username);
  return {
    live: live.filter((row) => shown(row.author)),
    pulse: {
      ...pulse,
      lists: pulse.lists.filter((row) => shown(row.owner)),
      popular: pulse.popular.map((row) => ({
        ...row,
        faces: row.faces.filter(shown),
      })),
      reviewers: pulse.reviewers.filter(shown),
      reviews: pulse.reviews.filter((row) => shown(row.author)),
    },
  };
}

async function getWaiting(ids: number[]): Promise<Map<number, number>> {
  if (ids.length === 0) return new Map();
  return orFallback("Home film stats read", new Map(), async () => {
    const { db } = await getViewerSession();
    const rows = await db
      .select({
        tmdbId: filmStats.tmdbId,
        watchlistCount: filmStats.watchlistCount,
      })
      .from(filmStats)
      .where(inArray(filmStats.tmdbId, ids));
    return new Map(
      rows.flatMap((row) =>
        row.tmdbId === null
          ? []
          : [[row.tmdbId, row.watchlistCount ?? 0] as const],
      ),
    );
  });
}

async function readFeatureSource({
  id,
  media,
}: FeatureCandidate): Promise<FeatureSource | null> {
  if (media === "series") {
    const outcome = await getSeriesDetails(id);
    return outcome.success ? { media, series: outcome.data } : null;
  }
  const outcome = await getMovieDetails(id);
  return outcome.success ? { media, movie: outcome.data } : null;
}

async function getFeatures(
  trending: readonly { backdropPath: string | null; id: number }[],
  pulse: PulseRow,
  media: Media,
): Promise<Feature[]> {
  const candidates = mergeFeatureCandidates(trending, pulse.popular, media);
  const features = await Promise.all(
    candidates.map(async (candidate) => {
      const source = await readFeatureSource(candidate);
      return source ? toFeature(candidate, source) : null;
    }),
  );
  return features.filter((feature) => feature !== null).slice(0, FEATURE_LIMIT);
}

interface Recommendation {
  backdropPath: string | null;
  id: number;
  posterPath: string | null;
  title: string;
  year: number | null;
}

async function recommendationsFor(seed: {
  media: Media;
  tmdb_id: number;
}): Promise<Recommendation[]> {
  const series = seed.media === "series";
  const outcome = await (series ? getSeriesDetails : getMovieDetails)(
    seed.tmdb_id,
  );
  if (!outcome.success) return [];
  const { recommendations } = outcome.data;
  const kept = series
    ? recommendations
    : await onlyFeatures<(typeof recommendations)[number]>(recommendations);
  return kept.map((title) => ({
    backdropPath: title.backdropPath,
    id: title.id,
    posterPath: title.posterPath,
    title: title.title,
    year: "firstAirYear" in title ? title.firstAirYear : title.releaseYear,
  }));
}

async function getPicks(
  circle: CircleRow,
  media: Media,
): Promise<Picks | null> {
  const ofMedia = circle.seeds.filter((seed) => seed.media === media);
  const seeds = ofMedia.slice(0, SEED_LIMIT);
  if (seeds.length === 0) return null;
  const seen = new Set([
    ...(media === "series" ? circle.seen_series : circle.seen),
    ...ofMedia.map((seed) => seed.tmdb_id),
  ]);
  const lists = (await Promise.all(seeds.map(recommendationsFor))).map(
    (recommendations) =>
      recommendations
        .filter((title) => title.posterPath && !seen.has(title.id))
        .map((title) => ({ ...title, media })),
  );
  const titles = fuseRankings(
    lists,
    (title) => keyOf(title.media, title.id),
    PICKS_RANK_CONSTANT,
  )
    .slice(0, ROW_LIMIT)
    .map(({ item }) => item);
  if (titles.length < PICKS_MIN_TITLES) return null;
  const lead = seeds.find((_, i) => lists[i]!.length > 0) ?? seeds[0]!;
  return { because: lead.title, titles };
}

const toSocial = (row: SocialRow) => ({
  ...toTitle(row),
  faces: row.faces.map(toMember),
  friends: row.friends,
  rating: row.rating ?? null,
});

async function randomBackdrop(
  id: number,
  fallback: string | null,
): Promise<string | null> {
  const images = await getSeriesImages(id).catch(() => null);
  const pool = images?.success
    ? images.data.backdrops.filter((image) => !image.language)
    : [];
  if (pool.length === 0) return fallback;
  return pool[Math.floor(Math.random() * pool.length)]!.filePath;
}

async function toContinuing(row: CircleRow["continuing"][number]) {
  const title = toTitle({ ...row, media: "series" });
  return {
    ...title,
    aired: row.aired,
    at: row.at,
    backdropPath: await randomBackdrop(row.tmdb_id, title.backdropPath),
    episode: row.episode,
    season: row.season,
    watched: row.watched,
  };
}

const toMatch = (row: CircleRow["matches"][number]) => ({
  ...toTitle(row),
  faces: row.faces.map(toMember),
  fans: row.fans,
});

async function getCircleFeed(
  circle: CircleRow | null,
  media: Media,
): Promise<Circle | null> {
  if (!circle) return null;
  const ofMode = (row: { media: Media }) => row.media === media;
  return {
    activity: circle.friends.filter(ofMode).map(toActivity),
    continuing:
      media === "series"
        ? await Promise.all(circle.continuing.map(toContinuing))
        : [],
    following: circle.following,
    library: circle.library,
    matches: circle.matches.filter(ofMode).map(toMatch),
    name: circle.viewer.display_name || circle.viewer.username || "",
    picks: await getPicks(circle, media),
    shared: circle.shared.filter(ofMode).map(toSocial),
    username: circle.viewer.username,
    waiting: circle.waiting.filter(ofMode).map(toSocial),
  };
}

type ModeShelves = Pick<
  HomeFeed,
  | "features"
  | "fresh"
  | "returning"
  | "soon"
  | "theatres"
  | "top"
  | "trailers"
  | "trending"
>;

const NO_SHELVES: ModeShelves = {
  features: [],
  fresh: [],
  returning: [],
  soon: [],
  theatres: [],
  top: [],
  trailers: [],
  trending: [],
};

const LEAD_TURN_MS = 30 * 60_000;

const shuffled = <T>(items: readonly T[]): T[] =>
  rotate(
    items,
    items.length ? Math.floor(Date.now() / LEAD_TURN_MS) % items.length : 0,
  );

async function getMovieShelves(pulse: PulseRow): Promise<ModeShelves> {
  const [week, playing, playingNext, upcoming, upcomingNext, upcomingLast] =
    await Promise.all([
      getTrendingMovies("week"),
      getMovieList("now_playing"),
      getMovieList("now_playing", { page: 2 }),
      getMovieList("upcoming"),
      getMovieList("upcoming", { page: 2 }),
      getMovieList("upcoming", { page: 3 }),
    ]);
  const { soon, theatres } = pickShowing(
    [playing, playingNext].flatMap(resultsOf),
    [upcoming, upcomingNext, upcomingLast].flatMap(resultsOf),
    toIsoDate(Date.now()),
  );
  const [features, waiting, trailers] = await Promise.all([
    getFeatures(uniqueBy(resultsOf(week), byId), pulse, "movie"),
    getWaiting([...theatres, ...soon].map((movie) => movie.id)),
    getTrailers(
      uniqueBy([...soon, ...theatres], byId)
        .sort(byPopularity)
        .slice(0, TRAILER_CANDIDATES)
        .map(fromTmdb),
    ),
  ]);
  const toShowing = (movie: FeaturedMovie): ShowingFilm => ({
    ...fromTmdb(movie),
    releaseDate: movie.releaseDate,
    waiting: waiting.get(movie.id) ?? 0,
  });
  return {
    ...NO_SHELVES,
    features: shuffled(features),
    soon: soon.map(toShowing),
    theatres: theatres.map(toShowing),
    trailers,
  };
}

async function getSeriesHome(
  pulse: PulseRow,
  following: ReadonlySet<number>,
): Promise<ModeShelves> {
  const shelves = await getSeriesShelves(following);
  const [features, trailers] = await Promise.all([
    getFeatures(shelves.trending, pulse, "series"),
    getTrailers(
      [...shelves.returning, ...shelves.trending, ...shelves.fresh]
        .filter((title) => title.backdropPath)
        .slice(0, TRAILER_CANDIDATES),
    ),
  ]);
  return { ...NO_SHELVES, ...shelves, features: shuffled(features), trailers };
}

export const getHomeFeed = perRequest(
  async (mode: HomeMode = "movies"): Promise<HomeFeed> => {
    const media = mediaOf(mode);
    const [everyones, circleRow, everyonesLive] = await Promise.all([
      getPulse(media),
      getCircle(),
      getLive(),
    ]);
    const { live, pulse } = await withoutHidden(everyones, everyonesLive);
    const following = new Set(circleRow?.continuing.map((row) => row.tmdb_id));

    const [circle, shelves] = await Promise.all([
      getCircleFeed(circleRow, media),
      mode === "series"
        ? getSeriesHome(pulse, following)
        : getMovieShelves(pulse),
    ]);

    return {
      ...toPulseShelves(pulse),
      ...shelves,
      circle,
      live: live.filter((row) => row.media === media).map(toActivity),
      members: selectMembers(pulse, circleRow),
      mode,
      pulse: pulse.counts,
    };
  },
);

export async function getPopularReviews(): Promise<HomeReview[]> {
  const [films, series] = await Promise.all(
    (["movie", "series"] as const).map(async (media) => {
      const { pulse } = await withoutHidden(await getPulse(media), []);
      return pulse.reviews
        .filter((row) => row.media === media && row.content.trim())
        .map(toReview);
    }),
  );
  const longest = Math.max(films!.length, series!.length);
  return Array.from({ length: longest }, (_, i) => [
    films![i],
    series![i],
  ]).flatMap((pair) => pair.filter((review) => review !== undefined));
}

export async function getSuggestedMembers(): Promise<HomeMember[]> {
  const [everyones, circle] = await Promise.all([
    getPulse("movie"),
    getCircle(),
  ]);
  const { pulse } = await withoutHidden(everyones, []);
  return selectMembers(pulse, circle);
}

export const reads = {
  getHomeFeed,
};
