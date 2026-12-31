import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join as join_ } from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  test,
  vi,
} from "vitest";

const ROOT = join_(import.meta.dirname, "..");
const MIGRATIONS = pathToFileURL(join_(ROOT, "backend/drizzle") + "/");
const SHEETS = {
  company: "6ac8e273acff42a3b6b3523625b75599499ad5f1",
  detail: "63e0d6a9d22a09517700ff3419da01c2a9be1658",
  home: "f1a5bee2423f5414607af21c677202dd5177b129",
  person: "1de24cd58b7db95ea9c208d4bda2c5fed127ec7a",
  account: "00323f1ec8a8161506c8b84d63b17a03024a9257",
  search: "e4dd724d64438e173a9c40725fd37fe037396e2c",
  surface: "3bcaac16704205d53954ec06a1dc948bdf17bca2",
};
const sha1 = (text: string) => createHash("sha1").update(text).digest("hex");
const urlOf = (path: string) => pathToFileURL(path).href;
const now = <T>(make: () => T): T => make();
const ENV = { ...process.env };
let mocked: string[] = [];

async function isolate(workspace: string, mocks: [string, any][]) {
  const apply = () => {
    process.chdir(join_(ROOT, workspace));
    vi.resetModules();
    for (const path of mocked) vi.doUnmock(path);
    for (const [path, factory] of mocks) vi.doMock(path, factory);
    mocked = mocks.map(([path]) => path);
  };
  apply();
  beforeAll(apply);
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    for (const key of Object.keys(process.env))
      if (!(key in ENV) && key !== "DATABASE_URL") delete process.env[key];
  });
}

describe("shared/tests/features/account", async () => {
  await isolate("shared", []);
  const { getUsernameError, normalizeUsername } =
    await import("../shared/src/features/account/model");
  const { LINK_LENGTH_MAX, normalizeLink, profileLink } =
    await import("../shared/src/features/account/links");
  const CONSTRAINT = /^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$/;

  describe("username rule", () => {
    it.each(["t", "ab", "_abc", "abc_", "a".repeat(31), "admin", ""])(
      "refuses %j with a reason",
      (value) => {
        expect(getUsernameError(normalizeUsername(value))).toBeTypeOf("string");
      },
    );

    it.each(["abc", "omer-d", "film_fan_1", "a".repeat(30)])(
      "accepts %j, as the database does",
      (value) => {
        const username = normalizeUsername(value);
        expect(getUsernameError(username)).toBeNull();
        expect(CONSTRAINT.test(username)).toBe(true);
      },
    );

    it("names the length for a single letter", () => {
      expect(getUsernameError("t")).toBe(
        "Usernames need at least 3 characters",
      );
    });

    it("folds what it can into the allowed set", () => {
      expect(normalizeUsername("  Ömer D ")).toBe("omer-d");
    });
  });

  describe("profile links", () => {
    it.each([
      ["instagram.com/omer", "https://instagram.com/omer"],
      ["  https://x.com/omer ", "https://x.com/omer"],
      ["http://example.com", "http://example.com/"],
    ])("reads %j", (value, url) => {
      expect(normalizeLink(value)).toBe(url);
    });

    it.each([
      "",
      "omer",
      "javascript:alert(1)",
      "javascript://example.com/%0aalert(1)",
      "ftp://example.com",
      "https://user:pass@example.com",
      "http://127.0.0.1",
      `example.com/${"a".repeat(LINK_LENGTH_MAX)}`,
    ])("refuses %j", (value) => {
      expect(normalizeLink(value)).toBeNull();
    });

    it("writes only what the database accepts", () => {
      const url = normalizeLink("example.com/a b");
      expect(url).toMatch(/^https?:\/\/[^\s]{1,200}$/);
    });

    it("knows a site by its host, and nothing that only looks like it", () => {
      expect(profileLink("https://www.instagram.com/omer")?.label).toBe(
        "Instagram",
      );
      expect(profileLink("https://open.spotify.com/user/omer")?.label).toBe(
        "Spotify",
      );
      expect(profileLink("https://notx.com/omer")).toMatchObject({
        label: "notx.com",
        site: false,
      });
    });
  });
});

describe("shared/tests/features/diary", async () => {
  await isolate("shared", []);
  const { episodeRanges, isCounted, isFinished, seasonStretches } =
    await import("../shared/src/features/diary/model");
  const at = (
    seasonNumber: number,
    episodeNumber: number,
    watchedOn = "2026-08-14",
  ) => ({ episodeNumber, seasonNumber, watchedOn });

  describe("series journeys", () => {
    it("splits a season into this month and earlier", () => {
      expect(
        seasonStretches(
          [at(2, 4), at(2, 3), at(2, 3)],
          [at(2, 1), at(2, 3), at(1, 9)],
          new Map([[2, 10]]),
        ),
      ).toEqual([
        {
          before: [1, 2],
          finishedOn: null,
          now: [3, 4],
          season: 2,
          total: 10,
          undated: 1,
        },
      ]);
    });

    it("never draws a season shorter than what was watched", () => {
      const [stretch] = seasonStretches([at(1, 12)], [], new Map());
      expect(stretch?.total).toBe(12);
    });

    it("finishes a season marked all at once on the day of its last episode", () => {
      const seasons = seasonStretches([at(1, 10)], [], new Map([[1, 10]]));
      expect(seasons[0]).toMatchObject({
        finishedOn: "2026-08-14",
        undated: 9,
      });
      expect(isFinished(seasons[0]!)).toBe(true);
      expect(isCounted({ seasons })).toBe(false);
    });

    it("takes a season as finished once a later one is reached", () => {
      const seasons = seasonStretches(
        [at(1, 9), at(2, 1)],
        [],
        new Map([
          [1, 10],
          [2, 10],
        ]),
      );
      expect(seasons.map(isFinished)).toEqual([true, false]);
      expect(seasons[0]?.finishedOn).toBeNull();
    });

    it("counts episodes only when each has a day", () => {
      const seasons = seasonStretches(
        [at(1, 2), at(1, 3)],
        [at(1, 1)],
        new Map([[1, 10]]),
      );
      expect(isFinished(seasons[0]!)).toBe(false);
      expect(isCounted({ seasons })).toBe(true);
    });

    it("joins consecutive episodes into ranges", () => {
      expect(episodeRanges([1, 2, 3, 5, 8, 9])).toBe("E1–E3, E5, E8–E9");
    });
  });
});

describe("shared/tests/features/focus", async () => {
  await isolate("shared", []);
  const { CENTRE, FOCUS_HEIGHT, FOCUS_WIDTH, focusOf } =
    await import("../shared/src/features/detail/focus");
  const picture = (from = 0, to = 0): number[] =>
    Array.from({ length: FOCUS_WIDTH * FOCUS_HEIGHT }, (_, at) => {
      const x = at % FOCUS_WIDTH;
      const y = Math.floor(at / FOCUS_WIDTH);
      const drawn = x >= from && x < to && (x + y) % 2 === 0;
      return Array<number>(3).fill(drawn ? 220 : 90);
    }).flat();

  describe("focusOf", () => {
    it("looks at the middle where there is nothing to choose", () => {
      expect(focusOf(picture())).toBe(CENTRE);
      expect(focusOf(picture(0, FOCUS_WIDTH))).toBe(CENTRE);
    });

    it("stays with what is in the middle", () => {
      expect(focusOf(picture(27, 37))).toBe(CENTRE);
    });

    it("goes to a figure at a side", () => {
      expect(focusOf(picture(8, 18))).toBeLessThan(0.3);
      expect(focusOf(picture(46, 56))).toBeGreaterThan(0.7);
    });
  });
});

describe("shared/tests/features/headline", async () => {
  await isolate("shared", []);
  const { nameSpan, partName } =
    await import("../shared/src/features/person/headline");
  describe("a name on two sides of a portrait", () => {
    test("parts where its two sides are most alike in width", () => {
      expect(partName("Christopher Nolan")).toEqual(["Christopher", "Nolan"]);
      expect(partName("Philip Seymour Hoffman")).toEqual([
        "Philip Seymour",
        "Hoffman",
      ]);
      expect(partName("Robert Downey Jr.")).toEqual(["Robert", "Downey Jr."]);
      expect(partName("  Daniel   Day-Lewis ")).toEqual([
        "Daniel",
        "Day-Lewis",
      ]);
    });

    test("a name of one word does not part", () => {
      expect(partName("Zendaya")).toBeNull();
      expect(partName("黒澤明")).toBeNull();
    });

    test("its width is that of Zuume's capitals, accents or not", () => {
      expect(nameSpan("Christopher")).toBeCloseTo(3.76, 1);
      expect(nameSpan("Chalamet")).toBeCloseTo(2.95, 1);
      expect(nameSpan("Timothée")).toBeCloseTo(nameSpan("Timothee"), 5);
      expect(nameSpan("黒澤明")).toBeGreaterThanOrEqual(3);
    });
  });
});

describe("shared/tests/features/home", async () => {
  await isolate("shared", []);
  const { forYouTabs, pickReviews, tvTabs, unseenFirst } =
    await import("../shared/src/features/home/model");
  const title = (id: number): HomeTitle => ({
    backdropPath: null,
    id,
    media: "movie",
    posterPath: null,
    title: `Title ${id}`,
    year: 2020,
  });

  const entry = (id: number): ActivityEntry => ({
    action: "watched",
    at: "2026-12-01T00:00:00Z",
    author: { avatarUrl: null, displayName: "A", username: "a" },
    id: String(id),
    rating: null,
    subject: title(id),
  });

  const social = (n: number): SocialTitle[] =>
    Array.from({ length: n }, (_, i) => ({
      ...title(i),
      faces: [],
      friends: 1,
      rating: null,
    }));

  const matches = (n: number): MatchTitle[] =>
    Array.from({ length: n }, (_, i) => ({ ...title(i), faces: [], fans: 1 }));

  const many = <T>(n: number, make: (i: number) => T): T[] =>
    Array.from({ length: n }, (_, i) => make(i));

  const circle = (over: Partial<Circle> = {}): Circle => ({
    activity: [],
    continuing: [],
    following: 0,
    library: null,
    matches: [],
    name: "Ömer",
    picks: null,
    shared: [],
    username: "omer",
    waiting: [],
    ...over,
  });

  const feed = (over: Partial<HomeFeed> = {}): HomeFeed => ({
    circle: null,
    features: [],
    fresh: [],
    lists: [],
    live: [],
    members: [],
    mode: "movies",
    popular: [],
    pulse: { events: 0, lists: 0, members: 0, reviews: 0, titles: 0 },
    rated: [],
    returning: [],
    reviews: [],
    rising: [],
    soon: [],
    theatres: [],
    top: [],
    trailers: [],
    trending: [],
    ...over,
  });

  describe("forYouTabs", () => {
    it("gives a guest with four live entries just happening now", () => {
      expect(forYouTabs(feed({ live: many(4, entry) }))).toEqual(["now"]);
    });

    it("starts a member with thin friends activity on happening now", () => {
      const f = feed({
        circle: circle({ activity: many(3, entry) }),
        live: many(5, entry),
      });
      expect(forYouTabs(f)[0]).toBe("now");
    });

    it("starts a member with enough friends activity on friends", () => {
      const f = feed({
        circle: circle({ activity: many(4, entry) }),
        live: many(5, entry),
      });
      expect(forYouTabs(f)).toEqual(["friends"]);
    });

    it("leaves out a source with fewer than four titles", () => {
      const f = feed({ circle: circle({ shared: social(1) }) });
      expect(forYouTabs(f)).not.toContain("shared");
    });

    it("keeps the source order", () => {
      const f = feed({
        circle: circle({
          activity: many(4, entry),
          matches: matches(4),
          picks: { because: "X", titles: many(4, title) },
          shared: social(4),
          waiting: social(4),
        }),
      });
      expect(forYouTabs(f)).toEqual([
        "friends",
        "waiting",
        "shared",
        "matches",
        "picks",
      ]);
    });
  });

  describe("tvTabs", () => {
    it("is empty in movies mode", () => {
      expect(tvTabs(feed({ fresh: [] }))).toEqual([]);
    });

    it("keeps only the tabs with three entries", () => {
      const f = feed({
        fresh: many(3, (i) => ({
          ...title(i),
          airDate: "2026-12-01",
          episode: 1,
          following: false,
          name: null,
          season: 1,
        })),
        mode: "series",
        returning: many(2, (i) => ({
          ...title(i),
          airDate: "2027-01-01",
          episode: 1,
          kind: "return" as const,
          season: 2,
        })),
      });
      expect(tvTabs(f)).toEqual(["fresh"]);
    });
  });

  describe("titles the page shows elsewhere", () => {
    it("go to the end, both parts in their own order", () => {
      const ids = unseenFirst([1, 2, 3, 4].map(title), [
        title(1),
        title(3),
        { ...title(2), media: "series" },
      ]).map(({ id }) => id);
      expect(ids).toEqual([2, 4, 1, 3]);
    });
  });

  describe("the reviews of the home page", () => {
    const review = (id: number, content = "Good."): HomeReview => ({
      author: { avatarUrl: null, displayName: "A", username: "a" },
      content,
      createdAt: "2026-12-01T00:00:00Z",
      id: `${id}:${content}`,
      likes: 1,
      rating: null,
      subject: title(id),
    });
    const idsOf = (reviews: HomeReview[]) =>
      pickReviews(reviews).map(({ subject }) => subject.id);

    it("show each title once, and none without words", () => {
      expect(idsOf([review(1), review(1, "Again."), review(2, " ")])).toEqual([
        1,
      ]);
    });

    it("fill whole rows", () => {
      expect(idsOf([1, 2, 3, 4, 5].map((id) => review(id)))).toEqual([1, 2, 3]);
      expect(idsOf([1, 2, 3, 4, 5, 6, 7].map((id) => review(id)))).toHaveLength(
        6,
      );
    });
  });
});

describe("shared/tests/features/log/progress", async () => {
  await isolate("shared", []);
  const {
    cursorBefore,
    currentViewing,
    cursorFor,
    isComplete,
    isWatched,
    percent,
    ringState,
    watchedCount,
  } = await import("../shared/src/features/log/series/progress");
  const aired: Aired[] = [
    { season: 1, episode: 1, airDate: "2020-01-01" },
    { season: 1, episode: 2, airDate: "2020-01-08" },
    { season: 1, episode: 3, airDate: "2020-01-15" },
    { season: 2, episode: 1, airDate: "2021-01-01" },
    { season: 2, episode: 2, airDate: "2021-01-08" },
  ];

  describe("series progress", () => {
    it("counts from the cursor", () => {
      expect(watchedCount(aired, null)).toBe(0);
      expect(percent(aired, null)).toBe(0);
      expect(percent(aired, { season: 2, episode: 2 })).toBe(100);
      expect(percent(aired, { season: 1, episode: 3 })).toBe(60);
      expect(isComplete(aired, { season: 2, episode: 2 })).toBe(true);
      expect(isComplete(aired, { season: 2, episode: 1 })).toBe(false);
    });

    it("moves the cursor by scope", () => {
      expect(
        cursorFor(aired, { kind: "episode", season: 2, episode: 1 }),
      ).toEqual({
        season: 2,
        episode: 1,
      });
      expect(cursorFor(aired, { kind: "season", season: 1 })).toEqual({
        season: 1,
        episode: 3,
      });
      expect(cursorFor(aired, { kind: "series" })).toEqual({
        season: 2,
        episode: 2,
      });
      expect(() =>
        cursorFor(aired, { kind: "episode", season: 9, episode: 1 }),
      ).toThrow(RangeError);
    });

    it("unmarking moves the cursor to just before the episode", () => {
      expect(cursorBefore(aired, 1, 1)).toBeNull();
      expect(cursorBefore(aired, 1, 2)).toEqual({ season: 1, episode: 1 });
      expect(cursorBefore(aired, 2, 1)).toEqual({ season: 1, episode: 3 });
    });

    it("knows which episodes are watched", () => {
      const cursor = { season: 1, episode: 3 };
      expect(isWatched(cursor, 1, 2)).toBe(true);
      expect(isWatched(cursor, 2, 1)).toBe(false);
      expect(isWatched(null, 1, 1)).toBe(false);
    });

    it("copes with a series that has nothing aired", () => {
      expect(percent([], null)).toBe(0);
      expect(isComplete([], null)).toBe(false);
    });
  });

  describe("ringState", () => {
    const season1 = aired.filter((a) => a.season === 1);

    it("is null with no aired episodes or nothing watched", () => {
      expect(ringState([], { season: 1, episode: 1 })).toBeNull();
      expect(ringState(season1, null)).toBeNull();
    });

    it("is null when the cursor is before the season", () => {
      const season2 = aired.filter((a) => a.season === 2);
      expect(ringState(season2, { season: 1, episode: 3 })).toBeNull();
    });

    it("reports a percent while partway", () => {
      expect(ringState(season1, { season: 1, episode: 1 })).toEqual({
        done: false,
        percent: 33,
      });
    });

    it("is done at 100 when the cursor is past the season", () => {
      expect(ringState(season1, { season: 2, episode: 1 })).toEqual({
        done: true,
        percent: 100,
      });
    });
  });

  describe("the viewing under way", () => {
    const at = (season: number, episode: number) => ({ episode, season });

    it("ends where the entries stop going back", () => {
      expect(currentViewing([at(1, 2), at(1, 1), at(2, 2), at(1, 3)])).toEqual([
        at(1, 2),
        at(1, 1),
      ]);
    });

    it("ends at the same episode watched before", () => {
      expect(currentViewing([at(2, 2), at(2, 2)])).toEqual([at(2, 2)]);
    });

    it("is everything when there is one, and nothing without entries", () => {
      expect(currentViewing([at(2, 1), at(1, 3)])).toHaveLength(2);
      expect(currentViewing([])).toEqual([]);
    });
  });
});

describe("shared/tests/features/log/release-day", async () => {
  await isolate("shared", []);
  const { filmDays, watchedOnFor } =
    await import("../shared/src/features/log/model");
  const { FINISHED_DAYS, firstDayFor, REACHED_DAYS, releaseDayOf } =
    await import("../shared/src/features/log/series/model");
  const season = (number: number, days: readonly string[]): SeasonCard => ({
    episodes: days.map((airDate, index) => ({
      airDate,
      name: `Episode ${index + 1}`,
      number: index + 1,
      still: null,
    })),
    name: `Season ${number}`,
    season: number,
    still: null,
  });

  const seasons = [
    season(1, ["2016-07-15", "2016-07-22"]),
    season(2, ["2017-10-27", "2017-11-03"]),
  ];
  const today = "2026-12-29";

  const keys = (input: Omit<Parameters<typeof filmDays>[0], "today">) =>
    filmDays({ ...input, today }).map(({ key }) => key);

  describe("a film's release date", () => {
    const releaseDate = "2026-05-14";

    it("is the day it is logged on", () => {
      expect(
        watchedOnFor("release", { chosen: today, releaseDate, today }),
      ).toBe(releaseDate);
    });

    it("is offered only when it is known", () => {
      const film = { lastWatchedOn: null, watched: false };
      expect(keys({ ...film, releaseDate })).toContain("release");
      expect(keys({ ...film, releaseDate: null })).not.toContain("release");
    });

    it("is offered only for a year", () => {
      const film = { lastWatchedOn: null, watched: false };
      expect(keys({ ...film, releaseDate: "2025-12-29" })).toContain("release");
      expect(keys({ ...film, releaseDate: "2025-12-28" })).toEqual([
        "now",
        "choose",
        "none",
      ]);
      expect(keys({ ...film, releaseDate: "1972-03-14" })).not.toContain(
        "release",
      );
    });

    it("is not offered for a rewatch after a later day", () => {
      const seen = { releaseDate, watched: true };
      expect(keys({ ...seen, lastWatchedOn: "2026-08-01" })).toEqual([
        "now",
        "choose",
      ]);
      expect(keys({ ...seen, lastWatchedOn: null })).toContain("release");
      expect(keys({ ...seen, lastWatchedOn: releaseDate })).toContain(
        "release",
      );
    });
  });

  describe("the earliest day of a series mark", () => {
    it("is that of the last episode it reaches", () => {
      expect(
        releaseDayOf(seasons, { episode: 1, kind: "episode", season: 2 }),
      ).toBe("2017-10-27");
      expect(releaseDayOf(seasons, { kind: "season", season: 1 })).toBe(
        "2016-07-22",
      );
      expect(releaseDayOf(seasons, { kind: "series" })).toBe("2017-11-03");
    });

    it("is unknown without its episodes", () => {
      expect(releaseDayOf([], { kind: "series" })).toBeNull();
      expect(
        releaseDayOf(seasons, { episode: 9, kind: "episode", season: 1 }),
      ).toBeNull();
    });
  });

  describe("the day a series mark starts out with", () => {
    it("is today for an episode, and none for what takes longer than a day", () => {
      expect(firstDayFor({ episode: 1, kind: "episode", season: 1 })).toBe(
        "now",
      );
      expect(firstDayFor({ kind: "season", season: 1 })).toBe("none");
      expect(firstDayFor({ kind: "series" })).toBe("none");
    });

    it("is never the release date", () => {
      for (const days of [FINISHED_DAYS, REACHED_DAYS]) {
        expect(days.map(({ key }) => key)).toEqual(["now", "choose", "none"]);
      }
    });
  });
});

describe("shared/tests/features/log/series-model", async () => {
  await isolate("shared", []);
  const { PROGRESS_SCOPE, RATING_SCOPE } =
    await import("@guffin/shared/features/log/series/model");
  describe("an episode", () => {
    const episode = { episode: 2, kind: "episode", season: 1 };

    it("can be watched but not rated", () => {
      expect(PROGRESS_SCOPE.safeParse(episode).success).toBe(true);
      expect(RATING_SCOPE.safeParse(episode).success).toBe(false);
    });
  });
});

describe("shared/tests/features/makers", async () => {
  await isolate("shared", []);
  const { mainNetwork, mainStudio } =
    await import("../shared/src/features/detail/makers");
  const maker = (
    id: number,
    name: string,
    logoPath: string | null = "/a.png",
  ) => ({
    id,
    logoPath,
    name,
  });

  describe("mainStudio", () => {
    test("a studio people know goes before whoever is listed first", () => {
      const matrix = [
        maker(79, "Village Roadshow Pictures"),
        maker(372, "Groucho II Film Partnership", null),
        maker(174, "Warner Bros. Pictures"),
      ];
      expect(mainStudio(matrix)?.name).toBe("Warner Bros. Pictures");
    });

    test("of two known studios the first listed wins", () => {
      const titanic = [
        maker(4, "Paramount Pictures"),
        maker(25, "20th Century Fox"),
      ];
      expect(mainStudio(titanic)?.name).toBe("Paramount Pictures");
    });

    test("without one, the first with a logo, then the first at all", () => {
      const bare = maker(900001, "Bare", null);
      const drawn = maker(900002, "Drawn");
      expect(mainStudio([bare, drawn])).toBe(drawn);
      expect(mainStudio([bare])).toBe(bare);
      expect(mainStudio([])).toBeNull();
    });
  });

  describe("mainNetwork", () => {
    test("the first with a logo, then the first at all", () => {
      const bare = maker(1, "Bare", null);
      const drawn = maker(2, "Drawn");
      expect(mainNetwork([bare, drawn])).toBe(drawn);
      expect(mainNetwork([bare])).toBe(bare);
      expect(mainNetwork([])).toBeNull();
    });
  });
});

describe("shared/tests/features/person", async () => {
  await isolate("shared", []);
  const {
    getAges,
    getDecades,
    getFilms,
    getReleased,
    getSeries,
    getUpcoming,
    rankFilms,
  } = await import("../shared/src/features/person/credits");
  const { dockLine } = await import("../shared/src/features/person/model");
  const { personDetailsSchema } =
    await import("../shared/src/lib/tmdb.schemas");
  const film = (id: number, vote_count: number, over: object = {}) => ({
    credit_id: `f${id}`,
    department: "Directing",
    genre_ids: [18],
    id,
    job: "Director",
    poster_path: "/p.jpg",
    release_date: `${2000 + id}-01-01`,
    title: `Film ${id}`,
    vote_count,
    ...over,
  });

  const show = (id: number, vote_count: number, over: object = {}) => ({
    character: "Walter",
    credit_id: `s${id}`,
    episode_count: 10,
    first_air_date: "2010-01-01",
    genre_ids: [18],
    id,
    name: `Show ${id}`,
    poster_path: "/p.jpg",
    vote_count,
    ...over,
  });

  const person = (over: object) =>
    personDetailsSchema.parse({
      id: 1,
      known_for_department: "Directing",
      name: "Martin Scorsese",
      ...over,
    });

  describe("rankFilms", () => {
    it("puts known films first and shorts nobody rated last, dropping none", () => {
      const crew = [
        film(1, 2),
        film(2, 20000),
        film(3, 250),
        film(4, 9000),
        film(5, 500, { poster_path: null }),
      ];
      const films = getReleased(getFilms(person({ movie_credits: { crew } })));
      expect(rankFilms(films).map((entry) => entry.id)).toEqual([
        2, 4, 3, 1, 5,
      ]);
    });
  });

  describe("getSeries", () => {
    it("puts real work first, guest spots next and what is not out last", () => {
      const series = getSeries(
        person({
          known_for_department: "Acting",
          tv_credits: {
            cast: [
              show(1, 9000, { character: "", episode_count: 1 }),
              show(2, 8000, { episode_count: 1 }),
              show(4, 100),
              show(5, 0),
              show(6, 6000, { first_air_date: "" }),
            ],
          },
        }),
      );
      expect(series.map((entry) => entry.id)).toEqual([4, 2, 1, 6, 5]);
    });

    it("leaves out an actor's visits as themselves and what they produced", () => {
      const series = getSeries(
        person({
          known_for_department: "Acting",
          tv_credits: {
            cast: [
              show(1, 9000, { character: "Martin Scorsese", episode_count: 1 }),
              show(2, 9000, { character: "Self - Guest" }),
              show(3, 9000, { character: "Narrator", genre_ids: [99] }),
              show(4, 9000, { character: "Narrator", genre_ids: [99, 10768] }),
              show(5, 9000, { character: "Harry Selfridge", genre_ids: [18] }),
              show(7, 9000, { character: "Narrator (voice)", genre_ids: [] }),
            ],
            crew: [show(6, 9000, { job: "Executive Producer" })],
          },
        }),
      );
      expect(series.map((entry) => entry.id)).toEqual([5]);
    });

    it("shows a director's own series alone", () => {
      const series = getSeries(
        person({
          tv_credits: {
            cast: [show(1, 9000)],
            crew: [
              show(2, 1400, { episode_count: 1, job: "Director" }),
              show(3, 9000, { job: "Executive Producer" }),
            ],
          },
        }),
      );
      expect(series.map((entry) => entry.id)).toEqual([2]);
    });
  });

  describe("getFilms", () => {
    it("shows what an actor played in, not what they produced or visited", () => {
      const films = getFilms(
        actor([
          part(1, "2010-01-01", "Tom"),
          part(2, "2011-01-01", "Self", { genre_ids: [99] }),
          part(3, "2012-01-01", "Bar Guest (uncredited)"),
          part(4, "2013-01-01", "Harry Selfridge"),
        ]),
      );
      expect(films.map((entry) => entry.id)).toEqual([1, 4]);
      const producer = actor([], {
        movie_credits: { crew: [film(9, 500, { job: "Producer" })] },
      });
      expect(getFilms(producer)).toEqual([]);
    });

    it("shows what an actor is seen in, not what they voice", () => {
      const drawn = { genre_ids: [16] };
      const cast = [
        part(1, "2010-01-01", "Tom"),
        part(2, "2011-01-01", "Ann / Fox (voice)", drawn),
        part(3, "2012-01-01", "Bert (voice)", drawn),
        part(3, "2012-01-01", "Bert", { ...drawn, credit_id: "c3b" }),
        part(4, "2013-01-01", "Groot (voice)"),
        part(5, "2014-01-01", "Coach on The Voice"),
        part(6, "2015-01-01", "Ned", drawn),
        part(7, "2016-01-01", "Joe"),
      ];
      expect(getFilms(actor(cast)).map(({ id }) => id)).toEqual([1, 5, 6, 7]);
    });

    it("keeps the voices of whom voices are the work", () => {
      const films = getFilms(
        actor([
          part(1, "2010-01-01", "Megatron (voice)", { genre_ids: [16] }),
          part(2, "2011-01-01", "Fred (voice)", { genre_ids: [16] }),
          part(3, "2012-01-01", "Tom"),
        ]),
      );
      expect(films.map(({ id }) => id)).toEqual([1, 2, 3]);
    });

    it("shows what a director directed, not what they wrote or were seen in", () => {
      const films = getFilms(
        person({
          movie_credits: {
            cast: [part(1, "2010-01-01", "Man in Bar")],
            crew: [
              film(2, 500),
              film(3, 500, { department: "Writing", job: "Writer" }),
              film(4, 500, { department: "Production", job: "Producer" }),
            ],
          },
        }),
      );
      expect(films.map((entry) => entry.id)).toEqual([2]);
    });
  });

  const part = (
    id: number,
    release_date: string,
    character: string,
    over: object = {},
  ) => ({
    backdrop_path: `/b${id}.jpg`,
    character,
    credit_id: `c${id}`,
    genre_ids: [18],
    id,
    order: 0,
    poster_path: "/p.jpg",
    release_date,
    title: `Film ${id}`,
    vote_count: 5000,
    ...over,
  });

  const actor = (cast: object[], over: object = {}) =>
    person({
      birthday: "1990-06-15",
      known_for_department: "Acting",
      movie_credits: { cast },
      name: "Some Actor",
      ...over,
    });

  const now = new Date("2026-06-01T00:00:00Z");
  const ages = (...args: Parameters<typeof actor>) =>
    getAges(actor(...args), now);

  describe("rankFilms by standing", () => {
    it("puts a lead before a small part in a better known film", () => {
      const films = getFilms(
        actor([
          part(1, "2014-01-01", "Tom", { order: 14, vote_count: 38000 }),
          part(2, "2017-01-01", "Elio", { vote_count: 12000 }),
        ]),
      );
      expect(rankFilms(films).map((film) => film.id)).toEqual([2, 1]);
    });
  });

  describe("getAges", () => {
    it("gives how old they were on the day a film came out, first film first", () => {
      const shown = ages([
        part(3, "2020-06-15", "C"),
        part(1, "2010-06-14", "A"),
        part(2, "2015-06-15", "B"),
      ]);
      expect(
        shown.map(({ figure, kind, work }) => [work.id, figure, kind]),
      ).toEqual([
        [1, 19, "age"],
        [2, 25, "age"],
        [3, 30, "age"],
      ]);
    });

    it("leaves nothing of a short career out, whatever is known of it", () => {
      const shown = ages([
        part(1, "2010-01-01", "Tom"),
        part(2, "2010-03-01", "Tom"),
        part(3, "2013-01-01", "Fox", { backdrop_path: null }),
        part(4, "2014-01-01", "Ned", { vote_count: 0 }),
        part(5, "2030-01-01", "Ann"),
        part(6, "", "Joe"),
      ]);
      expect(shown.map(({ work }) => work.id)).toEqual([1, 2, 3, 4]);
    });

    it("keeps the best known of a long career in order, all of one age too", () => {
      const shown = ages(
        Array.from({ length: 40 }, (_, at) =>
          part(
            at + 1,
            `${2000 + Math.floor(at / 2)}-0${1 + (at % 2)}-01`,
            "Tom",
            {
              backdrop_path: at === 39 ? null : "/b.jpg",
              vote_count: 100 + at * 100,
            },
          ),
        ),
      );
      expect(shown.map(({ work }) => work.id)).toEqual([
        28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39,
      ]);
    });

    it("puts a series they led before a lesser film, and a guest spot after", () => {
      const films = Array.from({ length: 12 }, (_, at) =>
        part(at + 1, `${2010 + at}-01-01`, "Tom", {
          vote_count: at === 0 ? 1000 : 5000,
        }),
      );
      const series = (id: number, episode_count: number) =>
        show(id, 4500, {
          backdrop_path: `/s${id}.jpg`,
          episode_count,
          first_air_date: "2014-02-01",
        });
      const shown = ages(films, {
        tv_credits: { cast: [series(50, 8), series(51, 1)] },
      });
      expect(shown.map(({ work }) => work.id)).toEqual([
        2, 3, 4, 5, 50, 6, 7, 8, 9, 10, 11, 12,
      ]);
    });

    it("counts a series from their own first episode, guest or not", () => {
      const series = (id: number, over: object) =>
        show(id, 9000, { backdrop_path: `/s${id}.jpg`, ...over });
      const shown = ages(
        [part(1, "2010-01-01", "A"), part(2, "2024-01-01", "B")],
        {
          tv_credits: {
            cast: [
              series(1, {
                character: "Thomas",
                episode_count: 36,
                first_air_date: "2005-01-01",
                first_credit_air_date: "2017-01-01",
              }),
              series(3, {
                character: "Bar Owner",
                episode_count: 1,
                first_air_date: "2020-01-01",
              }),
            ],
          },
        },
      );
      expect(
        shown.map(({ figure, work }) => [work.media, work.id, figure]),
      ).toEqual([
        ["movie", 1, 19],
        ["series", 1, 26],
        ["series", 3, 29],
        ["movie", 2, 33],
      ]);
    });

    it("gives the year without a birthday, and after a death", () => {
      const cast = [
        part(1, "2010-01-01", "A"),
        part(2, "2014-01-01", "B"),
        part(3, "2018-01-01", "C"),
      ];
      expect(ages(cast, { birthday: null }).map((age) => age.figure)).toEqual([
        2010, 2014, 2018,
      ]);
      expect(
        ages(cast, { deathday: "2016-01-01" }).map(({ figure, kind }) => [
          figure,
          kind,
        ]),
      ).toEqual([
        [19, "age"],
        [23, "age"],
        [2018, "year"],
      ]);
    });

    it("is empty with fewer than three works", () => {
      expect(
        ages([
          part(1, "2010-01-01", "A"),
          part(2, "2014-01-01", "B"),
          part(3, "2030-01-01", "C"),
        ]),
      ).toEqual([]);
    });
  });

  describe("getDecades and getUpcoming", () => {
    const films = getFilms(
      actor([
        part(1, "1999-12-31", "A"),
        part(2, "2000-01-01", "B", { vote_count: 100 }),
        part(3, "2004-01-01", "C", { poster_path: null }),
        part(4, "2005-01-01", "D"),
        part(5, "2030-01-01", "E"),
        part(6, "", "F"),
        part(7, "2027-01-01", "G"),
      ]),
    );

    it("groups what is out by decade, the last first, leaving none out", () => {
      const decades = getDecades(getReleased(films, now));
      expect(
        decades.map(({ films, label }) => [
          label,
          films.map((film) => film.id),
        ]),
      ).toEqual([
        ["2000s", [4, 2, 3]],
        ["1990s", [1]],
      ]);
    });

    it("puts what comes first first, and what has no day last", () => {
      expect(getUpcoming(films, now).map((film) => film.id)).toEqual([7, 5, 6]);
    });
  });

  describe("the line in the dock", () => {
    const now = new Date("2026-12-27T00:00:00Z");
    const actor = {
      birthday: "1940-04-25",
      deathday: null,
      knownForDepartment: "Acting",
    };

    it("says what they do, in how many films and how old they are", () => {
      expect(dockLine(actor, 65, now)).toBe("Actor · 65 films · Aged 86");
    });

    it("says how old they were when they died", () => {
      expect(dockLine({ ...actor, deathday: "2020-01-01" }, 1, now)).toBe(
        "Actor · 1 film · Died aged 79",
      );
    });

    it("leaves out what is not known", () => {
      expect(dockLine({ ...actor, birthday: null }, 0, now)).toBe("Actor");
    });
  });
});

describe("shared/tests/features/series.rules", async () => {
  await isolate("shared", []);
  const { isSeries, isSeriesAtSight } =
    await import("../shared/src/lib/tmdb.rules");
  const DRAMA = 18;
  const COMEDY = 35;
  const DOCUMENTARY = 99;
  const NEWS = 10763;
  const REALITY = 10764;
  const TALK = 10767;

  const facts = (over: Partial<SeriesFacts>): SeriesFacts => ({
    episodes: 10,
    format: "Scripted",
    genreIds: [DRAMA],
    minutes: 50,
    title: "A Series",
    ...over,
  });

  const row = (over: object) =>
    isSeriesAtSight({
      genreIds: [DRAMA],
      title: "A Series",
      voteCount: 900,
      ...over,
    });

  describe("isSeries", () => {
    it("leaves out a few minutes made to go with a series", () => {
      expect(isSeries(facts({ episodes: 5, minutes: 3 }))).toBe(false);
      expect(isSeries(facts({ episodes: 6, minutes: 9 }))).toBe(false);
    });

    it("keeps short episodes when there are many, and long ones when few", () => {
      expect(isSeries(facts({ episodes: 154, minutes: 7 }))).toBe(true);
      expect(isSeries(facts({ episodes: 10, minutes: 6 }))).toBe(true);
      expect(isSeries(facts({ episodes: 1, minutes: 45 }))).toBe(true);
      expect(isSeries(facts({ episodes: 2, minutes: 15 }))).toBe(true);
    });

    it("keeps one whose length is not known, as most to come", () => {
      expect(isSeries(facts({ episodes: 0, minutes: null }))).toBe(true);
    });

    it("leaves out shows, but not what is played and only filed as one", () => {
      for (const format of ["News", "Reality", "Talk Show"])
        expect(isSeries(facts({ format, genreIds: [COMEDY] }))).toBe(false);
      expect(isSeries(facts({ genreIds: [REALITY] }))).toBe(false);
      expect(
        isSeries(facts({ format: "Talk Show", genreIds: [TALK, DOCUMENTARY] })),
      ).toBe(false);
      expect(isSeries(facts({ genreIds: [COMEDY, NEWS] }))).toBe(true);
    });

    it("keeps documentaries, though filed under reality, too", () => {
      for (const genreIds of [[DOCUMENTARY], [DOCUMENTARY, REALITY]])
        expect(isSeries(facts({ format: "Documentary", genreIds }))).toBe(true);
    });
  });

  describe("isSeriesAtSight", () => {
    it("knows extras by their name", () => {
      expect(row({ title: "The Walking Dead: Webisodes" })).toBe(false);
      expect(row({ title: "Bluey Minisodes" })).toBe(false);
      expect(row({ originalTitle: "Minisodes", title: "Kısalar" })).toBe(false);
    });

    it("takes making of and awards for extras only where nothing is played", () => {
      expect(row({ genreIds: [], title: "X: Behind the Scenes" })).toBe(false);
      expect(row({ title: "Behind the Scenes" })).toBe(true);
      expect(row({ title: "Interview with the Vampire" })).toBe(true);
    });

    it("asks for details when few know it or its genres disagree", () => {
      expect(row({})).toBe(true);
      expect(row({ voteCount: 1 })).toBeNull();
      expect(row({ genreIds: [COMEDY, TALK] })).toBeNull();
      expect(row({ genreIds: [REALITY] })).toBe(false);
    });
  });
});

describe("backend/tests/actions", async () => {
  const state = now(() => ({
    limited: false,
    limits: [] as string[],
    user: null as { id: string } | null,
  }));
  await isolate("backend", [
    [
      "better-auth",
      () => ({
        betterAuth: () => ({
          api: {
            getSession: async () => ({
              headers: new Headers(),
              response: state.user && {
                session: { createdAt: new Date(), id: "session" },
                user: { email: "a@b.c", id: state.user.id },
              },
            }),
          },
        }),
      }),
    ],
    ["better-auth/adapters/drizzle", () => ({ drizzleAdapter: () => ({}) })],
    ["better-auth/plugins", () => ({ emailOTP: () => ({}) })],
    ["@better-auth/passkey", () => ({ passkey: () => ({}) })],
    [
      "#lib/email",
      () => ({
        otpEmail: () => ({}),
        sendEmail: async () => {},
      }),
    ],
    [
      "#lib/db",
      async (importOriginal) => ({
        ...(await importOriginal<typeof import("#lib/db")>()),
        admin: () => ({ db: {} }),
        pgError: () => null,
        viewer: (viewerId: string | null) => ({ viewerId }),
      }),
    ],
    [
      "#lib/security",
      async () => {
        const { UserError } = await import("@omerdlw/core/utils");
        return {
          apiErrorResponse: (
            error: unknown,
            { fallback = "Server", status = 500 } = {},
          ) =>
            error instanceof UserError
              ? Response.json(
                  { error: error.message },
                  { status: error.status },
                )
              : Response.json({ error: fallback }, { status }),
          checkRateLimit: async (key: string) => {
            state.limits.push(key);
            return { success: !state.limited };
          },
          getClientIp: () => "1.2.3.4",
        };
      },
    ],
  ]);
  const { z } = await import("zod");
  const {
    action,
    ID,
    OFFSET,
    oneOf,
    pageLoader,
    readAction,
    TMDB_ID,
    writeAction,
  } = await import("#lib/action");
  const { route } = await import("#lib/route");
  const { BAD_REQUEST, ok, RATE_LIMITED } =
    await import("@guffin/shared/lib/result");

  const USER = "0b6f7a4e-2c1d-4e5f-8a9b-0c1d2e3f4a5b";

  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", "cron");
    state.limited = false;
    state.limits = [];
    state.user = null;
  });

  describe("action input", () => {
    const echo = action(
      { fallback: "Failed", input: [TMDB_ID, ID], name: "Echo" },
      async ([tmdbId, id]) => ok({ id, tmdbId }),
    );

    test("passes parsed arguments to the work", async () => {
      expect(await echo(550, USER)).toEqual({
        id: USER,
        success: true,
        tmdbId: 550,
      });
    });

    test.each([
      ["a zero id", [0, USER]],
      ["a fractional id", [1.5, USER]],
      ["an unsafe id", [2 ** 53, USER]],
      ["a numeric string", ["550", USER]],
      ["a malformed uuid", [550, "not-a-uuid"]],
      ["a missing argument", [550]],
      ["an extra argument", [550, USER, "extra"]],
    ])("rejects %s without running the work", async (_, args) => {
      const work = vi.fn(async () => ok());
      const guarded = action(
        { fallback: "Failed", input: [TMDB_ID, ID], name: "Guarded" },
        work,
      );
      expect(
        await (guarded as (...raw: unknown[]) => Promise<unknown>)(...args),
      ).toEqual({ error: BAD_REQUEST, success: false });
      expect(work).not.toHaveBeenCalled();
    });

    test("accepts an omitted optional trailing argument", async () => {
      const optional = action(
        { fallback: "Failed", input: [ID, z.string().optional()], name: "Opt" },
        async ([id, name]) => ok({ id, name: name ?? null }),
      );
      expect(await optional(USER)).toEqual({
        id: USER,
        name: null,
        success: true,
      });
    });

    test("a refinement's message reaches the caller", async () => {
      const refined = action(
        {
          fallback: "Failed",
          input: [z.string().refine((value) => value.length > 2, "Too short")],
          name: "Refined",
        },
        async () => ok(),
      );
      expect(await refined("ab")).toEqual({
        error: "Too short",
        success: false,
      });
    });

    test("invalid replaces the generic message", async () => {
      const named = action(
        {
          fallback: "Failed",
          input: [z.string().min(1)],
          invalid: "Give it a name",
          name: "Named",
        },
        async () => ok(),
      );
      expect(await named("")).toEqual({
        error: "Give it a name",
        success: false,
      });
    });
  });

  describe("action errors", () => {
    test("a thrown error becomes the fallback", async () => {
      const broken = action(
        { fallback: "Couldn't do it", input: [], name: "Broken" },
        async () => {
          throw new Error("boom");
        },
      );
      expect(await broken()).toEqual({
        error: "Couldn't do it",
        success: false,
      });
    });

    test("message maps a known error", async () => {
      const full = action(
        {
          fallback: "Couldn't do it",
          input: [],
          message: (error) =>
            error instanceof RangeError ? "That list is full" : null,
          name: "Full",
        },
        async () => {
          throw new RangeError("full");
        },
      );
      expect(await full()).toEqual({
        error: "That list is full",
        success: false,
      });
    });
  });

  describe("readAction", () => {
    const whoAmI = readAction(
      { fallback: "Failed", input: [], name: "Who" },
      async (_, { userId }) => ok({ userId }),
    );

    test("sees no one when signed out", async () => {
      expect(await whoAmI()).toEqual({ success: true, userId: null });
    });

    test("sees the signed-in user", async () => {
      state.user = { id: USER };
      expect(await whoAmI()).toEqual({ success: true, userId: USER });
    });
  });

  describe("writeAction", () => {
    const write = (
      options: { perMinute?: number | null; scope?: string } = {},
    ) =>
      writeAction(
        { ...options, fallback: "Failed", input: [], name: "Write" },
        async (_, { userId }) => ok({ userId }),
      );

    test("refuses a signed-out caller", async () => {
      const result = await write()();
      expect(result.success).toBe(false);
      expect(state.limits).toEqual([]);
    });

    test("runs for a signed-in caller under its scope's limit", async () => {
      state.user = { id: USER };
      expect(await write({ scope: "lists" })()).toEqual({
        success: true,
        userId: USER,
      });
      expect(state.limits).toEqual([`lists:${USER}`]);
    });

    test("stops at the rate limit", async () => {
      state.user = { id: USER };
      state.limited = true;
      expect(await write()()).toEqual({ error: RATE_LIMITED, success: false });
    });

    test("perMinute null skips the limit", async () => {
      state.user = { id: USER };
      state.limited = true;
      expect(await write({ perMinute: null })()).toEqual({
        success: true,
        userId: USER,
      });
      expect(state.limits).toEqual([]);
    });

    test("validates before it reads the session", async () => {
      const strict = writeAction(
        { fallback: "Failed", input: [ID], name: "Strict" },
        async () => ok(),
      );
      expect(await (strict as (raw: unknown) => Promise<unknown>)(42)).toEqual({
        error: BAD_REQUEST,
        success: false,
      });
      expect(state.limits).toEqual([]);
    });
  });

  describe("pageLoader", () => {
    const SORTS = { newest: "Newest", oldest: "Oldest" };
    const load = pageLoader(
      z.object({ id: ID, offset: OFFSET, sort: oneOf(SORTS, "newest") }),
      async ({ offset, sort }) => ({ items: [sort], next: offset, total: 1 }),
    );

    test("passes a clean query to the work", async () => {
      expect(await load({ id: USER, offset: 20, sort: "oldest" })).toEqual({
        items: ["oldest"],
        next: 20,
        total: 1,
      });
    });

    test("falls back field by field", async () => {
      const raw = { id: USER, offset: -3, sort: "sideways" };
      expect(await load(raw as never)).toEqual({
        items: ["newest"],
        next: 0,
        total: 1,
      });
    });

    test("a field without a fallback empties the page", async () => {
      const work = vi.fn();
      const strict = pageLoader(z.object({ id: ID }), work);
      expect(await strict({ id: "nope" })).toEqual({
        items: [],
        next: null,
        total: 0,
      });
      expect(work).not.toHaveBeenCalled();
    });
  });

  describe("route", () => {
    const SITE = "https://guffin.test";
    const NONE = { params: Promise.resolve({}) };
    const call = (
      handler: (request: Request, context: typeof NONE) => Promise<Response>,
      init: RequestInit & { path?: string } = {},
      context = NONE,
    ) =>
      handler(
        new Request(`${SITE}${init.path ?? "/api/x"}`, init),
        context,
      ).then(async (response) => ({
        body: await response.json(),
        status: response.status,
      }));

    test("parses the query and answers with json", async () => {
      const echo = route(
        { query: z.object({ id: ID }) },
        async ({ query }) => ({
          id: query.id,
        }),
      );
      expect(await call(echo, { path: `/api/x?id=${USER}` })).toEqual({
        body: { id: USER },
        status: 200,
      });
    });

    test("a bad query is a 400 before the work runs", async () => {
      const work = vi.fn(async () => ({}));
      const strict = route({ query: z.object({ id: ID }) }, work);
      expect(await call(strict, { path: "/api/x?id=nope" })).toEqual({
        body: { error: BAD_REQUEST },
        status: 400,
      });
      expect(work).not.toHaveBeenCalled();
    });

    test("a refinement's message reaches the caller", async () => {
      const confirm = route(
        {
          body: z.object({
            word: z.unknown().refine((value) => value === "DELETE", "Type it"),
          }),
        },
        async () => ({ done: true }),
      );
      const init = {
        body: JSON.stringify({ word: "nope" }),
        headers: { origin: SITE },
        method: "POST",
      };
      expect(await call(confirm, init)).toEqual({
        body: { error: "Type it" },
        status: 400,
      });
    });

    test("a write from another origin is refused", async () => {
      const write = route({}, async () => ({ done: true }));
      const result = await call(write, {
        headers: { origin: "https://elsewhere.test" },
        method: "POST",
      });
      expect(result.status).toBe(403);
    });

    test("a user route refuses a signed-out caller", async () => {
      const mine = route({ caller: "user" }, async ({ user }) => ({
        id: user.id,
      }));
      expect((await call(mine)).status).toBe(401);
    });

    test("the limit is keyed by user, or by address when signed out", async () => {
      const limited = route(
        { caller: "viewer", limit: { perMinute: 5, scope: "probe" } },
        async () => ({}),
      );
      await call(limited);
      state.user = { id: USER };
      await call(limited);
      expect(state.limits).toEqual(["probe:1.2.3.4", `probe:${USER}`]);
    });

    test("over the limit, the limiter's answer is returned", async () => {
      state.limited = true;
      const limited = route(
        { limit: { perMinute: 5, scope: "probe" } },
        async () => ({}),
      );
      expect((await call(limited)).status).toBe(429);
    });

    test("a cron route skips the origin check but needs the secret", async () => {
      const cron = route({ caller: "cron" }, async () => ({ pruned: 1 }));
      expect((await call(cron, { method: "POST" })).status).toBe(401);
      expect(
        await call(cron, {
          headers: { authorization: "Bearer cron" },
          method: "POST",
        }),
      ).toEqual({ body: { pruned: 1 }, status: 200 });
    });

    test("route params are parsed", async () => {
      const one = route(
        { params: z.object({ sessionId: z.string().min(1) }) },
        async ({ params }) => params,
      );
      expect(
        await call(one, {}, {
          params: Promise.resolve({ sessionId: "abc" }),
        } as typeof NONE),
      ).toEqual({ body: { sessionId: "abc" }, status: 200 });
    });

    test("a thrown error becomes the fallback", async () => {
      const broken = route({ fallback: "Prune failed" }, async () => {
        throw new Error("boom");
      });
      expect(await call(broken)).toEqual({
        body: { error: "Prune failed" },
        status: 500,
      });
    });
  });
});

describe("backend/tests/alerts", async () => {
  await isolate("backend", [
    ["#lib/db", () => ({ admin: () => ({}) })],
    ["#lib/tmdb", () => ({ getSeriesAiring: async () => ({}) })],
  ]);

  const { episodeMessage, isoWeek } = await import("#features/notifications");
  const { weeklyDigestEmail } = await import("#lib/email");
  const { DIARY_TAGS, DIARY_WITH, parseDiaryList } =
    await import("@guffin/shared/features/log/movie/model");

  const NOW = new Date("2026-12-18T12:00:00Z");

  describe("new episode alerts", () => {
    const seen = { episode: 4, season: 2 };

    test("a new episode that aired in the last few days is news", () => {
      expect(
        episodeMessage(
          seen,
          { airDate: "2026-12-17", episode: 5, season: 2 },
          NOW,
        ),
      ).toBe("Season 2, episode 5 is out");
    });

    test("a season premiere reads as a new season", () => {
      expect(
        episodeMessage(
          seen,
          { airDate: "2026-12-18", episode: 1, season: 3 },
          NOW,
        ),
      ).toBe("Season 3 has started");
    });

    test("the episode already seen, an old one or a special is not", () => {
      expect(
        episodeMessage(
          seen,
          { airDate: "2026-12-17", episode: 4, season: 2 },
          NOW,
        ),
      ).toBeNull();
      expect(
        episodeMessage(
          seen,
          { airDate: "2026-12-01", episode: 5, season: 2 },
          NOW,
        ),
      ).toBeNull();
      expect(
        episodeMessage(
          seen,
          { airDate: "2026-12-17", episode: 1, season: 0 },
          NOW,
        ),
      ).toBeNull();
      expect(episodeMessage(seen, null, NOW)).toBeNull();
    });
  });

  describe("weekly email", () => {
    test("names the week by ISO week", () => {
      expect(isoWeek(NOW)).toBe("2026-W51");
      expect(isoWeek(new Date("2027-01-01T00:00:00Z"))).toBe("2026-W53");
    });

    test("lists what friends watched with a way to turn it off", () => {
      const message = weeklyDigestEmail(
        "ada@example.com",
        "Ada",
        "https://guffin.fun",
        "2026-W51",
        {
          titles: [
            {
              kind: "movie",
              names: ["Grace", "Linus", "Ken"],
              people: 5,
              title: "Heat",
              tmdbId: 949,
              year: 1995,
            },
          ],
          unread: 2,
        },
      );
      expect(message?.to).toBe("ada@example.com");
      expect(message?.text).toContain(
        "Heat (1995), watched by Grace, Linus, Ken and 2 more",
      );
      expect(message?.text).toContain("https://guffin.fun/movie/949");
      expect(message?.text).toContain("2 unread notifications");
      expect(message?.text).toContain("turn off the weekly email");
    });

    test("sends nothing when there is nothing to say", () => {
      expect(
        weeklyDigestEmail(
          "ada@example.com",
          "Ada",
          "https://guffin.fun",
          "2026-W51",
          {
            titles: [],
            unread: 0,
          },
        ),
      ).toBeNull();
    });
  });

  describe("diary tags and companions", () => {
    test("tags are lower case, without # and without repeats", () => {
      expect(
        parseDiaryList(" Horror, #cinema ,horror,, ", DIARY_TAGS, "tags"),
      ).toEqual(["horror", "cinema"]);
    });

    test("names keep their case and stop at the limit", () => {
      const names = Array.from({ length: 12 }, (_, i) => `Friend ${i}`).join(
        ",",
      );
      const parsed = parseDiaryList(`Ada, ada, ${names}`, DIARY_WITH, "names");
      expect(parsed[0]).toBe("Ada");
      expect(parsed).toHaveLength(DIARY_WITH.count);
    });
  });
});

describe("backend/tests/auth.mail", async () => {
  const mail = now(() => {
    process.env.BETTER_AUTH_SECRET = "a-secret-that-is-only-used-by-this-test";
    return { down: false, last: "" };
  });
  await isolate("backend", [
    [
      "#lib/email",
      () => ({
        newSignInEmail: vi.fn(),
        otpEmail: (to: string, otp: string) => ({
          subject: otp,
          text: otp,
          to,
        }),
        sendEmail: async ({ subject }: { subject: string }) => {
          if (mail.down) throw new Error("Resend: rejected");
          mail.last = subject;
        },
      }),
    ],
    [
      "#lib/db",
      () => ({
        admin: () => ({
          db: {
            select: () => ({
              from: () => ({
                where: () => ({ limit: () => [{ isSeed: true }] }),
              }),
            }),
          },
        }),
        viewer: vi.fn(),
      }),
    ],
    [
      "better-auth/adapters/drizzle",
      async () => {
        const { memoryAdapter } = await import("better-auth/adapters/memory");
        return {
          drizzleAdapter: () =>
            memoryAdapter({
              account: [],
              passkey: [],
              session: [],
              user: [],
              verification: [],
            }),
        };
      },
    ],
  ]);
  const { auth } = await import("#lib/auth");
  const { SITE } = await import("@guffin/shared/lib/site");
  const post = (path: string, body: object, cookie?: string) =>
    auth.handler(
      new Request(`${SITE.url}/api/auth${path}`, {
        body: JSON.stringify(body),
        headers: {
          "content-type": "application/json",
          origin: SITE.url,
          ...(cookie ? { cookie } : null),
        },
        method: "POST",
      }),
    );

  const askForCode = (email: string) =>
    post("/email-otp/send-verification-otp", { email, type: "sign-in" });

  describe("a code that could not be mailed", () => {
    beforeEach(() => {
      mail.down = false;
    });

    it("is not said to be sent", async () => {
      mail.down = true;
      const response = await askForCode("down@guffin.test");

      expect(response.status).toBe(502);
      await expect(response.json()).resolves.toMatchObject({
        code: "EMAIL_NOT_SENT",
      });
    });

    it("leaves a code that did go out as it was", async () => {
      const response = await askForCode("up@guffin.test");

      expect(response.status).toBe(200);
    });

    it("is not said to be sent to a new address either", async () => {
      await askForCode("mover@guffin.test");
      const signedIn = await post("/sign-in/email-otp", {
        email: "mover@guffin.test",
        otp: mail.last,
      });
      const cookie = signedIn.headers
        .getSetCookie()
        .map((line) => line.split(";")[0])
        .join("; ");

      mail.down = true;
      const response = await post(
        "/email-otp/request-email-change",
        { newEmail: "moved@guffin.test" },
        cookie,
      );

      expect(response.status).toBe(502);
    });
  });
});

describe("backend/tests/cron", async () => {
  await isolate("backend", []);
  const { CRON_JOBS, dueJobs, routes } = await import("#cron");
  describe("cron jobs", () => {
    test("every job points at a signed POST route", async () => {
      for (const path of Object.values(CRON_JOBS)) {
        const route = routes[path as keyof typeof routes];
        const response = await route.POST(
          new Request(`http://localhost${path}`, { method: "POST" }),
          { params: Promise.resolve({}) },
        );
        expect(response.status).toBe(401);
      }
    });

    test("every cron route is scheduled", () => {
      expect(Object.keys(routes).sort()).toEqual(
        Object.values(CRON_JOBS).sort(),
      );
    });

    test("picks the jobs due at a given minute", () => {
      expect(dueJobs(new Date("2026-12-18T03:30:00Z"))).toEqual([
        "/api/cron/prune",
      ]);
      expect(dueJobs(new Date("2026-12-18T03:40:00Z"))).toEqual([
        "/api/cron/home",
      ]);
      expect(dueJobs(new Date("2026-12-18T10:15:00Z"))).toEqual([
        "/api/cron/alerts",
      ]);
      expect(dueJobs(new Date("2026-12-18T10:00:00Z"))).toEqual([
        "/api/cron/home",
        "/api/cron/taste",
      ]);
      expect(dueJobs(new Date("2026-12-18T10:07:00Z"))).toEqual([]);
    });
  });
});

describe("backend/tests/detail", async () => {
  await isolate("backend", []);
  const {
    gatherCandidates,
    keywordWeight,
    rankCareerFilms,
    rankSimilar,
    seriesStem,
  } = await import("#features/movie");
  const {
    mdblistResponseSchema,
    nextRefresh,
    readOutsideRatings,
    REFRESH_EVERY_MS,
  } = await import("#lib/mdblist");
  const FULL = [
    { source: "imdb", value: 8.1, score: 81, votes: 1_200_000 },
    { source: "metacritic", value: 74, score: 74, votes: 50 },
    { source: "metacriticuser", value: 8.2, score: 82 },
    { source: "trakt", value: 81, score: 81, votes: 40_000 },
    { source: "tomatoes", value: 92, score: 92, votes: 300, fresh: 1 },
    { source: "popcorn", value: 89, score: 89 },
    { source: "letterboxd", value: 4.1, score: 82 },
    { source: "tmdb", value: 80, score: 80 },
  ];

  describe("readOutsideRatings", () => {
    it("prints each source on its own scale, in the row's order", () => {
      expect(readOutsideRatings(FULL)).toEqual([
        { source: "imdb", value: "8.1" },
        { source: "tomatoes", tier: "certified", value: "92%" },
        { source: "letterboxd", value: "4.1" },
        { source: "metacritic", value: "74" },
        { source: "trakt", value: "81%" },
      ]);
    });

    it("leaves out a missing or empty score", () => {
      expect(
        readOutsideRatings([
          { source: "imdb", value: 7, score: 70 },
          { source: "tomatoes", value: null, score: null },
          { source: "metacritic", value: 0, score: 0 },
        ]),
      ).toEqual([{ source: "imdb", value: "7.0" }]);
    });

    it("falls back to the normalised score", () => {
      expect(
        readOutsideRatings([
          { source: "imdb", value: null, score: 76 },
          { source: "letterboxd", value: null, score: 70 },
        ]),
      ).toEqual([
        { source: "imdb", value: "7.6" },
        { source: "letterboxd", value: "3.5" },
      ]);
    });

    it("survives a malformed entry or payload", () => {
      expect(
        readOutsideRatings([
          "junk",
          { source: "trakt", value: "eighty", score: 80.4 },
        ]),
      ).toEqual([{ source: "trakt", value: "80%" }]);
      expect(readOutsideRatings(null)).toEqual([]);
      expect(readOutsideRatings({ nope: true })).toEqual([]);
    });

    it("reads the ratings out of a whole response", () => {
      const parsed = mdblistResponseSchema.parse({ title: "X", ratings: FULL });
      expect(readOutsideRatings(parsed.ratings)).toHaveLength(5);
    });
  });

  describe("verdicts", () => {
    const tomato = (over: Record<string, unknown>) =>
      readOutsideRatings([{ source: "tomatoes", ...over }])[0]?.tier;

    it("reads a Tomatometer as Rotten Tomatoes badges it", () => {
      expect(tomato({ score: 59, votes: 300, fresh: 1 })).toBe("rotten");
      expect(tomato({ score: 60, votes: 300 })).toBe("fresh");
      expect(tomato({ score: 90, votes: 300 })).toBe("fresh");
      expect(tomato({ score: 90, votes: 40, fresh: 1 })).toBe("fresh");
      expect(tomato({ score: 75, votes: 80, fresh: true })).toBe("certified");
    });
  });

  describe("nextRefresh", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    const two = readOutsideRatings(FULL.slice(0, 2));

    it("never asks again for a film with all five", () => {
      expect(nextRefresh(readOutsideRatings(FULL), "2026-11-20", now)).toBe(
        null,
      );
    });

    it("asks a young film missing scores again in ten days", () => {
      expect(nextRefresh(two, "2026-11-20", now)?.getTime()).toBe(
        now.getTime() + REFRESH_EVERY_MS,
      );
      expect(nextRefresh(two, "2027-03-01", now)).not.toBe(null);
    });

    it("leaves an old or undated film as it is", () => {
      expect(nextRefresh(two, "1994-09-23", now)).toBe(null);
      expect(nextRefresh(two, null, now)).toBe(null);
      expect(nextRefresh([], "2010-01-01", now)).toBe(null);
    });
  });

  const DRAMA = 18;
  const ROMANCE = 10749;
  const ACTION = 28;

  function film(id: number, over: Partial<RankedFilm> = {}): RankedFilm {
    return {
      genreIds: [DRAMA, ROMANCE],
      id,
      originalLanguage: "en",
      posterPath: `/p${id}.jpg`,
      releaseYear: 2000,
      title: `Film${id}`,
      voteAverage: 7.5,
      voteCount: 2_000,
      ...over,
    };
  }

  const kw = (id: number, name = `theme ${id}`): MovieKeyword => ({ id, name });

  const source: SimilarSource = {
    genreIds: [DRAMA, ROMANCE],
    id: 1,
    keywords: [
      kw(10, "adultery"),
      kw(11, "secret love"),
      kw(12, "hong kong"),
      kw(13, "1960s"),
      kw(14, "neighbor"),
      kw(15, "loneliness"),
    ],
    originalLanguage: "zh",
    releaseYear: 2000,
  };

  function page(
    keyword: MovieKeyword,
    total: number,
    ids: number[],
  ): KeywordPage {
    return { keyword, results: ids.map((id) => film(id)), total };
  }

  describe("keywordWeight", () => {
    it("weighs rare themes above common ones and drops the near-universal", () => {
      expect(keywordWeight(kw(1, "rare"), 20)).toBeGreaterThan(
        keywordWeight(kw(2, "common"), 1_000),
      );
      expect(keywordWeight(kw(3, "everywhere"), 5_000)).toBe(0);
    });

    it("counts places and production facts for less", () => {
      const theme = keywordWeight(kw(1, "grief"), 100);
      expect(keywordWeight(kw(2, "vienna, austria"), 100)).toBeLessThan(theme);
      expect(keywordWeight(kw(3, "sequel"), 100)).toBeLessThan(theme);
    });
  });

  describe("rankSimilar", () => {
    const pages = [
      page(source.keywords[0]!, 60, [2, 3]),
      page(source.keywords[1]!, 40, [2, 3]),
      page(source.keywords[2]!, 300, [4]),
    ];
    const blockbuster = film(9, {
      genreIds: [ACTION, ROMANCE],
      voteCount: 40_000,
    });
    const recommendations = [blockbuster, film(3)];

    const run = (exclude = new Set<number>()) => {
      const candidates = gatherCandidates(
        source,
        pages,
        recommendations,
        exclude,
      );
      const keywords = new Map<number, MovieKeyword[]>([
        [2, [source.keywords[0]!, source.keywords[1]!]],
        [3, [source.keywords[0]!]],
        [4, [source.keywords[2]!]],
        [9, [kw(99, "superhero")]],
      ]);
      return rankSimilar(source, pages, candidates, keywords);
    };

    it("needs shared themes: a popular TMDB pick with none is left out", () => {
      const ids = run().map((f) => f.id);
      expect(ids).toContain(2);
      expect(ids).not.toContain(9);
    });

    it("lets TMDB's vote carry a single shared theme, but not a lone one", () => {
      const ids = run().map((f) => f.id);
      expect(ids).toContain(3);
      expect(ids).not.toContain(4);
    });

    it("puts the film sharing more themes first", () => {
      expect(run()[0]!.id).toBe(2);
    });

    it("leaves out excluded films (the collection, the director's row)", () => {
      expect(run(new Set([2])).map((f) => f.id)).not.toContain(2);
    });

    it("is stable: the same inputs give the same order", () => {
      expect(run().map((f) => f.id)).toEqual(run().map((f) => f.id));
    });

    it("falls back to TMDB's genre-checked list when themes find too few", () => {
      const bare: SimilarSource = { ...source, keywords: [] };
      const recs = [film(5), film(6), film(7, { genreIds: [ACTION] }), film(8)];
      const candidates = gatherCandidates(bare, [], recs, new Set());
      const ids = rankSimilar(bare, [], candidates, new Map()).map((f) => f.id);
      expect(ids).toEqual([5, 6, 8]);
    });
  });

  describe("rankCareerFilms", () => {
    it("ranks by a vote-weighted rating and drops unreleased or excluded films", () => {
      const films = [
        { ...film(1), voteAverage: 8.4, voteCount: 650 },
        { ...film(2), voteAverage: 8.2, voteCount: 9_000 },
        { ...film(3), voteAverage: 7.4, voteCount: 3_000 },
        { ...film(4), voteAverage: 0, voteCount: 0 },
        { ...film(5), voteAverage: 8.8, voteCount: 20_000 },
      ];
      expect(rankCareerFilms(films, new Set([5])).map((f) => f.id)).toEqual([
        2, 1, 3,
      ]);
    });
  });

  describe("seriesStem", () => {
    it("folds a franchise's titles to one stem", () => {
      expect(seriesStem("Transporter 3")).toBe(seriesStem("The Transporter"));
      expect(
        seriesStem("Inuyasha the Movie 4: Fire on the Mystic Island"),
      ).toBe(seriesStem("Inuyasha the Movie: Affections Touching Across Time"));
      expect(seriesStem("Star Wars: The Rise of Skywalker")).toBe(
        seriesStem("Star Wars"),
      );
      expect(seriesStem("The Matrix Reloaded")).toBe(seriesStem("The Matrix"));
      expect(seriesStem("Before Sunset")).not.toBe(seriesStem("Casablanca"));
    });
  });

  describe("rankCareerFilms floor", () => {
    it("drops shorts far below the director's best-known film", () => {
      const films = [
        { ...film(1), voteCount: 5_000 },
        { ...film(2), voteCount: 60 },
        { ...film(3), voteCount: 400 },
      ];
      expect(rankCareerFilms(films, new Set()).map((f) => f.id)).toEqual([
        1, 3,
      ]);
    });
  });

  describe("rankCareerFilms series", () => {
    it("keeps one film per series in a person's row", () => {
      const films = [
        { ...film(1), title: "Police Story", voteCount: 2_000 },
        { ...film(2), title: "Police Story 2", voteCount: 900 },
        { ...film(3), title: "Hero", voteCount: 3_000 },
      ];
      expect(rankCareerFilms(films, new Set()).map((f) => f.id)).toEqual([
        3, 1,
      ]);
    });
  });
});

describe("backend/tests/env", async () => {
  await isolate("backend", []);
  const { getMdblistKey } = await import("#env");
  function keyWith(mode: string | undefined, dev: string | undefined) {
    vi.stubEnv("NODE_ENV", mode);
    vi.stubEnv("MDBLIST_DEV", dev);
    vi.stubEnv("MDBLIST_API_KEY", " key ");
    return getMdblistKey();
  }

  describe("getMdblistKey", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("is there in production", () => {
      expect(keyWith("production", undefined)).toBe("key");
    });

    it("is there in development once MDBLIST_DEV is on", () => {
      expect(keyWith(undefined, "1")).toBe("key");
      expect(keyWith("development", "1")).toBe("key");
    });

    it("is not spent in development or tests otherwise", () => {
      expect(keyWith(undefined, undefined)).toBeNull();
      expect(keyWith("development", "")).toBeNull();
      expect(keyWith("test", "1")).toBeNull();
    });
  });
});

describe("backend/tests/lists", async () => {
  const { call, details } = now(() => ({
    call: vi.fn(async () => "heist-night"),
    details: vi.fn(async (id: number) =>
      id === 404
        ? { error: "gone", success: false }
        : { data: { id }, success: true },
    ),
  }));
  await isolate("backend", [
    [
      "#lib/auth",
      () => ({
        getOptionalUser: async () => null,
        getViewerSession: async () => ({}),
        requireUser: async () => ({ id: "me" }),
      }),
    ],
    [
      "#lib/security",
      () => ({
        checkRateLimit: async () => ({
          remaining: 9,
          resetTime: 0,
          success: true,
        }),
      }),
    ],
    [
      "#lib/db",
      async (importOriginal) => ({
        ...(await importOriginal<typeof import("#lib/db")>()),
        viewer: () => ({ call }),
      }),
    ],
    [
      "#lib/tmdb",
      () => ({
        seriesSnapshot: () => ({}),
        getMovieDetails: details,
        getSeriesDetails: details,
        movieSnapshot: ({ id }: { id: number }) => ({
          backdropPath: null,
          payload: {},
          posterPath: `/${id}.jpg`,
          releaseDate: null,
          title: `Film ${id}`,
        }),
      }),
    ],
    ["#features/account", () => ({ loadAccountPage: vi.fn() })],
    ["#features/library", () => ({ TITLE_FILTERS: {} })],
  ]);
  const { countTitles, LIST_KINDS, readListKind } =
    await import("@guffin/shared/features/lists/model");
  const { createListWithTitlesAction } = await import("#features/lists");

  describe("list kinds", () => {
    it("counts titles in the kind's own noun", () => {
      expect(countTitles(1, "movie")).toBe("1 film");
      expect(countTitles(3, "movie")).toBe("3 films");
      expect(countTitles(1, "series")).toBe("1 series");
      expect(countTitles(1200, "series")).toBe("1,200 series");
    });

    it("reads anything but 'series' as a film list", () => {
      expect(readListKind("series")).toBe("series");
      expect(readListKind("movie")).toBe("movie");
      expect(readListKind(undefined)).toBe("movie");
      expect(readListKind("tv")).toBe("movie");
    });

    it("links a title to its own kind's page", () => {
      expect(LIST_KINDS.movie.href(603)).toBe("/movie/603");
      expect(LIST_KINDS.series.href(1396)).toBe("/series/1396");
    });
  });

  describe("a list made with its titles", () => {
    const draft = {
      description: "",
      isPrivate: false,
      isRanked: false,
      kind: "movie",
      title: "Heist night",
    } as const;

    beforeEach(() => call.mockClear());

    it("takes one to seven different titles", async () => {
      for (const ids of [[], [1, 2, 3, 4, 5, 6, 7, 8], [1, 2, 1]]) {
        const result = await createListWithTitlesAction(draft, ids);
        expect(result.success).toBe(false);
      }
      expect(call).not.toHaveBeenCalled();
    });

    it("saves the titles in the order they were picked up", async () => {
      const result = await createListWithTitlesAction(draft, [3, 1, 2]);
      expect(result).toEqual({ slug: "heist-night", success: true });
      const [name, args] = call.mock.calls[0] as unknown as [
        string,
        { p_items: { tmdbId: number }[] },
      ];
      expect(name).toBe("create_titled_list");
      expect(args.p_items.map(({ tmdbId }) => tmdbId)).toEqual([3, 1, 2]);
    });

    it("writes nothing when a title cannot be loaded", async () => {
      const result = await createListWithTitlesAction(draft, [1, 404]);
      expect(result.success).toBe(false);
      expect(call).not.toHaveBeenCalled();
    });
  });
});

describe("backend/tests/log", async () => {
  await isolate("backend", []);
  const { heroLabel, PROGRESS_SCOPE, RATING_SCOPE } =
    await import("@guffin/shared/features/log/series/model");
  const { SERIES_LOG, targetCursor } = await import("#features/log");
  const { reconcile } =
    await import("@guffin/shared/features/log/series/progress");
  const aired: Aired[] = [
    { season: 1, episode: 1, airDate: "2020-01-01" },
    { season: 1, episode: 2, airDate: "2020-01-08" },
    { season: 2, episode: 1, airDate: "2021-01-01" },
  ];

  describe("scope schemas", () => {
    it("accepts the four progress scopes and rejects specials", () => {
      expect(PROGRESS_SCOPE.safeParse({ kind: "series" }).success).toBe(true);
      expect(
        PROGRESS_SCOPE.safeParse({ kind: "unmark", season: 1, episode: 2 })
          .success,
      ).toBe(true);
      expect(
        PROGRESS_SCOPE.safeParse({ kind: "unmark", season: 1 }).success,
      ).toBe(false);
      expect(
        PROGRESS_SCOPE.safeParse({ kind: "episode", season: 0, episode: 1 })
          .success,
      ).toBe(false);
      expect(
        RATING_SCOPE.safeParse({ kind: "unmark", season: 1, episode: 1 })
          .success,
      ).toBe(false);
    });
  });

  describe("SERIES_LOG", () => {
    const review = { content: "", isSpoiler: false, rating: null };
    it("takes an optional watched-through choice", () => {
      const parsed = SERIES_LOG.parse({
        progress: { episode: 3, kind: "episode", season: 2 },
        review,
      });
      expect(parsed.progress).toEqual({
        episode: 3,
        kind: "episode",
        season: 2,
      });
      expect(SERIES_LOG.parse({ review }).progress).toBeNull();
      expect(
        SERIES_LOG.safeParse({
          progress: { kind: "season", season: 0 },
          review,
        }).success,
      ).toBe(false);
    });
  });

  describe("targetCursor", () => {
    it("moves forward only and unmarks back to just before", () => {
      const at = { season: 1, episode: 2 };
      expect(targetCursor(aired, at, { kind: "season", season: 1 })).toBeNull();
      expect(targetCursor(aired, at, { kind: "series" })).toEqual({
        cursor: { season: 2, episode: 1 },
        direction: "forward",
      });
      expect(
        targetCursor(aired, at, { kind: "unmark", season: 1, episode: 1 }),
      ).toEqual({ cursor: null, direction: "back" });
      expect(
        targetCursor(aired, at, { kind: "unmark", season: 2, episode: 1 }),
      ).toBeNull();
    });
  });

  describe("reconcile", () => {
    it("drops the percent and clears completion when a new episode airs", () => {
      const done = { season: 2, episode: 1 };
      const first = reconcile(done, null, aired, "2021-02-01T00:00:00.000Z");
      expect(first).toEqual({
        airedTotal: 3,
        completedAt: "2021-02-01T00:00:00.000Z",
        watchedCount: 3,
      });
      const later = [
        ...aired,
        { season: 2, episode: 2, airDate: "2021-01-08" },
      ];
      expect(
        reconcile(done, first.completedAt, later, "2021-03-01T00:00:00.000Z"),
      ).toEqual({ airedTotal: 4, completedAt: null, watchedCount: 3 });
    });
  });

  describe("heroLabel", () => {
    const base = { airedTotal: 250, cursor: null, watchedCount: 0 };
    it("reads like the movie button", () => {
      expect(heroLabel(base)).toEqual({
        detail: null,
        ring: 0,
        title: "Watching…",
      });
      expect(heroLabel({ ...base, watchedCount: 15 })).toEqual({
        detail: "15/250",
        ring: 6,
        title: "6% Watched",
      });
      expect(
        heroLabel({ ...base, airedTotal: 10, watchedCount: 9 }).detail,
      ).toBe("9/10");
      expect(heroLabel({ ...base, airedTotal: 10, watchedCount: 10 })).toEqual({
        detail: null,
        ring: 100,
        title: "100% Watched",
      });
    });
  });
});

describe("backend/tests/logo", async () => {
  await isolate("backend", []);
  const { readLogoPixels } = await import("#lib/logo");
  type Colour = readonly [number, number, number, number];

  const CLEAR: Colour = [0, 0, 0, 0];
  const BLACK: Colour = [0, 0, 0, 255];
  const RED: Colour = [220, 20, 20, 255];
  const WHITE: Colour = [255, 255, 255, 255];

  const SIDE = 16;

  const paint = (at: (x: number, y: number) => Colour) => ({
    data: Array.from({ length: SIDE * SIDE }, (_, i) =>
      at(i % SIDE, Math.floor(i / SIDE)),
    ).flat(),
    height: SIDE,
    width: SIDE,
  });

  describe("readLogoPixels", () => {
    test("lettering in one colour can be painted over", () => {
      const logo = paint((x) => (x % 4 === 0 ? RED : CLEAR));
      expect(readLogoPixels(logo).flat).toBe(true);
    });

    test("a badge with a drawing inside it cannot", () => {
      const logo = paint((x, y) =>
        x < 2 || y < 2 ? CLEAR : x % 4 < 2 ? RED : BLACK,
      );
      expect(readLogoPixels(logo).flat).toBe(false);
    });

    test("separate letters in different colours can", () => {
      const logo = paint((x) =>
        x % 4 !== 0 ? CLEAR : x % 8 === 0 ? RED : BLACK,
      );
      expect(readLogoPixels(logo).flat).toBe(true);
    });

    test("hairlines too thin to fill a pixel are still dark", () => {
      const logo = paint((x) => (x % 4 === 0 ? [0, 0, 0, 90] : CLEAR));
      expect(readLogoPixels(logo).ink).toBe("dark");
    });

    test("a light plate, a light logo and an empty picture", () => {
      expect(readLogoPixels(paint(() => WHITE)).ink).toBe("plate");
      expect(readLogoPixels(paint((x) => (x % 2 ? WHITE : CLEAR))).ink).toBe(
        "own",
      );
      expect(readLogoPixels(paint(() => CLEAR))).toEqual({
        flat: true,
        ink: "own",
      });
    });
  });
});

describe("backend/tests/posts.rank", async () => {
  await isolate("backend", []);
  const { rankPosts, reasonOf, scoreOf } = await import("#features/posts.rank");
  const NOW = Date.parse("2026-12-30T12:00:00Z");

  const hoursAgo = (hours: number) =>
    new Date(NOW - hours * 3_600_000).toISOString();

  const candidate = (id: string, over: Partial<Candidate> = {}): Candidate => ({
    answerers: 0,
    authorId: `by-${id}`,
    createdAt: hoursAgo(1),
    followed: false,
    id,
    isNewMember: false,
    isSpoiler: false,
    likes: 0,
    subjects: [],
    ...over,
  });

  const NONE: Taste = { authors: new Map(), titles: new Map() };

  const DUNE = { key: "movie:693134", name: "Dune" };

  const tasteFor = (interest: Interest): Taste => ({
    ...NONE,
    titles: new Map([[DUNE.key, interest]]),
  });

  const rank = (posts: Candidate[], taste = NONE) =>
    rankPosts(posts, taste, NOW);

  test("three who answer lift a post more than three likes", () => {
    expect(
      rank([candidate("a", { likes: 3 }), candidate("b", { answerers: 3 })]),
    ).toEqual(["b", "a"]);
  });

  test("a post by someone followed goes before an equal one", () => {
    expect(rank([candidate("a"), candidate("b", { followed: true })])).toEqual([
      "b",
      "a",
    ]);
  });

  test("a post by someone the reader often answers goes before an equal one", () => {
    const taste = { ...NONE, authors: new Map([["by-b", 2]]) };
    expect(rank([candidate("a"), candidate("b")], taste)).toEqual(["b", "a"]);
  });

  test("a post about a liked title goes before an equal one", () => {
    expect(
      rank(
        [candidate("a"), candidate("b", { subjects: [DUNE] })],
        tasteFor("liked"),
      ),
    ).toEqual(["b", "a"]);
  });

  test("a new member's post goes before an equal one", () => {
    expect(
      rank([candidate("a"), candidate("b", { isNewMember: true })]),
    ).toEqual(["b", "a"]);
  });

  test("a day-old post with 5 likes stands under a new one with none", () => {
    expect(
      rank([
        candidate("old", { createdAt: hoursAgo(24), likes: 5 }),
        candidate("new", { createdAt: hoursAgo(0) }),
      ]),
    ).toEqual(["new", "old"]);
  });

  test("nobody stands twice in a row while others are left", () => {
    const loud = { authorId: "a", likes: 20 };
    const order = rank([
      candidate("a1", loud),
      candidate("a2", loud),
      candidate("a3", loud),
      candidate("b1"),
      candidate("c1"),
    ]);
    const authors = order.map((id) => id[0]);
    expect(authors).toHaveLength(5);
    expect(authors.some((name, i) => i > 0 && name === authors[i - 1])).toBe(
      false,
    );
  });

  test("one author's posts all show when there is nobody else", () => {
    const posts = ["1", "2", "3", "4", "5"].map((id) =>
      candidate(id, { authorId: "a" }),
    );
    expect(rank(posts).sort()).toEqual(["1", "2", "3", "4", "5"]);
  });

  test("a spoiler about a watchlist title gets no lift", () => {
    const spoiler = candidate("a", { isSpoiler: true, subjects: [DUNE] });
    expect(scoreOf(spoiler, tasteFor("watchlist"), NOW)).toBe(
      scoreOf(spoiler, NONE, NOW),
    );
  });

  test("equal posts go newest first, then by id", () => {
    const same = { createdAt: hoursAgo(-1) };
    expect(
      rank([
        candidate("b", { createdAt: hoursAgo(0) }),
        candidate("a", { createdAt: hoursAgo(0) }),
        candidate("z", same),
      ]),
    ).toEqual(["z", "a", "b"]);
  });

  test("a reason names the title, and is not given for those followed", () => {
    const about = { followed: false, subjects: [DUNE] };
    expect(reasonOf(about, tasteFor("liked").titles)).toBe(
      "Because you liked Dune",
    );
    expect(reasonOf(about, tasteFor("watched").titles)).toBe(
      "Because you watched Dune",
    );
    expect(reasonOf(about, tasteFor("watchlist").titles)).toBe(
      "Dune is on your watchlist",
    );
    expect(
      reasonOf({ ...about, followed: true }, tasteFor("liked").titles),
    ).toBeNull();
    expect(reasonOf(about, NONE.titles)).toBeNull();
  });
});

describe("backend/tests/posts", async () => {
  await isolate("backend", []);
  const { getPostProblem, postLength, splitPost, tagHref } =
    await import("@guffin/shared/features/posts/model");
  const draft = { content: "", media: [], tags: [] };
  const picture = { alt: "", id: "a" };

  describe("what a post may hold", () => {
    test("counts an emoji as the database does", () => {
      expect(postLength("😀".repeat(500))).toBe(500);
      expect(
        getPostProblem({ ...draft, content: "😀".repeat(500) }),
      ).toBeNull();
    });

    test("needs text or a picture", () => {
      expect(getPostProblem({ ...draft, content: "  " })).toBe(
        "Write something or add a picture",
      );
      expect(getPostProblem({ ...draft, media: [picture] })).toBeNull();
    });

    test("has its limits", () => {
      expect(getPostProblem({ ...draft, content: "a".repeat(501) })).toBe(
        "A post can be up to 500 characters",
      );
      expect(getPostProblem({ ...draft, media: Array(5).fill(picture) })).toBe(
        "You can add up to 4 pictures",
      );
    });
  });

  describe("the text of a post", () => {
    test("links addresses and names, and leaves the punctuation out", () => {
      expect(splitPost("see https://a.b/c, @ece!")).toEqual([
        "see ",
        { href: "https://a.b/c", text: "a.b/c" },
        ", ",
        { username: "ece" },
        "!",
      ]);
    });

    test("keeps a bracket that belongs to the address", () => {
      expect(splitPost("(https://a.b/x_(film))")).toEqual([
        "(",
        { href: "https://a.b/x_(film)", text: "a.b/x_(film)" },
        ")",
      ]);
    });

    test("links nothing but web addresses", () => {
      expect(splitPost("javascript:alert(1)")).toEqual(["javascript:alert(1)"]);
    });

    test("does not take a name out of an address", () => {
      expect(splitPost("https://a.b/@ece")).toEqual([
        { href: "https://a.b/@ece", text: "a.b/@ece" },
      ]);
    });
  });

  test("a tag leads to its page", () => {
    expect(tagHref({ id: 5, kind: "person" })).toBe("/person/5");
    expect(tagHref({ id: 5, kind: "series" })).toBe("/series/5");
  });
});

describe("backend/tests/public.fetch", async () => {
  await isolate("backend", []);
  const { publicFetch } = await import("#lib/public.fetch");
  const { getCoverPalette } = await import("#lib/tmdb.artwork");
  describe("covers from other hosts", () => {
    it("refuses a name that resolves to this machine", async () => {
      await expect(publicFetch("https://localhost/a.jpg")).rejects.toThrow(
        "not a public host",
      );
    });

    it.each([
      null,
      "/media/background/a.jpg",
      "http://example.com/a.jpg",
      "https://127.0.0.1/a.jpg",
      "https://localhost/a.jpg",
      "https://example.com:8443/a.jpg",
    ])("reads nothing from %s", async (url) => {
      expect(await getCoverPalette(url)).toBeNull();
    });
  });
});

describe("backend/tests/replies", async () => {
  await isolate("backend", []);
  const { default: pg } = await import("pg");
  const { dbErrorMessage } = await import("#lib/db");
  const { parseReviewHref } = await import("@guffin/shared/lib/site");
  const {
    describeReplies,
    findMentionQuery,
    getReplyValidationError,
    insertMention,
    rankMentions,
    REPLY_MAX_LENGTH,
    replySearchTerm,
    splitMentions,
  } = await import("@guffin/shared/features/reviews/model");
  describe("splitMentions", () => {
    test("turns @names into mentions and keeps the text around them", () => {
      expect(splitMentions("Ask @eren and @Fatma.")).toEqual([
        "Ask ",
        { username: "eren" },
        " and ",
        { username: "fatma" },
        ".",
      ]);
    });

    test("reads a mention at the very start", () => {
      expect(splitMentions("@dana you were right")).toEqual([
        { username: "dana" },
        " you were right",
      ]);
    });

    test("leaves emails, short names and names that run on alone", () => {
      for (const text of ["mail a@eren.com", "hi @ab", "@eren_", "@@eren"]) {
        expect(splitMentions(text)).toEqual([text]);
      }
    });

    test("returns nothing for empty text", () => {
      expect(splitMentions("")).toEqual([]);
    });
  });

  describe("getReplyValidationError", () => {
    test("wants some text, up to the limit", () => {
      expect(getReplyValidationError("   ")).toBe("Write a reply first");
      expect(getReplyValidationError("Agreed")).toBeNull();
      expect(getReplyValidationError("x".repeat(REPLY_MAX_LENGTH))).toBeNull();
      expect(getReplyValidationError("x".repeat(REPLY_MAX_LENGTH + 1))).toBe(
        `Replies can be up to ${REPLY_MAX_LENGTH} characters`,
      );
    });
  });

  describe("findMentionQuery", () => {
    test("finds the name being typed at the caret", () => {
      expect(findMentionQuery("great take @ere", 15)).toEqual({
        end: 15,
        query: "ere",
        start: 11,
      });
    });

    test("opens on a bare @ and reads to the end of the word", () => {
      expect(findMentionQuery("@", 1)).toEqual({ end: 1, query: "", start: 0 });
      expect(findMentionQuery("hi @erenx there", 6)).toEqual({
        end: 9,
        query: "erenx",
        start: 3,
      });
    });

    test("leaves emails, doubled @ and text with no @ alone", () => {
      expect(findMentionQuery("a@eren", 6)).toBeNull();
      expect(findMentionQuery("@@eren", 6)).toBeNull();
      expect(findMentionQuery("just words", 10)).toBeNull();
      expect(findMentionQuery("@eren done", 10)).toBeNull();
    });
  });

  describe("insertMention", () => {
    test("puts the name in place with a space after it", () => {
      expect(insertMention("so @er", { end: 6, start: 3 }, "eren")).toEqual({
        caret: 9,
        text: "so @eren ",
      });
    });

    test("keeps the text after the name and reuses its space", () => {
      expect(insertMention("@er what", { end: 3, start: 0 }, "eren")).toEqual({
        caret: 6,
        text: "@eren what",
      });
    });
  });

  describe("rankMentions", () => {
    const people = [
      {
        avatarUrl: null,
        displayName: "Fatma Kaya",
        id: "1",
        username: "fkaya",
      },
      { avatarUrl: null, displayName: "Eren", id: "2", username: "eren" },
      { avatarUrl: null, displayName: "Kerem", id: "3", username: "kerem_e" },
      { avatarUrl: null, displayName: "Eren", id: "2", username: "eren" },
    ];

    test("puts name starts first, drops the viewer and repeats", () => {
      expect(
        rankMentions("e", people, { exclude: "1" }).map((p) => p.id),
      ).toEqual(["2", "3"]);
    });

    test("matches a word of the display name", () => {
      expect(rankMentions("kay", people).map((p) => p.id)).toEqual(["1"]);
    });

    test("lists everyone for a bare @, up to the limit", () => {
      expect(rankMentions("", people, { limit: 2 }).map((p) => p.id)).toEqual([
        "1",
        "2",
      ]);
    });
  });

  describe("describeReplies", () => {
    test("counts in words", () => {
      expect(describeReplies(1)).toBe("1 reply");
      expect(describeReplies(3)).toBe("3 replies");
    });
  });

  describe("dbErrorMessage", () => {
    const failure = (message: string, code: string, constraint?: string) => {
      const error = new pg.DatabaseError(message, 0, "error");
      error.code = code;
      error.constraint = constraint;
      return new Error("Failed query", { cause: error });
    };

    test("a missing grant falls back to the action's own message", () => {
      expect(
        dbErrorMessage(
          failure("permission denied for table review_replies", "42501"),
        ),
      ).toBeNull();
    });

    test("a row level security refusal still reads as a permission problem", () => {
      expect(
        dbErrorMessage(
          failure(
            'new row violates row-level security policy for table "review_replies"',
            "42501",
          ),
        ),
      ).toBe("You don't have permission to do that");
    });

    test("the reply length check has its own message", () => {
      expect(
        dbErrorMessage(
          failure("check failed", "23514", "review_replies_content_check"),
        ),
      ).toBe("Replies can be 1 to 500 characters");
    });
  });

  describe("replySearchTerm", () => {
    test("needs two characters and drops a leading @", () => {
      expect(replySearchTerm(" a ")).toBeNull();
      expect(replySearchTerm("@ab")).toBe("ab");
      expect(replySearchTerm("  great  ")).toBe("great");
      expect(replySearchTerm("x".repeat(80))).toHaveLength(60);
    });
  });

  describe("parseReviewHref", () => {
    const id = "548a7b4e-cb4f-4274-8c12-5eb88e471f0b";

    test("reads the reply a notification points to", () => {
      expect(parseReviewHref(`/movie/68718?review=nathan&reply=${id}`)).toEqual(
        {
          media: "movie",
          replyId: id,
          tmdbId: 68718,
          username: "nathan",
        },
      );
    });

    test("falls back to who replied when there is no reply id", () => {
      expect(
        parseReviewHref("/movie/68718?review=nathan&from=Mehmet_K"),
      ).toEqual({
        from: "mehmet_k",
        media: "movie",
        tmdbId: 68718,
        username: "nathan",
      });
    });

    test("ignores a malformed reply id", () => {
      expect(parseReviewHref("/movie/68718?review=nathan&reply=nope")).toEqual({
        media: "movie",
        tmdbId: 68718,
        username: "nathan",
      });
    });

    test("reads the link to a series review", () => {
      expect(parseReviewHref(`/series/1399?review=nathan&reply=${id}`)).toEqual(
        {
          media: "series",
          replyId: id,
          tmdbId: 1399,
          username: "nathan",
        },
      );
      expect(parseReviewHref("/series/1399/season/1?review=nathan")).toBeNull();
    });
  });
});

describe("backend/tests/reviews", async () => {
  await isolate("backend", [
    [
      "#lib/tmdb",
      () => ({
        getAmbientPalette: async () => null,
      }),
    ],
  ]);
  const { PgDialect } = await import("drizzle-orm/pg-core");
  const {
    getMovieReviews,
    getReviewStats,
    getSeriesReviews,
    getSeriesReviewsPage,
  } = await import("#features/reviews");
  const WRITTEN = '"reviews"."content" <> ';

  function fakeSession(rows: unknown[] = []) {
    const wheres: string[] = [];
    const query = {
      from: () => query,
      innerJoin: () => query,
      limit: () => query,
      offset: () => query,
      orderBy: () => query,
      then: (done: (value: unknown[]) => unknown) =>
        Promise.resolve(rows).then(done),
      where: (condition: SQL) => {
        wheres.push(new PgDialect().sqlToQuery(condition).sql);
        return query;
      },
    };
    const session = {
      call: async () => [{ average: "4.5", rated: 3, total: 3 }],
      db: { select: () => query },
    } as unknown as Session;
    return { session, wheres };
  }

  const READ = { limit: 1, sort: "newest", tmdbId: 1, viewerId: "me" } as const;

  describe("a rating alone is not a review", () => {
    test("the viewer's own review has to have text", async () => {
      const { session, wheres } = fakeSession();
      await getMovieReviews({ ...READ, authorId: "me", session });
      expect(wheres).toHaveLength(2);
      for (const where of wheres) expect(where).toContain(WRITTEN);
    });

    test("a star filter still leaves out bare ratings", async () => {
      const { session, wheres } = fakeSession();
      await getMovieReviews({ ...READ, filter: "5", session });
      for (const where of wheres) expect(where).toContain(WRITTEN);
    });

    test("a member's entry can be read with only a rating", async () => {
      const { session, wheres } = fakeSession();
      await getMovieReviews({
        ...READ,
        session,
        username: "dana",
        withRatings: true,
      });
      for (const where of wheres) expect(where).not.toContain(WRITTEN);
    });

    test("the stats count ratings and reviews apart", async () => {
      const { session, wheres } = fakeSession([{ total: 1 }]);
      expect(await getReviewStats({ session, tmdbId: 1 })).toEqual({
        average: 4.5,
        rated: 3,
        total: 1,
      });
      expect(wheres[0]).toContain(WRITTEN);
    });
  });

  describe("a series rating alone is not a review", () => {
    const SERIES = '"account_series_reviews"."content"';

    test("the reviews list has to have text", async () => {
      const { session, wheres } = fakeSession();
      await getSeriesReviewsPage({
        sort: "newest",
        accountId: "me",
        kind: "written",
        session,
        viewerId: "me",
      });
      expect(wheres[0]).toContain(`${SERIES} <> `);
    });

    test("the ratings list has only bare ratings", async () => {
      const { session, wheres } = fakeSession();
      await getSeriesReviewsPage({
        sort: "newest",
        accountId: "me",
        kind: "ratings",
        session,
        viewerId: "me",
      });
      expect(wheres[0]).toContain(`${SERIES} = `);
    });

    test("a series' own page leaves out bare ratings", async () => {
      const { session, wheres } = fakeSession();
      await getSeriesReviews({ ...READ, filter: "5", session });
      expect(wheres).toHaveLength(2);
      for (const where of wheres) {
        expect(where).toContain(`${SERIES} <> `);
        expect(where).toContain("private.hides");
      }
    });
  });
});

describe("backend/tests/search", async () => {
  const tmdb = now(() => ({
    discoverMovies: vi.fn(),
    discoverSeries: vi.fn(),
    getSeasonCounts: vi.fn(),
    searchAnyMovies: vi.fn(),
    searchMovies: vi.fn(),
    searchPeople: vi.fn(),
    searchSeries: vi.fn(),
  }));
  await isolate("backend", [
    ["#lib/tmdb", () => tmdb],
    ["#lib/auth", () => ({ getViewerSession: vi.fn() })],
    ["#lib/db", () => ({ admin: vi.fn() })],
    ["#features/safety", () => ({ namesKeptFrom: vi.fn() })],
    [
      "#features/person",
      () => ({
        getPersonDetails: vi.fn(),
        searchPeople: tmdb.searchPeople,
      }),
    ],
  ]);
  const { ok } = await import("@omerdlw/core/result");
  const { searchMovieHits, searchPersonHits, searchSeriesHits } =
    await import("#features/search");
  const { respell } = await import("#features/search.spelling");
  const { MATCH_SCORE } = await import("@guffin/shared/features/search/model");
  const page = <T>(results: T[]) =>
    ok({ page: 1, results, totalPages: 1, totalResults: results.length });

  const film = (id: number, title: string, voteCount = 1000) => ({
    id,
    originalTitle: title,
    popularity: 20,
    posterPath: "/p.jpg",
    releaseYear: 1991,
    title,
    voteCount,
  });

  const LAMBS = film(274, "The Silence of the Lambs", 16_000);
  const INCEPTION = film(27205, "Inception", 36_000);

  const answering =
    <T extends { title?: string; name?: string }>(rows: T[]) =>
    async (query: string) =>
      page(
        rows.filter((row) =>
          query
            .toLowerCase()
            .split(" ")
            .every((word) =>
              (row.title ?? row.name)!.toLowerCase().includes(word),
            ),
        ),
      );

  beforeEach(() => {
    for (const mock of Object.values(tmdb)) mock.mockReset();
    tmdb.discoverMovies.mockResolvedValue(page([INCEPTION]));
    tmdb.discoverSeries.mockResolvedValue(page([]));
    tmdb.getSeasonCounts.mockResolvedValue({});
    tmdb.searchMovies.mockImplementation(answering([LAMBS, INCEPTION]));
    tmdb.searchAnyMovies.mockImplementation(answering([LAMBS, INCEPTION]));
    tmdb.searchPeople.mockResolvedValue(page([]));
    tmdb.searchSeries.mockResolvedValue(page([]));
  });

  describe("respell", () => {
    const titles = ["The Silence of the Lambs", "Inception", "The Godfather"];

    it.each([
      ["slience of the lambs", "silence of the lambs"],
      ["inceptoin", "inception"],
      ["the godfahter", "the godfather"],
      ["slience of the lam", "silence of the lam"],
    ])("reads %s as %s", (typed, meant) => {
      expect(respell(typed, titles)).toBe(meant);
    });

    it("leaves alone what is spelled right or is close to nothing", () => {
      expect(respell("inception", titles)).toBeNull();
      expect(respell("qwzx plmk", titles)).toBeNull();
    });
  });

  describe("a misspelled search", () => {
    it("finds a film by leaving out the word TMDB cannot read", async () => {
      const found = await searchMovieHits("slience of the lambs");
      expect(found.success && found.data.hits[0]?.title).toBe(LAMBS.title);
    });

    it("finds a well known film from a single misspelled word", async () => {
      const found = await searchMovieHits("inceptoin");
      expect(found.success && found.data.hits[0]?.title).toBe("Inception");
    });

    it("ranks a corrected hit below a real match", async () => {
      const found = await searchMovieHits("inceptoin");
      expect(found.success && found.data.hits[0]?.match).toBeLessThan(
        MATCH_SCORE.weak,
      );
    });

    it("asks nothing more of TMDB when the words are found", async () => {
      await searchMovieHits("inception");
      expect(tmdb.searchMovies).toHaveBeenCalledTimes(1);
      expect(tmdb.searchAnyMovies).not.toHaveBeenCalled();
    });

    it("corrects a series too", async () => {
      const show = {
        id: 1396,
        originalTitle: "Breaking Bad",
        popularity: 200,
        posterPath: "/p.jpg",
        firstAirYear: 2008,
        title: "Breaking Bad",
        voteCount: 15_000,
      };
      tmdb.discoverSeries.mockResolvedValue(page([show]));
      tmdb.searchSeries.mockImplementation(answering([show]));

      const found = await searchSeriesHits("braking bad");
      expect(found.success && found.data.hits[0]?.title).toBe("Breaking Bad");
    });

    it("corrects a person's name", async () => {
      const person = {
        id: 525,
        knownFor: [],
        knownForDepartment: "Directing",
        name: "Christopher Nolan",
        popularity: 20,
        profilePath: "/p.jpg",
      };
      tmdb.searchPeople.mockImplementation(answering([person]));

      const found = await searchPersonHits("cristopher nolan");
      expect(found.success && found.data.hits[0]?.name).toBe(
        "Christopher Nolan",
      );
    });
  });

  describe("the still of a hit", () => {
    it("comes with a film and with a series", async () => {
      tmdb.searchMovies.mockResolvedValue(
        page([{ ...INCEPTION, backdropPath: "/film.jpg" }]),
      );
      tmdb.searchSeries.mockResolvedValue(
        page([
          {
            backdropPath: "/show.jpg",
            firstAirYear: 2008,
            id: 1396,
            originalTitle: "Breaking Bad",
            popularity: 200,
            posterPath: "/p.jpg",
            title: "Breaking Bad",
            voteCount: 15_000,
          },
        ]),
      );

      const films = await searchMovieHits("inception");
      const shows = await searchSeriesHits("breaking bad");
      expect(films.success && films.data.hits[0]?.backdropPath).toBe(
        "/film.jpg",
      );
      expect(shows.success && shows.data.hits[0]?.backdropPath).toBe(
        "/show.jpg",
      );
    });
  });
});

describe("backend/tests/series", async () => {
  await isolate("backend", [
    [
      "#lib/cache",
      async (importOriginal) => ({
        ...(await importOriginal<typeof import("#lib/cache")>()),
        cachedFetch: (url: URL | string, init: RequestInit) => fetch(url, init),
      }),
    ],
  ]);
  const { readOutsideRatings } = await import("#lib/mdblist");
  const { getAnySeriesDetails } = await import("#lib/tmdb");
  const { toPersonEntries } =
    await import("@guffin/shared/features/detail/model");
  const { getSeries } = await import("@guffin/shared/features/person/credits");
  const {
    airSpan,
    parseSeasonNumber,
    parseSeriesId,
    seriesCertification,
    seriesDescription,
    seriesStatusFact,
  } = await import("@guffin/shared/features/series/model");
  const { personDetailsSchema, seasonDetailsSchema, seriesDetailsSchema } =
    await import("@guffin/shared/lib/tmdb.schemas");
  const RAW = {
    id: 1396,
    name: "Breaking Bad",
    original_name: "Breaking Bad",
    first_air_date: "2008-01-20",
    last_air_date: "2013-09-29",
    status: "Ended",
    number_of_seasons: 5,
    number_of_episodes: 62,
    episode_run_time: [0, 45],
    poster_path: "/poster.jpg",
    backdrop_path: "/backdrop.jpg",
    created_by: [{ id: 66633, name: "Vince Gilligan", profile_path: null }],
    networks: [{ id: 174, name: "AMC", logo_path: "/amc.png" }],
    seasons: [
      { id: 1, name: "Specials", season_number: 0, episode_count: 0 },
      { id: 2, name: "Season 1", season_number: 1, episode_count: 7 },
    ],
    content_ratings: {
      results: [
        { iso_3166_1: "DE", rating: "16" },
        { iso_3166_1: "US", rating: "TV-MA" },
      ],
    },
    recommendations: {
      results: [
        { id: 60059, name: "Better Call Saul", first_air_date: "2015-02-08" },
      ],
    },
  };

  describe("seriesDetailsSchema", () => {
    const series = seriesDetailsSchema.parse(RAW);

    it("reads a show into the film-shaped fields the detail page shares", () => {
      expect(series).toMatchObject({
        firstAirYear: 2008,
        lastAirYear: 2013,
        posterPath: "/poster.jpg",
        runtimeMinutes: 45,
        title: "Breaking Bad",
      });
      expect(series.credits).toEqual({ cast: [], crew: [] });
      expect(series.creators.map((c) => c.name)).toEqual(["Vince Gilligan"]);
      expect(series.recommendations[0]).toMatchObject({
        firstAirYear: 2015,
        title: "Better Call Saul",
      });
    });

    it("drops an empty specials season", () => {
      expect(series.seasons.map((season) => season.name)).toEqual(["Season 1"]);
    });

    it("falls back on an unknown status", () => {
      expect(
        seriesDetailsSchema.parse({ ...RAW, status: "Cancelled?" }).status,
      ).toBe("Ended");
    });
  });

  const part = (
    id: number,
    order: number,
    roles: [character: string, episodes: number][],
  ) => ({
    id,
    name: `Person ${id}`,
    order,
    total_episode_count: roles.reduce((sum, [, episodes]) => sum + episodes, 0),
    roles: roles.map(([character, episode_count]) => ({
      credit_id: `${id}-${character}`,
      character,
      episode_count,
    })),
  });

  const post = (id: number, jobs: [job: string, episodes: number][]) => ({
    id,
    name: `Person ${id}`,
    department: "Directing",
    total_episode_count: jobs.reduce((sum, [, episodes]) => sum + episodes, 0),
    jobs: jobs.map(([job, episode_count]) => ({
      credit_id: `${id}-${job}`,
      job,
      episode_count,
    })),
  });

  describe("series credits", () => {
    const { cast, crew } = toPersonEntries(
      seriesDetailsSchema.parse({
        ...RAW,
        aggregate_credits: {
          cast: [
            part(1, 0, [["Rachel", 228]]),
            part(2, 500, [["Guest", 1]]),
            part(3, 65, [["Ross", 228]]),
            part(4, 1050, [
              ["Waiter", 1],
              ["Gunther", 145],
            ]),
            part(5, 2, []),
          ],
          crew: [
            post(6, [["Director", 2]]),
            post(7, [
              ["Writer", 3],
              ["Director", 9],
            ]),
          ],
        },
      }),
    );

    it("bills whoever is in the most episodes first, in TMDB's order when level", () => {
      expect(cast.map((person) => person.id)).toEqual([1, 3, 4, 2, 5]);
    });

    it("names the part played in the most episodes", () => {
      expect(cast.map((person) => person.subtitle)).toEqual([
        "Rachel",
        "Ross",
        "Gunther",
        "Guest",
        "Cast",
      ]);
    });

    it("keeps every job, and puts the busiest of a kind first", () => {
      expect(crew.map((person) => [person.id, person.subtitle])).toEqual([
        [7, "Director / Writer"],
        [6, "Director"],
      ]);
    });
  });

  describe("series details request", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });

    it("asks for the credits of every season, not of the latest alone", async () => {
      vi.stubEnv("TMDB_READ_ACCESS_TOKEN", "test");
      const fetch = vi.fn().mockResolvedValue(Response.json(RAW));
      vi.stubGlobal("fetch", fetch);

      await getAnySeriesDetails(RAW.id);

      const url = new URL(String(fetch.mock.calls[0]![0]));
      const appended = url.searchParams.get("append_to_response")!.split(",");
      expect(appended).toContain("aggregate_credits");
      expect(appended).not.toContain("credits");
    });
  });

  describe("series model", () => {
    const series = seriesDetailsSchema.parse(RAW);

    it("parses only plain positive ids", () => {
      expect(parseSeriesId("1396")).toBe(1396);
      expect(parseSeriesId("0")).toBeNull();
      expect(parseSeriesId("12a")).toBeNull();
      expect(parseSeriesId("-3")).toBeNull();
    });

    it("spans the years an ended show aired and leaves a running one open", () => {
      expect(airSpan(series)).toBe("2008–2013");
      expect(airSpan({ ...series, status: "Returning Series" })).toBe("2008–");
      expect(airSpan({ ...series, lastAirYear: 2008 })).toBe("2008");
      expect(airSpan({ ...series, firstAirYear: null })).toBeNull();
    });

    it("describes the run and picks the US rating", () => {
      expect(seriesDescription(series)).toBe(
        "2008–2013 · 5 seasons · 62 episodes",
      );
      expect(seriesCertification(series)).toBe("TV-MA");
      expect(seriesStatusFact(series)).toBe("Ended");
      expect(seriesStatusFact({ ...series, status: "Canceled" })).toBe(
        "Canceled",
      );
    });
  });

  describe("seasons", () => {
    it("parses a season number, rejecting specials (0)", () => {
      expect(parseSeasonNumber("0")).toBeNull();
      expect(parseSeasonNumber("12")).toBe(12);
      expect(parseSeasonNumber("01")).toBeNull();
      expect(parseSeasonNumber("-1")).toBeNull();
      expect(parseSeasonNumber("1x")).toBeNull();
    });

    it("reads a season with its episodes and credits", () => {
      const season = seasonDetailsSchema.parse({
        id: 3572,
        name: "Season 1",
        season_number: 1,
        air_date: "2008-01-20",
        episodes: [
          {
            id: 1,
            name: "Pilot",
            episode_number: 1,
            runtime: 58,
            still_path: "/still.jpg",
            vote_average: 8.1,
          },
          { id: 2, name: "Broken", episode_number: "x" },
        ],
      });
      expect(season.airYear).toBe(2008);
      expect(season.episodes).toHaveLength(1);
      expect(season.episodes[0]).toMatchObject({
        number: 1,
        runtimeMinutes: 58,
        stillPath: "/still.jpg",
      });
      expect(season.credits).toEqual({ cast: [], crew: [] });
    });
  });

  describe("a person's series credits", () => {
    const credit = (over: object) => ({
      id: 1,
      credit_id: "c",
      name: "Show",
      first_air_date: "2010-01-01",
      poster_path: "/p.jpg",
      vote_count: 10,
      episode_count: 3,
      genre_ids: [18],
      ...over,
    });
    const person = personDetailsSchema.parse({
      id: 7,
      name: "Someone",
      tv_credits: {
        cast: [
          credit({ id: 1, character: "Walter" }),
          credit({ id: 2, character: "Self", genre_ids: [18] }),
          credit({ id: 3, character: "Host", genre_ids: [10767] }),
          credit({ id: 4, character: "Archive Footage" }),
        ],
        crew: [credit({ id: 1, job: "Producer", department: "Production" })],
      },
    });

    it("drops talk shows, self appearances and archive footage", () => {
      expect(person.seriesCredits.cast.map((c) => c.id)).toEqual([1]);
      expect(person.seriesCredits.crew.map((c) => c.id)).toEqual([1]);
    });

    it("merges the roles of one show into a single entry", () => {
      expect(getSeries(person)).toEqual([
        {
          detail: "as Walter · Producer · 3 episodes",
          id: 1,
          impact: 10,
          posterPath: "/p.jpg",
          title: "Show",
          year: 2010,
        },
      ]);
    });
  });

  describe("series ratings", () => {
    const stored = [
      { source: "imdb", value: 8.9 },
      { source: "letterboxd", value: 4.1 },
      { source: "trakt", score: 91 },
      { source: "tomatoes", score: 96 },
    ];

    it("never reads Letterboxd for a series", () => {
      expect(
        readOutsideRatings(stored, "series").map((rating) => rating.source),
      ).toEqual(["imdb", "tomatoes", "trakt"]);
      expect(
        readOutsideRatings(stored, "movie").map((rating) => rating.source),
      ).toContain("letterboxd");
    });
  });
});

describe("backend/tests/sim", async () => {
  await isolate("backend", []);
  const { buildFixture } = await import("../backend/sim/fixture.mjs");
  const { simulate } = await import("../backend/sim/simulate.mjs");
  type Row = Record<string, unknown>;

  async function run(users: number) {
    const rows = new Map<string, Row[]>();
    const sink = {
      emit(table: string, row: Row) {
        const list = rows.get(table) ?? [];
        list.push(row);
        rows.set(table, list);
      },
      async settle() {},
    };
    const now = Date.parse("2026-12-20T12:00:00Z");
    await simulate({
      catalog: buildFixture({ now }),
      now,
      seed: 7,
      sink,
      users,
    });
    return (table: string) => rows.get(table) ?? [];
  }

  describe("simulation", () => {
    let rows: (table: string) => Row[] = () => [];
    beforeAll(async () => {
      rows = await run(150);
    }, 120_000);

    test("fills films, series and the newer features", () => {
      for (const table of [
        "accounts",
        "account_watched",
        "account_diary",
        "reviews",
        "review_likes",
        "review_replies",
        "account_series",
        "account_series_diary",
        "account_series_reviews",
        "account_series_review_likes",
        "account_series_likes",
        "lists",
        "list_items",
        "notifications",
        "account_activity",
      ]) {
        expect(rows(table).length, table).toBeGreaterThan(0);
      }
    });

    test("series get attention close to films", () => {
      const films = new Set(rows("account_watched").map((row) => row.tmdb_id))
        .size;
      const filmWatchers = rows("account_watched").length / films;
      const shows = new Set(rows("account_series").map((row) => row.tmdb_id))
        .size;
      const seriesWatchers = rows("account_series").length / shows;
      expect(seriesWatchers / filmWatchers).toBeGreaterThan(0.6);
    });

    test("replies follow the reply rules", () => {
      const reviews = new Map(
        [...rows("reviews"), ...rows("account_series_reviews")].map((row) => [
          row.id,
          row,
        ]),
      );
      const replies = rows("review_replies");
      expect(replies.some((reply) => reply.series_review_id)).toBe(true);
      for (const reply of replies) {
        const review = reviews.get(reply.review_id ?? reply.series_review_id);
        expect(review?.tmdb_id).toBeTruthy();
        expect(review?.account_id).not.toBe(reply.account_id);
        expect(String(reply.created_at) >= String(review?.created_at)).toBe(
          true,
        );
        expect(String(reply.content).length).toBeLessThanOrEqual(500);
      }
    });

    test("members say something, and answer and like it by the rules", () => {
      const posts = new Map(rows("posts").map((row) => [row.id, row]));
      const all = [...posts.values()];
      const likes = rows("post_likes");
      expect(all.filter((post) => !post.parent_id).length).toBeGreaterThan(100);
      expect(all.some((post) => post.parent_id)).toBe(true);
      for (const post of all) {
        expect(post.content).not.toMatch(/[{}]|undefined/);
        expect(String(post.content).length).toBeLessThanOrEqual(500);
        expect(post.replies_count).toBe(
          all.filter(({ parent_id }) => parent_id === post.id).length,
        );
        expect(post.likes_count).toBe(
          likes.filter(({ post_id }) => post_id === post.id).length,
        );
        const parent = posts.get(post.parent_id);
        if (!post.parent_id) continue;
        expect(String(post.created_at) >= String(parent?.created_at)).toBe(
          true,
        );
        expect(post.root_id).toBe(parent?.root_id ?? parent?.id);
      }
      for (const like of likes)
        expect(posts.get(like.post_id)?.account_id).not.toBe(like.account_id);
    });

    test("nothing is dated in the future", () => {
      const now = "2026-12-20T12:00:00.000Z";
      for (const table of [
        "account_activity",
        "notifications",
        "review_replies",
        "account_diary",
        "posts",
        "post_likes",
      ]) {
        for (const row of rows(table))
          expect(String(row.created_at) <= now, table).toBe(true);
      }
    });

    test("usernames and activity keys are unique", () => {
      const names = rows("accounts").map((row) => row.username);
      expect(new Set(names).size).toBe(names.length);
      const keys = rows("account_activity").map(
        (row) => `${row.account_id}:${row.dedupe_key}`,
      );
      expect(new Set(keys).size).toBe(keys.length);
    });
  });
});

describe("backend/tests/spotlight.actions", async () => {
  const state = now(() => ({
    aired: [
      { airDate: "2011-04-17", episode: 1, season: 1 },
      { airDate: "2011-06-19", episode: 2, season: 1 },
      { airDate: "2012-04-01", episode: 1, season: 2 },
    ],
    calls: [] as { args: Record<string, unknown>; name: string }[],
    cursor: null as { episode: number; season: number } | null,
    listKind: "movie",
    loads: 0,
    peak: 0,
    releaseDate: "2016-12-01",
    returns: { changed: ["watched"] } as unknown,
  }));
  await isolate("backend", [
    [
      "#lib/auth",
      () => ({
        getOptionalUser: async () => ({ id: "u" }),
        requireUser: async () => ({ id: "u" }),
      }),
    ],
    [
      "#lib/security",
      () => ({
        checkRateLimit: async () => ({ success: true }),
      }),
    ],
    [
      "#lib/db",
      async (original) => ({
        ...(await original<typeof import("#lib/db")>()),
        viewer: () => ({
          call: async (name: string, args: Record<string, unknown>) => {
            state.calls.push({ args, name });
            return state.returns;
          },
          db: {
            select: () => ({
              from: () => ({
                where: () => ({
                  limit: async () => [{ kind: state.listKind }],
                }),
              }),
            }),
          },
        }),
      }),
    ],
    [
      "#lib/tmdb",
      async (original) => ({
        ...(await original<typeof import("#lib/tmdb")>()),
        getMovieDetails: async (id: number) => {
          state.loads += 1;
          state.peak = Math.max(state.peak, state.loads);
          await new Promise((resolve) => setTimeout(resolve, 1));
          state.loads -= 1;
          return {
            data: {
              backdropPath: null,
              genres: [],
              id,
              originalTitle: null,
              posterPath: null,
              releaseDate: state.releaseDate,
              title: `Film ${id}`,
            },
            success: true,
          };
        },
        getAiredEpisodes: async () => state.aired,
        getAnySeriesDetails: async () => ({
          data: {
            backdropPath: null,
            firstAirDate: "2011-04-17",
            genres: [],
            originalTitle: null,
            posterPath: null,
            title: "Game of Thrones",
          },
          success: true,
        }),
      }),
    ],
    [
      "#features/log",
      async (original) => ({
        ...(await original<typeof import("#features/log")>()),
        readMovieLog: async () => ({ film: true }),
        readSeriesLog: async () => ({ cursor: state.cursor }),
      }),
    ],
  ]);

  const {
    addToListAction,
    createSpotlightListAction,
    saveTitleAction,
    undoSpotlightAction,
  } = await import("#features/spotlight");
  const { impliedParts } =
    await import("@guffin/shared/features/spotlight/model");

  const ID = "0b6f7a4e-2c1d-4e5f-8a9b-0c1d2e3f4a5b";
  const change = () => state.calls[0]?.args.p_change;

  beforeEach(() => {
    state.calls = [];
    state.cursor = null;
    state.listKind = "movie";
    state.peak = 0;
    state.releaseDate = "2016-12-01";
    state.returns = { changed: ["watched"] };
  });

  describe("impliedParts", () => {
    test("names only what the sentence did not ask for", () => {
      expect(impliedParts({ liked: true }, ["watched", "like"])).toEqual([
        "watched",
      ]);
      expect(
        impliedParts({ day: "2024-01-01", rating: 4 }, [
          "watched",
          "diary",
          "rating",
          "watchlist",
        ]),
      ).toEqual(["watchlist"]);
    });
  });

  describe("saveTitleAction for a film", () => {
    test("sends only what was filled", async () => {
      state.returns = { changed: ["watched", "like"] };
      const result = await saveTitleAction(ID, "movie", 5, { liked: true });
      expect(state.calls).toHaveLength(1);
      expect(state.calls[0]?.name).toBe("save_film_parts");
      expect(change()).toEqual({ liked: true });
      expect(result).toEqual({
        canUndo: true,
        changed: ["watched", "like"],
        implied: ["watched"],
        log: { film: true },
        success: true,
      });
    });

    test("tells a day from no date", async () => {
      await saveTitleAction(ID, "movie", 5, { day: "2024-01-01" });
      expect(change()).toEqual({ watched: true, watchedOn: "2024-01-01" });
      state.calls = [];
      await saveTitleAction(ID, "movie", 5, { day: null });
      expect(change()).toEqual({ watched: true });
    });

    test("has nothing to undo when nothing changed", async () => {
      state.returns = { changed: [] };
      const result = await saveTitleAction(ID, "movie", 5, { liked: true });
      expect(result).toMatchObject({ canUndo: false, success: true });
    });

    test.each([
      [{ rating: 5.5 }, "Ratings go from half a star to five stars"],
      [{ day: "2999-01-01" }, "You can't log a movie in the future"],
      [{ day: "2016-01-01" }, "This movie wasn't out yet on that day"],
      [{}, expect.any(String)],
      [{ season: 1 }, expect.any(String)],
    ])("refuses %j", async (input, error) => {
      expect(await saveTitleAction(ID, "movie", 5, input)).toEqual({
        error,
        success: false,
      });
      expect(state.calls).toEqual([]);
    });

    test("an unreleased film can only go on the watchlist", async () => {
      state.releaseDate = "2999-01-01";
      expect(await saveTitleAction(ID, "movie", 5, { rating: 4 })).toEqual({
        error: "This movie is not out yet",
        success: false,
      });
      const listed = await saveTitleAction(ID, "movie", 5, { watchlist: true });
      expect(listed.success).toBe(true);
    });
  });

  describe("saveTitleAction for a series", () => {
    test("turns a season into progress and its rating", async () => {
      await saveTitleAction(ID, "series", 5, {
        day: "2024-01-01",
        rating: 5,
        season: 1,
      });
      expect(state.calls[0]?.name).toBe("save_series_parts");
      expect(change()).toEqual({
        progress: {
          airedTotal: 3,
          completed: false,
          episode: 2,
          season: 1,
          watchedCount: 2,
        },
        seasonRating: { rating: 5, season: 1 },
        watchedOn: "2024-01-01",
      });
    });

    test("the last season completes it", async () => {
      await saveTitleAction(ID, "series", 5, { day: null, season: 2 });
      expect(change()).toMatchObject({
        progress: { completed: true, watchedCount: 3 },
      });
    });

    test("a rating without a season is the whole series'", async () => {
      await saveTitleAction(ID, "series", 5, { rating: 4 });
      expect(change()).toEqual({ rating: 4 });
    });

    test.each([
      [{ day: null, season: 9 }, "That season hasn't aired yet"],
      [
        { day: "2011-05-01", season: 1 },
        "This season wasn't over yet on that day",
      ],
      [
        { day: "2999-01-01", season: 1 },
        "You can't log a series in the future",
      ],
      [{ day: null }, expect.any(String)],
    ])("refuses %j", async (input, error) => {
      expect(await saveTitleAction(ID, "series", 5, input)).toEqual({
        error,
        success: false,
      });
      expect(state.calls).toEqual([]);
    });
  });

  describe("lists", () => {
    const draft = { isPrivate: true, kind: "movie" as const, title: "Night" };
    const ids = (count: number) =>
      Array.from({ length: count }, (_, i) => i + 1);

    test("holds each title once, up to 50, loading a few at a time", async () => {
      state.returns = { id: ID, slug: "night" };
      const result = await createSpotlightListAction(ID, draft, [
        ...ids(50),
        3,
        4,
      ]);
      expect(result).toEqual({ count: 50, slug: "night", success: true });
      expect(state.calls[0]?.args.p_items).toHaveLength(50);
      expect(state.peak).toBeLessThanOrEqual(8);
    });

    test.each([[[]], [ids(51)]])("refuses %#", async (tmdbIds) => {
      const result = await createSpotlightListAction(ID, draft, tmdbIds);
      expect(result.success).toBe(false);
      expect(state.calls).toEqual([]);
    });

    test("a series list takes no film", async () => {
      state.listKind = "series";
      expect(await addToListAction(ID, "movie", 5, ID)).toEqual({
        error: "Films can only go in a film list",
        success: false,
      });
    });
  });

  test("undo answers with the log as it is now", async () => {
    state.returns = "undone";
    const target = { kind: "movie" as const, tmdbId: 5 };
    expect(await undoSpotlightAction(ID, target)).toEqual({
      log: { film: true },
      outcome: "undone",
      success: true,
    });
    expect(await undoSpotlightAction(ID, null)).toMatchObject({ log: null });
  });
});

describe("backend/tests/spotlight.queries", async () => {
  const state = now(() => ({
    parts: new Map<number, { id: number; title: string }[] | null>(),
    requests: [] as string[],
    results: [] as { id: number; name: string; posterPath: string | null }[],
  }));
  await isolate("backend", [
    [
      "react",
      async (original) => ({
        ...(await original<typeof import("react")>()),
        cache: (work: unknown) => work,
      }),
    ],
    [
      "#lib/tmdb",
      async (original) => ({
        ...(await original<typeof import("#lib/tmdb")>()),
        getMovieDetails: async () => ({
          data: {
            credits: {
              cast: Array.from({ length: 20 }, (_, index) => ({
                character: index ? "" : "Mia",
                creditId: `c${index}`,
                id: Math.max(1, index),
                name: `Actor ${index}`,
                order: index,
                profilePath: null,
              })),
            },
          },
          success: true,
        }),
        getTmdbTransport: () => ({
          request: async ({ path }: { path: string }) => {
            state.requests.push(path);
            return { data: { results: state.results }, success: true };
          },
        }),
      }),
    ],
    [
      "#features/movie",
      () => ({
        getCollection: async (id: number) => {
          const parts = state.parts.get(id);
          return parts
            ? { data: { id, name: `C${id}`, parts }, success: true }
            : { error: { kind: "unavailable" }, success: false };
        },
      }),
    ],
  ]);

  const { getLeadingCast, searchCollections } =
    await import("#features/spotlight");

  const films = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      id: index + 1,
      title: `Film ${index + 1}`,
    }));

  beforeEach(() => {
    state.parts = new Map();
    state.requests = [];
    state.results = [1, 2, 3, 4].map((id) => ({
      id,
      name: `C${id}`,
      posterPath: null,
    }));
  });

  describe("searchCollections", () => {
    test("gives the first three with their films", async () => {
      for (const id of [1, 2, 3, 4]) state.parts.set(id, films(id + 1));
      const found = await searchCollections("matrix");
      expect(
        found.success && found.data.map(({ films }) => films.length),
      ).toEqual([2, 3, 4]);
      expect(found).toMatchObject({
        data: [
          { films: films(2), id: 1, name: "C1", posterPath: null },
          {},
          {},
        ],
      });
    });

    test("leaves out what did not load and what holds one film", async () => {
      state.parts.set(1, films(1));
      state.parts.set(3, films(4));
      const found = await searchCollections("matrix");
      expect(found.success && found.data.map(({ id }) => id)).toEqual([3]);
      expect(found).toMatchObject({ complete: false });
    });

    test("asks nothing for a single letter", async () => {
      expect(await searchCollections(" m ")).toMatchObject({
        data: [],
        success: true,
      });
      expect(state.requests).toEqual([]);
    });
  });

  test("the cast is the first twelve people, each once", async () => {
    const cast = await getLeadingCast("movie", 5);
    expect(cast).toHaveLength(12);
    expect(new Set(cast?.map(({ id }) => id)).size).toBe(12);
    expect(cast?.[0]).toEqual({
      id: 1,
      name: "Actor 0",
      profilePath: null,
      role: "Mia",
    });
  });
});

describe("backend/tests/tmdb.length", async () => {
  const request = now(() => vi.fn());
  await isolate("backend", [
    [
      "#lib/tmdb.transport",
      () => ({
        getTmdbTransport: () => ({ request }),
      }),
    ],
  ]);

  const { getShortsWith, onlyFeatures, onlySeries } =
    await import("#lib/tmdb.length");

  const known = (data: unknown) => ({ data, success: true });

  afterEach(() => request.mockReset());

  describe("onlyFeatures", () => {
    it("leaves out what is under an hour, and keeps what has no length", async () => {
      const lengths: Record<string, unknown> = {
        "/movie/1": known(59),
        "/movie/2": known(60),
        "/movie/3": known(null),
        "/movie/4": { error: { kind: "timeout" }, success: false },
      };
      request.mockImplementation(({ path }) => Promise.resolve(lengths[path]));
      const kept = await onlyFeatures([
        { id: 1 },
        { id: 2 },
        { id: 3 },
        { id: 4 },
      ]);
      expect(kept.map(({ id }) => id)).toEqual([2, 3, 4]);
    });

    it("looks up a long row a few at a time, and all of it", async () => {
      let out = 0;
      let most = 0;
      request.mockImplementation(async () => {
        most = Math.max(most, ++out);
        await new Promise((done) => setTimeout(done, 1));
        out--;
        return known(100);
      });
      const films = Array.from({ length: 60 }, (_, at) => ({ id: at + 1 }));
      expect(await onlyFeatures(films)).toHaveLength(60);
      expect(most).toBeLessThanOrEqual(16);
    });
  });

  describe("onlySeries", () => {
    it("looks up only what its row does not settle", async () => {
      const drama = { genreIds: [18], title: "A Series", voteCount: 900 };
      const kind = {
        episodes: 5,
        format: "Scripted",
        genreIds: [18],
        minutes: 3,
        originalTitle: null,
        title: "A Series",
      };
      const kinds: Record<string, unknown> = {
        "/tv/2": known(kind),
        "/tv/3": known({ ...kind, minutes: 50 }),
        "/tv/4": { error: { kind: "timeout" }, success: false },
      };
      request.mockImplementation(({ path }) => Promise.resolve(kinds[path]));
      const kept = await onlySeries([
        { ...drama, id: 1 },
        { ...drama, id: 2, voteCount: 1 },
        { ...drama, id: 3, voteCount: 1 },
        { ...drama, id: 4, voteCount: 1 },
        { ...drama, id: 5, title: "A Series: Webisodes" },
      ]);
      expect(kept.map(({ id }) => id)).toEqual([1, 3, 4]);
      expect(request).toHaveBeenCalledTimes(3);
    });
  });

  describe("getShortsWith", () => {
    it("reads every page", async () => {
      request.mockImplementation(({ query }) =>
        Promise.resolve(known({ results: [query.page], totalPages: 3 })),
      );
      expect([...(await getShortsWith(7))].sort()).toEqual([1, 2, 3]);
    });
  });
});

describe("backend/tests/tmdb", async () => {
  await isolate("backend", []);
  const { z } = await import("zod");
  const { createTmdbTransport } = await import("#lib/tmdb");
  const { initialsOf } = await import("@guffin/shared/lib/format");
  afterEach(() => vi.unstubAllGlobals());

  const transport = () =>
    createTmdbTransport({ config: () => ({ accessToken: "test" }) });

  const request = { path: "/tv/1", schema: z.object({ id: z.number() }) };

  const bodyThatFails = (error: Error) => ({
    headers: new Headers(),
    json: () => Promise.reject(error),
    ok: true,
    status: 200,
  });

  describe("TMDB transport", () => {
    test("a body cut off on the way is asked for again", async () => {
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(bodyThatFails(new TypeError("terminated")))
        .mockResolvedValueOnce(Response.json({ id: 1 }));
      vi.stubGlobal("fetch", fetch);

      const result = await transport().request(request);

      expect(result).toEqual({ data: { id: 1 }, success: true });
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    test("a body that is not JSON is an invalid response, not retried", async () => {
      const fetch = vi
        .fn()
        .mockResolvedValue(bodyThatFails(new SyntaxError("Unexpected token")));
      vi.stubGlobal("fetch", fetch);

      const result = await transport().request(request);

      expect(result).toMatchObject({
        error: { kind: "invalid_response" },
        success: false,
      });
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("initialsOf", () => {
    test.each([
      ["Gabriel Lefebvre", "GL"],
      ["Mason R.", "MR"],
      ["Ezgi", "EZ"],
      ["Cem 🎬", "CE"],
      ["Mia ✨", "MI"],
      ["🎬 Şule Öz", "ŞÖ"],
      ["🍿", "?"],
      ["", "?"],
      [undefined, "?"],
    ])("%s is %s", (name, initials) => {
      expect(initialsOf(name)).toBe(initials);
      expect(initialsOf(name).isWellFormed()).toBe(true);
    });
  });
});

describe("frontend/tests/design/radius", async () => {
  await isolate("frontend", []);
  const { readdirSync, readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { CORNERS, nested, RADIUS } = await import("@/design/tokens/shape");
  const src = join(join_(ROOT, "frontend/tests/design"), "../../src");
  const sources = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((path) => /\.(css|tsx?)$/.test(path))
    .map((path) => ({ path, text: readFileSync(join(src, path), "utf8") }));

  const found = (pattern: RegExp, allowed: (match: string) => boolean) =>
    sources.flatMap(({ path, text }) =>
      [...text.matchAll(pattern)]
        .map(([match]) => match)
        .filter((match) => !allowed(match))
        .map((match) => `${path}: ${match}`),
    );

  const STEPS =
    /^rounded-(?:[trbl]{1,2}-)?(?:ui-(?:xs|sm|md|lg)|hair|mark|row|shell|tile|full|none|\[inherit\])$/;

  describe("corners", () => {
    test("run parallel from the dock to the picture in its row", () => {
      expect(nested(RADIUS.shell, 12)).toBe(RADIUS.md);
      expect(nested(RADIUS.md, 4)).toBe(RADIUS.row);
      expect(nested(RADIUS.md, 8)).toBe(RADIUS.tile);
    });

    test("reach the styles by name, each of them", () => {
      const { text } = sources.find(({ path }) => path.endsWith("base.css"))!;
      for (const name of Object.keys(CORNERS))
        expect(text).toContain(`: var(${name});`);
    });

    test("are written by the name of a step, never as a value", () => {
      expect(
        found(
          /(?<![\w-])rounded-(?:\[[^\]\s]*\]|[a-z0-9]+(?:-[a-z0-9]+)*)/g,
          (match) => STEPS.test(match),
        ),
      ).toEqual([]);
      expect(
        found(/borderRadius: ?["'`]?\d[^,;\n]*/g, (match) =>
          match.endsWith('"50%"'),
        ),
      ).toEqual([]);
      expect(
        found(/border(?:-[a-z]+)*-radius: [^;]+;/g, (match) =>
          /: (?:9999px|50%|inherit|(?:var\(--radius-[a-z-]+\)|0| )+);$/.test(
            match,
          ),
        ),
      ).toEqual([]);
    });
  });
});

describe("frontend/tests/design/surface", async () => {
  await isolate("frontend", []);
  const { readdirSync, readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { CHOSEN, CONTROL, FLOAT_CONTROL, PANE, PLATE } =
    await import("@/design/tokens/surface");
  const src = join(join_(ROOT, "frontend/tests/design"), "../../src");
  const sources = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((path) => /\.(css|tsx?)$/.test(path))
    .map((path) => ({ path, text: readFileSync(join(src, path), "utf8") }));

  const having = (pattern: RegExp) =>
    sources.filter(({ text }) => pattern.test(text)).map(({ path }) => path);

  describe("surfaces", () => {
    test("nothing is made of glass", () => {
      expect(having(/ui-glass|liquid/)).toEqual([]);
    });

    test("only a pane filters what is behind it, and only by blur", () => {
      expect(having(/backdrop-(blur|filter)/)).toEqual([
        join("design", "styles", "base.css"),
      ]);
    });

    test("what floats over the dock is made as the dock is", () => {
      expect(PANE.split(" ")).toContain("pane");
      expect(FLOAT_CONTROL.startsWith(`${PANE} `)).toBe(true);
    });

    test("a package part that is a pane loses its own fill to the pane's", () => {
      const base = sources.find(({ path }) => path.endsWith("base.css"))!.text;
      const pane = base.slice(base.indexOf("@utility pane"));
      const body = pane.slice(0, pane.indexOf("\n}\n"));

      expect(body).toMatch(
        /&\[data-part\] \{\s*background-color: var\(--pane-fill\);/,
      );
      expect(body).toMatch(
        /&\[data-part\]:is\(\[data-hovered\], \[data-focused\], \[data-open\]\) \{\s*background-color: var\(--pane-hover\);/,
      );
      expect(base).toContain(
        '[data-part="segmented"].bg-ui-control:not(.pane)',
      );
    });

    test("what lies on the page is not, so it cannot change as its parent fades", () => {
      for (const lying of [PLATE, CONTROL, CHOSEN]) {
        expect(lying.split(" ")).not.toContain("pane");
      }
    });
  });
});

describe("frontend/tests/features/account/ahead", async () => {
  await isolate("frontend", []);
  const { comingMember, forgetMember, guessMember, memberIn } =
    await import("@/features/account/ahead");
  const at = (path: string) => new URL(path, "http://site");

  test("a press tells who comes, and a drawn initial is no picture", () => {
    expect(
      guessMember(at("/account/dolly%20r"), { name: "Harper", src: "/a.jpg" }),
    ).toEqual({
      avatarUrl: "/a.jpg",
      description: "@dolly r",
      name: "Harper",
      url: "http://site/account/dolly%20r",
      username: "dolly r",
    });
    const plain = guessMember(at("/account/zara61"), {
      name: "",
      src: "data:image/x",
    });
    expect(plain).toMatchObject({ avatarUrl: null, name: "zara61" });
  });

  test("the member is found in what their page was read with", () => {
    const account = { displayName: "", isPrivate: true, username: "zara61" };
    expect(
      memberIn(
        [undefined, { missing: true }, { account }],
        at("/account/zara61"),
      ),
    ).toEqual({
      avatarUrl: null,
      description: "@zara61 · Private",
      name: "zara61",
      url: "http://site/account/zara61",
      username: "zara61",
    });
    expect(memberIn([null, { films: [] }], at("/account/zara61"))).toBeNull();
  });

  test("leaving one member does not take out the next", () => {
    comingMember.publish(guessMember(at("/account/b"), { name: "", src: "" }));
    forgetMember("a");
    expect(comingMember.getSnapshot()?.username).toBe("b");
    forgetMember("B");
    expect(comingMember.getSnapshot()).toBeNull();
  });
});

describe("frontend/tests/features/account/title", async () => {
  await isolate("frontend", []);
  const { accountTitle } = await import("@/features/account/title");
  const james = { displayName: "James", username: "james33" };

  test("a profile is titled by its name and handle", () => {
    expect(accountTitle(james)).toBe("James (@james33)");
  });

  test("a tab of a profile names the tab", () => {
    expect(accountTitle(james, "Diary")).toBe("James · Diary");
  });

  test("an account without a name goes by its handle", () => {
    const nameless = { displayName: " ", username: "james33" };
    expect(accountTitle(nameless)).toBe("@james33");
    expect(accountTitle(nameless, "Diary")).toBe("@james33 · Diary");
  });
});

describe("frontend/tests/features/detail/awards", async () => {
  await isolate("frontend", []);
  const { titleGroups } = await import("@/features/detail/awards/model");
  const item = (over: Partial<AwardItem>): AwardItem => ({
    category: "Best Actor",
    ceremony: "",
    key: "a",
    organizationId: "o",
    organizationTitle: "Academy Awards",
    posterPath: null,
    prestige: 0,
    project: "Heat",
    projectId: 1,
    recipients: [],
    won: false,
    year: "1996",
    ...over,
  });

  describe("awards under their titles", () => {
    const groups = titleGroups(
      [
        item({ key: "lost" }),
        item({ key: "won", project: "Serpico", projectId: 2, won: true }),
        item({
          key: "poster",
          posterPath: "/s.jpg",
          prestige: 3,
          project: "Serpico",
          projectId: 2,
        }),
      ],
      true,
    );

    test("what won comes first, and each counts its own", () =>
      expect(
        groups.map(({ nominations, title, wins }) => [
          title,
          wins,
          nominations,
        ]),
      ).toEqual([
        ["Serpico", 1, 1],
        ["Heat", 0, 1],
      ]));

    test("a title has the first poster any of its awards knows", () =>
      expect(groups[0]!.poster).toEqual({ id: 2, path: "/s.jpg" }));

    test("by category, a work has no poster", () => {
      const [group] = titleGroups([item({})], false);
      expect(group!.title).toBe("Lead Actor");
      expect(group!.poster).toBeNull();
    });
  });
});

describe("frontend/tests/features/detail/chorus", async () => {
  await isolate("frontend", []);
  const {
    cardsFor,
    columnsFor,
    dealColumns,
    isDrawable,
    lettersShown,
    shapesFor,
    CARDS_MOST,
  } = await import("../frontend/src/features/title/shared/chorus/model");
  describe("columnsFor", () => {
    it("gives a wider wall more columns, and never more than it has cards", () => {
      expect(
        [390, 820, 1280, 1440, 1920].map((at) => columnsFor(at, 20)),
      ).toEqual([1, 2, 3, 4, 5]);
      expect(columnsFor(1920, 2)).toBe(2);
      expect(columnsFor(1920, 0)).toBe(1);
    });

    it("has a shorter wall on a phone", () => {
      expect(cardsFor(1)).toBeLessThan(cardsFor(2));
    });

    it("never has room for more cards than are read", () => {
      expect(cardsFor(columnsFor(9999, 999))).toBeLessThanOrEqual(CARDS_MOST);
    });
  });

  describe("shapesFor", () => {
    it("begins the headline's column at the top, and none beside it at one height", () => {
      for (const columns of [1, 2, 3, 4, 5]) {
        const drops = shapesFor(columns).map(({ drop }) => drop);
        expect(drops).toHaveLength(columns);
        expect(drops[0]).toBe(0);
        expect(new Set(drops).size).toBe(columns);
      }
    });
  });

  describe("dealColumns", () => {
    const even = (columns: number) =>
      Array.from({ length: columns }, () => ({ drop: 0, gap: 3, grow: 1 }));
    const letters = (card: number) => card;

    it("puts the first cards along the top", () => {
      const columns = dealColumns([90, 80, 70, 10], even(3), letters);
      expect(columns.map(([first]) => first)).toEqual([90, 80, 70]);
    });

    it("gives the next card to the shortest column and loses none", () => {
      const cards = [900, 20, 30, 40, 50];
      const columns = dealColumns(cards, even(2), letters);
      expect(columns[0]).toEqual([900]);
      expect(columns[1]).toEqual([20, 30, 40, 50]);
    });
  });

  describe("dealColumns over an uneven top", () => {
    it("fills a column that begins low with fewer cards, and begins at the first", () => {
      const [first, second] = dealColumns(
        Array.from({ length: 12 }, (_, at) => at),
        [
          { drop: 0, gap: 3, grow: 1 },
          { drop: 30, gap: 3, grow: 1 },
        ],
        () => 100,
      );
      expect(first![0]).toBe(0);
      expect(first!.length).toBeGreaterThan(second!.length);
    });
  });

  describe("lettersShown", () => {
    it("counts only what a card shows before it is opened", () => {
      expect(lettersShown("a".repeat(300), false)).toBe(300);
      expect(lettersShown("a".repeat(4000), false)).toBeLessThan(1000);
      expect(lettersShown("a".repeat(4000), true)).toBeLessThan(100);
    });
  });

  describe("isDrawable", () => {
    it("takes scripts whose letters stand alone", () => {
      expect(isDrawable("Görüntü yönetimi büyüleyici! 10/10 🍿")).toBe(true);
      expect(isDrawable("Отличный фильм")).toBe(true);
    });

    it("leaves joined and stacked scripts to the browser", () => {
      expect(isDrawable("فيلم رائع")).toBe(false);
      expect(isDrawable("शानदार फ़िल्म")).toBe(false);
    });
  });
});

describe("frontend/tests/features/feed", async () => {
  await isolate("frontend", []);
  const { homeRedirect } = await import("@/features/feed/address");
  const { readFeedTab } = await import("@guffin/shared/features/posts/model");
  const { placeHref } = await import("@/features/spotlight/places");
  const to = (path: string) => homeRedirect(new URL(path, "http://s"));

  test("a link to films or series leads to Discover, for guests too", () => {
    expect(to("/?m=series")).toBe("/discover?m=series");
    expect(to("/?m=movies")).toBe("/discover?m=movies");
    expect(to("/")).toBeNull();
    expect(to("/?tab=everyone")).toBeNull();
    expect(to("/discover?m=series")).toBeNull();
  });

  test("home and Discover are places of their own", () => {
    expect(placeHref("discover", null)).toBe("/discover");
    expect(placeHref("home", null)).toBe("/");
  });

  test("Everyone, in a link or a kept choice, is For you", () => {
    expect(readFeedTab("everyone")).toBe("for-you");
    expect(readFeedTab("for-you")).toBe("for-you");
    expect(readFeedTab("following")).toBe("following");
    expect(readFeedTab("toString")).toBeNull();
  });
});

describe("frontend/tests/features/feed/weave", async () => {
  await isolate("frontend", []);
  const { countOnTop, friendsLine, sideFriends, weave } =
    await import("@/features/feed/weave");
  const member = (displayName: string): Member => ({
    avatarUrl: null,
    displayName,
    username: displayName.toLowerCase(),
  });

  const title = {
    backdropPath: null,
    id: 1,
    media: "movie" as const,
    posterPath: null,
    title: "Dune",
    year: 2024,
  };

  const friends = (id: number, count = 2): FriendsTitle => ({
    ...title,
    faces: [member("Ayşe"), member("Can")],
    friends: count,
    id,
  });

  const review = (id: string): HomeReview => ({
    author: member("Ada"),
    content: id,
    createdAt: "2026-12-30T10:00:00Z",
    id,
    likes: 1,
    rating: null,
    subject: title,
  });

  const extras = (over: Partial<FeedExtras> = {}): FeedExtras => ({
    friends: [],
    reviews: [],
    topics: { period: "week", titles: [] },
    ...over,
  });

  const FULL = extras({
    friends: [1, 2, 3, 4].map((id) => friends(id)),
    reviews: ["a", "b", "c", "d"].map(review),
    topics: { period: "today", titles: [{ ...title, people: 3 }] },
  });

  const place = (over: Partial<Parameters<typeof weave>[0]> = {}) => {
    const placed = weave({
      ended: false,
      extras: FULL,
      hasMembers: false,
      lines: true,
      posts: 40,
      ...over,
    });
    return [...placed]
      .sort(([a], [b]) => a - b)
      .flatMap(([index, inserts]) =>
        inserts.map((insert) => {
          if (insert.kind === "side") return `${index} side ${insert.section}`;
          return insert.kind === "review"
            ? `${index} review ${insert.review.id}`
            : `${index} friends ${insert.title.id}`;
        }),
      );
  };

  const lines = (placed: string[]) =>
    placed.filter((line) => !line.includes("side"));

  test("the first line stands after the fourth post, then every fifth, in turns", () => {
    expect(lines(place())).toEqual([
      "3 review a",
      "8 friends 1",
      "13 review b",
      "18 friends 2",
      "23 review c",
      "28 review d",
    ]);
  });

  test("before the end nothing is put past the last post", () => {
    expect(lines(place({ posts: 9 }))).toEqual(["3 review a", "8 friends 1"]);
    expect(lines(place({ posts: 3 }))).toEqual([]);
  });

  test("what is left follows the last post, and stands alone without posts", () => {
    expect(lines(place({ ended: true, posts: 5 }))).toEqual([
      "3 review a",
      "4 friends 1",
      "4 review b",
      "4 friends 2",
      "4 review c",
      "4 review d",
    ]);
    expect(lines(place({ ended: true, posts: 0 }))).toHaveLength(6);
    expect(
      place({ ended: true, posts: 0 }).every((line) => line.startsWith("-1 ")),
    ).toBe(true);
  });

  test("the side sections have places of their own on a narrow window", () => {
    const sides = (over: Parameters<typeof place>[0]) =>
      place({ hasMembers: true, ...over }).filter((line) =>
        line.includes("side"),
      );
    expect(sides({})).toEqual([
      "2 side members",
      "7 side topics",
      "12 side friends",
    ]);
    expect(sides({ ended: true, posts: 4 })).toEqual([
      "2 side members",
      "3 side topics",
      "3 side friends",
    ]);
    expect(sides({ posts: 5 })).toEqual(["2 side members"]);
  });

  test("Following has the side sections and no lines", () => {
    expect(place({ lines: false })).toEqual([
      "7 side topics",
      "12 side friends",
    ]);
  });

  test("friends' titles are in the lines or at the side, and none is lost", () => {
    const ids = (count: number, withLines: boolean) =>
      sideFriends(
        Array.from({ length: count }, (_, i) => friends(i + 1)),
        withLines,
      ).map(({ id }) => id);
    expect(ids(6, true)).toEqual([3, 4, 5, 6]);
    expect(ids(3, true)).toEqual([]);
    expect(ids(6, false)).toEqual([1, 2, 3, 4]);
    expect(ids(1, false)).toEqual([]);
    const three = extras({ friends: [1, 2, 3].map((id) => friends(id)) });
    expect(lines(place({ extras: three }))).toHaveLength(3);
  });

  test("nothing to show makes no rows", () => {
    expect(place({ ended: true, extras: extras(), posts: 0 })).toEqual([]);
  });

  test("friends are named, then counted", () => {
    expect(friendsLine(friends(1))).toBe("Ayşe and Can watched Dune this week");
    expect(friendsLine(friends(1, 4))).toBe(
      "Ayşe and 3 others watched Dune this week",
    );
  });

  test("posts written on top are counted, so that the rows below keep their place", () => {
    const first = ["a", "b", "c"];
    expect(countOnTop(["a", "b", "c"], first)).toBe(0);
    expect(countOnTop(["mine", "a", "b"], first)).toBe(1);
    expect(countOnTop(["mine", "b", "c"], first)).toBe(1);
    expect(countOnTop(["mine"], [])).toBe(0);
    expect(countOnTop(["x", "y"], first)).toBe(0);
  });
});

describe("frontend/tests/features/hold", async () => {
  await isolate("frontend", []);
  const { readHoldTitle, toHoldThing } =
    await import("@/design/primitives/hold");
  const {
    holdOwner,
    listLabel,
    watchlistChange,
    watchlistHint,
    watchlistRefusal,
  } = await import("@guffin/shared/features/hold/model");
  const { listFormKey, saveThenRelease } =
    await import("@guffin/shared/features/lists/model");
  const FILM = {
    id: 603,
    kind: "movie",
    posterPath: "/matrix.jpg",
    title: "The Matrix",
  } as const;

  const FACTS: HoldFacts = {
    done: false,
    hasAired: true,
    log: null,
    releaseDate: "1999-03-31",
    watchlist: false,
  };

  const things = (kind: "movie" | "series", count: number): DockHoldThing[] =>
    Array.from({ length: count }, (_, index) =>
      toHoldThing({ ...FILM, id: index + 1, kind }),
    );

  describe("a held title", () => {
    it("comes back as it was picked up", () => {
      const thing = toHoldThing(FILM);
      expect(thing.key).toBe("movie:603");
      expect(readHoldTitle(thing)).toEqual(FILM);
      const show = { ...FILM, kind: "series", posterPath: null } as const;
      expect(readHoldTitle(toHoldThing(show))).toEqual(show);
    });

    it("is nothing when it is not a film or series", () => {
      const thing = toHoldThing(FILM);
      expect(readHoldTitle({ ...thing, kind: "person" })).toBeNull();
      expect(readHoldTitle({ ...thing, data: { id: 1.5 } })).toBeNull();
      expect(readHoldTitle({ ...thing, data: undefined })).toBeNull();
    });
  });

  describe("the watchlist action", () => {
    it("refuses what is already watched or started", () => {
      const done = { ...FACTS, done: true };
      expect(watchlistRefusal("movie", done)).toBe(
        "You've already watched this",
      );
      expect(watchlistRefusal("series", done)).toBe(
        "You've already started this",
      );
      expect(watchlistRefusal("movie", FACTS)).toBeNull();
      expect(watchlistRefusal("series", null)).toBeNull();
    });

    it("says whether it adds or takes off", () => {
      const add = "Let go to add it to your watchlist";
      expect(watchlistHint(null)).toBe(add);
      expect(watchlistHint(FACTS)).toBe(add);
      expect(watchlistHint({ ...FACTS, watchlist: true })).toBe(
        "Let go to take it off",
      );
    });
  });

  describe("a drop on the watchlist", () => {
    it("offers undo only when it is known what changed", () => {
      expect(watchlistChange(null)).toEqual({ canUndo: false, isListed: true });
      expect(watchlistChange(FACTS)).toEqual({ canUndo: true, isListed: true });
      expect(watchlistChange({ ...FACTS, watchlist: true })).toEqual({
        canUndo: true,
        isListed: false,
      });
    });
  });

  describe("whose hand it is", () => {
    it("is not known while the session cannot be read", () => {
      const auth = { error: null, isReady: true, user: null };
      expect(holdOwner({ ...auth, isReady: false })).toBeUndefined();
      expect(holdOwner({ ...auth, error: new Error("503") })).toBeUndefined();
      expect(holdOwner(auth)).toBeNull();
      expect(holdOwner({ ...auth, user: { id: "a" } })).toBe("a");
    });
  });

  describe("a list from the hand", () => {
    it("has a draft of its own for each kind and set of titles", () => {
      const keyOf = (kind: "movie" | "series", ids: number[]) =>
        listFormKey({
          kind,
          titles: ids.map((id) => ({ id, posterPath: null, title: "" })),
          username: "me",
        });
      expect(keyOf("movie", [1, 2])).toBe(keyOf("movie", [1, 2]));
      expect(keyOf("movie", [1, 2])).not.toBe(keyOf("movie", [1, 2, 3]));
      expect(keyOf("movie", [1, 2])).not.toBe(keyOf("series", [1, 2]));
    });

    it("names its kind only when the hand is mixed", () => {
      expect(listLabel(things("movie", 3), false)).toBe("List of 3");
      expect(listLabel(things("movie", 3), true)).toBe("3 films");
      expect(listLabel(things("series", 2), true)).toBe("2 series");
    });

    it("keeps the hand when the list is not saved", async () => {
      const release = vi.fn();
      expect(await saveThenRelease(async () => null, release)).toBeNull();
      expect(release).not.toHaveBeenCalled();
      const saved = { slug: "heist-night" };
      expect(await saveThenRelease(async () => saved, release)).toBe(saved);
      expect(release).toHaveBeenCalledTimes(1);
    });
  });
});

describe("frontend/tests/features/letterboxd", async () => {
  await isolate("frontend", []);
  const { deflateRawSync } = await import("node:zlib");
  const { parseCsv, readCsvRecords, toCsv } =
    await import("@guffin/shared/features/letterboxd/csv");
  const { importFilms, NOTHING_IMPORTED } =
    await import("@/features/letterboxd/import");
  const {
    collectFilms,
    EMPTY_COUNTS,
    fitReview,
    IMPORT_BATCH,
    letterboxdFileOf,
    plainReview,
  } = await import("@guffin/shared/features/letterboxd/model");
  const { RATE_LIMITED } = await import("@guffin/shared/lib/result");
  const { REVIEW_MAX_LENGTH } =
    await import("@guffin/shared/features/reviews/model");
  const { isZip, readZipText } = await import("@/features/letterboxd/zip");
  function zip(entries: Record<string, string>): Uint8Array {
    const locals: Buffer[] = [];
    const directory: Buffer[] = [];
    let offset = 0;
    for (const [name, text] of Object.entries(entries)) {
      const nameBytes = Buffer.from(name);
      const data = deflateRawSync(Buffer.from(text));
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(8, 8);
      local.writeUInt32LE(data.length, 18);
      local.writeUInt32LE(text.length, 22);
      local.writeUInt16LE(nameBytes.length, 26);
      const central = Buffer.alloc(46);
      central.writeUInt32LE(0x02014b50, 0);
      central.writeUInt16LE(8, 10);
      central.writeUInt32LE(data.length, 20);
      central.writeUInt32LE(text.length, 24);
      central.writeUInt16LE(nameBytes.length, 28);
      central.writeUInt32LE(offset, 42);
      locals.push(local, nameBytes, data);
      directory.push(central, nameBytes);
      offset += local.length + nameBytes.length + data.length;
    }
    const size = directory.reduce((sum, part) => sum + part.length, 0);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(Object.keys(entries).length, 8);
    end.writeUInt16LE(Object.keys(entries).length, 10);
    end.writeUInt32LE(size, 12);
    end.writeUInt32LE(offset, 16);
    return new Uint8Array(Buffer.concat([...locals, ...directory, end]));
  }

  const files = (entries: Partial<Record<LetterboxdFile, string>>) =>
    new Map(Object.entries(entries)) as Map<LetterboxdFile, string>;

  describe("csv", () => {
    test("reads quoted fields, doubled quotes and line breaks", () => {
      expect(parseCsv('\uFEFFa,"b,c","d""e"\r\n"x\ny",\n\n')).toEqual([
        ["a", "b,c", 'd"e'],
        ["x\ny", ""],
      ]);
    });

    test("writes what it reads", () => {
      const rows = [
        ["Title", "Review"],
        ["Crouching Tiger, Hidden Dragon", 'a "b"\nc'],
      ];
      expect(parseCsv(toCsv(rows))).toEqual(rows);
    });

    test("keys records by the header", () => {
      expect(readCsvRecords("Name,Year\nAlien,1979\n")).toEqual([
        { Name: "Alien", Year: "1979" },
      ]);
    });
  });

  describe("letterboxd export", () => {
    test("knows which files to read", () => {
      expect(letterboxdFileOf("diary.csv")).toBe("diary");
      expect(letterboxdFileOf("letterboxd-me/likes/films.csv")).toBe("likes");
      expect(letterboxdFileOf("films.csv")).toBe("likes");
      expect(letterboxdFileOf("deleted/diary.csv")).toBeNull();
      expect(letterboxdFileOf("lists/favourites.csv")).toBeNull();
      expect(letterboxdFileOf("profile.csv")).toBeNull();
    });

    test("unzips the files it wants", async () => {
      const bytes = zip({
        "letterboxd-me/watched.csv": "Date,Name,Year\n2020-05-01,Alien,1979\n",
        "letterboxd-me/deleted/watched.csv": "Date,Name,Year\n",
      });
      expect(isZip(bytes)).toBe(true);
      const texts = await readZipText(bytes, (name) =>
        Boolean(letterboxdFileOf(name)),
      );
      expect([...texts.entries()]).toEqual([
        [
          "letterboxd-me/watched.csv",
          "Date,Name,Year\n2020-05-01,Alien,1979\n",
        ],
      ]);
    });

    test("turns review markup into text", () => {
      expect(
        plainReview("Still <i>holds</i> up &amp; &#8220;wow&#8221;<br />again"),
      ).toBe("Still holds up & \u201cwow\u201d\nagain");
    });

    test("cuts a long review at a word", () => {
      const review = fitReview("word ".repeat(REVIEW_MAX_LENGTH));
      expect(review.length).toBeLessThanOrEqual(REVIEW_MAX_LENGTH);
      expect(review.endsWith("word…")).toBe(true);
    });

    test("gathers one film from every file", () => {
      const [matrix, inception] = collectFilms(
        files({
          diary:
            "Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n" +
            "2023-01-03,The Matrix,1999,x,4.5,Yes,,2023-01-02\n" +
            "2020-05-02,The Matrix,1999,x,4,,,2020-05-01\n",
          likes: "Date,Name,Year\n2020-06-01,The Matrix,1999\n",
          ratings:
            "Date,Name,Year,Letterboxd URI,Rating\n2023-01-03,The Matrix,1999,x,5\n",
          reviews:
            "Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date\n" +
            "2023-01-03,The Matrix,1999,x,4.5,Yes,Still great,,2023-01-02\n",
          watched: "Date,Name,Year\n2020-05-01,The Matrix,1999\n",
          watchlist: "Date,Name,Year\n2021-03-03,Inception,2010\n",
        }),
      );
      expect(matrix).toEqual({
        diary: [
          { rewatch: false, watchedOn: "2020-05-01" },
          { rewatch: true, watchedOn: "2023-01-02" },
        ],
        liked: true,
        loggedOn: "2020-05-01",
        name: "The Matrix",
        rating: 5,
        review: "Still great",
        reviewedOn: "2023-01-02",
        watched: true,
        watchlist: false,
        year: 1999,
      });
      expect(inception).toMatchObject({
        name: "Inception",
        watched: false,
        watchlist: true,
        year: 2010,
      });
    });
  });

  describe("importing", () => {
    const film = (name: string): LetterboxdFilm => ({
      diary: [],
      liked: false,
      loggedOn: null,
      name,
      rating: null,
      review: "",
      reviewedOn: null,
      watched: true,
      watchlist: false,
      year: null,
    });
    const films = Array.from({ length: IMPORT_BATCH * 2 + 1 }, (_, index) =>
      film(`Film ${index}`),
    );
    const sent = (batch: readonly LetterboxdFilm[]) => ({
      counts: { ...EMPTY_COUNTS, watched: batch.length },
      missing: [batch[0]!.name],
      success: true as const,
    });
    const run = (options: Partial<Parameters<typeof importFilms>[2]>) =>
      importFilms(films, NOTHING_IMPORTED, {
        onProgress: () => {},
        send: async (batch) => sent(batch),
        signal: new AbortController().signal,
        wait: async () => {},
        ...options,
      });

    test("sends every film and adds up what came back", async () => {
      const steps: number[] = [];
      const result = await run({ onProgress: ({ done }) => steps.push(done) });
      expect(steps).toEqual([25, 50, 51]);
      expect(result.counts.watched).toBe(51);
      expect(result.missing).toEqual(["Film 0", "Film 25", "Film 50"]);
    });

    test("counts the batch on its way when it is cancelled, then stops", async () => {
      const controller = new AbortController();
      let calls = 0;
      const result = await run({
        send: async (batch) => {
          calls += 1;
          controller.abort();
          return sent(batch);
        },
        signal: controller.signal,
      });
      expect(calls).toBe(1);
      expect(result.done).toBe(IMPORT_BATCH);
    });

    test("goes on from the last finished batch", async () => {
      let last = NOTHING_IMPORTED;
      const onProgress = (progress: ImportProgress) => {
        last = progress;
      };
      await expect(
        run({
          onProgress,
          send: async (batch) =>
            batch[0]!.name === "Film 25"
              ? { error: "Down", success: false }
              : sent(batch),
        }),
      ).rejects.toThrow("Down");
      expect(last.done).toBe(25);

      const names: string[] = [];
      const result = await importFilms(films, last, {
        onProgress,
        send: async (batch) => {
          names.push(...batch.map(({ name }) => name));
          return sent(batch);
        },
        signal: new AbortController().signal,
        wait: async () => {},
      });
      expect(names[0]).toBe("Film 25");
      expect(result.counts.watched).toBe(51);
    });

    test("waits out the rate limit, but not for ever", async () => {
      let calls = 0;
      let waits = 0;
      await expect(
        run({
          send: async () => {
            calls += 1;
            return { error: RATE_LIMITED, success: false };
          },
          wait: async () => {
            waits += 1;
          },
        }),
      ).rejects.toThrow(RATE_LIMITED);
      expect([calls, waits]).toEqual([4, 3]);
    });
  });
});

describe("frontend/tests/features/lists/picker-find", async () => {
  await isolate("frontend", []);
  const { findLists } = await import("@/features/lists/picker/find");
  const list = (id: string, title: string) => ({
    id,
    title,
    itemsCount: 4,
    isPrivate: false,
    posterPath: null,
  });

  const lists = [
    list("a", "Westerns"),
    list("b", "Best endings"),
    list("c", "Şehir filmleri"),
  ];
  const ids = (query: string) => findLists(lists, query).map((item) => item.id);

  describe("findLists", () => {
    it("keeps the order it was given while nothing is typed", () => {
      expect(ids("")).toEqual(["a", "b", "c"]);
    });

    it("finds a title without its accents, word by word", () => {
      expect(ids("sehir film")).toEqual(["c"]);
      expect(ids("nothing")).toEqual([]);
    });
  });
});

describe("frontend/tests/features/notifications", async () => {
  const said = now(() => ({
    toasts: [] as { title: unknown; undo?: () => void }[],
  }));
  await isolate("frontend", [
    [
      "@omerdlw/ui-sdk",
      () => ({
        toast: Object.assign(
          (title: unknown, options?: { action?: { onClick: () => void } }) =>
            said.toasts.push({ title, undo: options?.action?.onClick }),
          { dismiss: () => {} },
        ),
      }),
    ],
  ]);
  const { likedPost } = await import("@/features/notifications/model");
  const {
    changes,
    countWithChanges,
    hold,
    make,
    settle,
    UNDO_MS,
    withChanges,
  } = await import("@/features/notifications/changes");

  const item = (id: string, read = false): NotificationItem => ({
    actor: null,
    created_at: "2026-12-28T10:00:00+00:00",
    id,
    payload: null,
    read,
    type: "RELEASE",
  });
  const items = [item("a"), item("b"), item("c", true)];
  const shown = () => withChanges(items, changes.getSnapshot());

  const deleting = (id: string, save = vi.fn(async () => {})) => ({
    counts: (unread: number) => unread - 1,
    failure: "Couldn't delete",
    save,
    shows: (one: NotificationItem) => (one.id === id ? null : one),
  });

  beforeEach(() => {
    vi.useFakeTimers();
    said.toasts.length = 0;
  });
  afterEach(async () => {
    await settle();
    changes.publish([]);
    vi.useRealTimers();
  });

  test("a deletion is seen at once and saved only when it was not undone", async () => {
    const change = deleting("a");
    hold(change, "Notification deleted");
    expect(shown().map(({ id }) => id)).toEqual(["b", "c"]);
    expect(countWithChanges(2)).toBe(1);
    await vi.advanceTimersByTimeAsync(UNDO_MS - 1);
    expect(change.save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(change.save).toHaveBeenCalledOnce();
    expect(countWithChanges(1)).toBe(1);
    expect(shown()).toHaveLength(2);
  });

  test("undo puts it back where it was, and nothing is sent", async () => {
    const change = deleting("b");
    hold(change, "Notification deleted");
    said.toasts[0]?.undo?.();
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(change.save).not.toHaveBeenCalled();
    expect(shown()).toEqual(items);
  });

  test("the next one saves the one before it, whose undo then does nothing", async () => {
    const [first, second] = [deleting("a"), deleting("b")];
    hold(first, "Notification deleted");
    hold(second, "Notification deleted");
    await vi.advanceTimersByTimeAsync(0);
    expect(first.save).toHaveBeenCalledOnce();
    said.toasts[0]?.undo?.();
    expect(shown().map(({ id }) => id)).toEqual(["c"]);
  });

  test("what can't be saved comes back and says so", async () => {
    hold(
      deleting(
        "a",
        vi.fn(async () => {
          throw new Error("down");
        }),
      ),
      "Notification deleted",
    );
    await settle();
    expect(shown()).toEqual(items);
    expect(said.toasts).toHaveLength(2);
  });

  test("a change made for good is saved straight away", async () => {
    const change = deleting("a");
    await make(change);
    expect(change.save).toHaveBeenCalledOnce();
    expect(said.toasts).toHaveLength(0);
  });

  test("a like by three names one and counts two others", () => {
    expect(likedPost({ count: 3 })).toBe("and 2 others liked your post");
    expect(likedPost({ count: 2 })).toBe("and 1 other liked your post");
    expect(likedPost({ count: 1 })).toBe("Liked your post");
    expect(likedPost(null)).toBe("Liked your post");
  });
});

describe("frontend/tests/features/person/page-model", async () => {
  await isolate("frontend", []);
  const { careerBars, openingOf } =
    await import("@/features/person/page.model");
  describe("the opening of a biography", () => {
    test("is its first paragraph, and the rest unfolds", () => {
      expect(openingOf("One is here.\n\nTwo is here.\n\n\nThree.")).toEqual({
        lead: "One is here.",
        rest: ["Two is here.", "Three."],
      });
    });

    test("ends at a sentence when the paragraph is long", () => {
      const sentence = `${"word ".repeat(39)}end.`;
      const { lead, rest } = openingOf(Array(6).fill(sentence).join(" "))!;
      expect(lead.endsWith("end.")).toBe(true);
      expect(lead.length).toBeLessThanOrEqual(520);
      expect([lead, ...rest].join(" ")).toBe(Array(6).fill(sentence).join(" "));
    });

    test("does not take a title or an initial for the end of a sentence", () => {
      const start = `${"word ".repeat(80)}with Samuel L. Jackson and Dr. Dre.`;
      const { lead } = openingOf(`${start} ${"More ".repeat(60)}`)!;
      expect(lead).toBe(start);
    });

    test("is nothing without a biography", () => {
      expect(openingOf("  \n\n ")).toBeNull();
      expect(openingOf(null)).toBeNull();
    });
  });

  describe("the bars of a career", () => {
    const work = (key: string, impact: number, figure = 20) => ({
      figure,
      work: { impact, key },
    });

    test("are never too low to see", () => {
      const heights = careerBars([
        work("a", 0),
        work("b", 100),
        work("c", 25),
      ]).map(({ height }) => height);
      expect(heights[0]).toBeGreaterThan(0.1);
      expect(heights[1]).toBe(1);
      expect(heights[2]).toBeCloseTo(0.5);
    });

    test("say an age where ten years begin, and never two side by side", () => {
      const marks = (figures: number[]) =>
        careerBars(figures.map((figure, at) => work(`${at}`, 1, figure))).map(
          ({ mark }) => mark,
        );
      expect(marks([24, 28, 31, 39, 42])).toEqual([24, null, 31, null, 42]);
      const long = marks([29, 30, 31, ...Array<number>(37).fill(35)]);
      expect(long.slice(0, 4)).toEqual([29, null, null, 35]);
    });
  });
});

describe("frontend/tests/features/posts/composer", async () => {
  await isolate("frontend", []);
  const {
    addTag,
    canSend,
    changePicture,
    emptyDraft,
    findTagQuery,
    isPosted,
    loseFiles,
    suggest,
    toPostDraft,
  } = await import("@/features/posts/composer/model");
  const film = (id: number, name = `Film ${id}`): PostTag => ({
    id,
    imagePath: null,
    kind: "movie",
    name,
  });
  const picture = (over: Partial<ComposerPicture> = {}): ComposerPicture => ({
    alt: "",
    id: "local",
    picture: { alt: "", height: 1, id: "up", url: "/media/x", width: 1 },
    preview: "blob:x",
    state: "ready",
    ...over,
  });
  const draft = (over: Partial<ComposerDraft> = {}): ComposerDraft => ({
    ...emptyDraft({ kind: "new" }),
    content: "Hello",
    ...over,
  });
  const tagged = (from: ComposerDraft, tag: PostTag) => {
    const query = findTagQuery(from.content, from.content.length);
    if (!query) throw new Error("Nothing was typed to find it by");
    return addTag(from, tag, query);
  };

  test("picking a film removes what was typed and adds one chip", () => {
    expect(tagged(draft({ content: "see @dun" }), film(1))).toMatchObject({
      content: "see ",
      tags: [{ id: 1 }],
    });
    expect(tagged(draft({ content: "see @the godfa" }), film(1))).toMatchObject(
      {
        content: "see ",
      },
    );
  });

  test("the same film twice is one chip, and a fifth tag is refused", () => {
    const tags = [1, 2, 3, 4].map((id) => film(id));
    expect(tagged(draft({ content: "@a", tags }), film(2))).toMatchObject({
      tags,
    });
    expect(tagged(draft({ content: "@a", tags }), film(5))).toEqual({
      error: "You can tag up to 4",
    });
  });

  test("an address of an email is no tag", () => {
    expect(findTagQuery("ada@dune", 8)).toBeNull();
    expect(findTagQuery("see\n@dune", 9)).toMatchObject({ query: "dune" });
  });

  test("in a sentence only a name that begins just so is offered", () => {
    const ada = {
      avatarUrl: null,
      displayName: "Ada",
      id: "1",
      username: "ada",
    };
    const tags = [film(1, "The Godfather"), film(2, "Goodfellas")];
    expect(suggest("god", [ada], tags)).toHaveLength(3);
    expect(suggest("the god", [ada], tags)).toEqual([
      { kind: "tag", tag: tags[0] },
    ]);
    expect(suggest("ada i love it", [ada], tags)).toEqual([]);
  });

  test("nothing can be sent while a picture is on its way or has failed", () => {
    const sending = picture({ picture: null, state: "sending" });
    expect(canSend(draft({ pictures: [sending] }))).toBe(false);
    expect(canSend(draft({ pictures: [picture({ state: "failed" })] }))).toBe(
      false,
    );
    expect(canSend(draft({ content: "", pictures: [picture()] }))).toBe(true);
    expect(canSend(draft({ content: " " }))).toBe(false);
    expect(canSend(draft({ content: "a".repeat(501) }))).toBe(false);
  });

  test("a picture sent again after failing leaves the rest of the draft", () => {
    const failed = draft({ pictures: [picture({ state: "failed" })] });
    const again = changePicture(failed, "local", { state: "ready" });
    expect(again).toMatchObject({ content: "Hello", key: failed.key });
    expect(canSend(again)).toBe(true);
  });

  test("sending twice sends the same post", () => {
    const written = draft({ pictures: [picture({ alt: " A cat " })] });
    expect(toPostDraft(written)).toEqual(toPostDraft(written));
    expect(toPostDraft(written).media).toEqual([{ alt: "A cat", id: "up" }]);
    expect(emptyDraft({ kind: "new" }).key).not.toBe(written.key);
  });

  test("a reply carries its parent and an edit its text", () => {
    const post = { content: "Old", id: "p", pictures: [], tags: [] } as never;
    expect(emptyDraft({ kind: "reply", to: post as Post })).toMatchObject({
      content: "",
      parentId: "p",
    });
    expect(emptyDraft({ kind: "edit", post: post as Post })).toMatchObject({
      content: "Old",
      parentId: null,
    });
  });

  test("a post that was saved before the last changes is not taken for them", () => {
    const written = draft({ pictures: [picture()], tags: [film(1)] });
    const saved = {
      content: "Hello",
      pictures: [{ id: "up" }],
      tags: [film(1)],
    } as unknown as Post;
    expect(isPosted(written, saved)).toBe(true);
    expect(isPosted({ ...written, content: "Hello you" }, saved)).toBe(false);
    expect(isPosted({ ...written, pictures: [] }, saved)).toBe(false);
    expect(isPosted({ ...written, tags: [] }, saved)).toBe(false);
  });

  test("a picture whose file is gone after a reload leaves the draft", () => {
    const ready = picture({ id: "a" });
    const sending = picture({ id: "b", picture: null, state: "sending" });
    const failed = picture({ id: "c", picture: null, state: "failed" });
    const kept = draft({ pictures: [ready, sending, failed] });
    expect(
      loseFiles(kept, (id) => id === "c").pictures.map(({ id }) => id),
    ).toEqual(["a", "c"]);
    expect(loseFiles(draft(), () => false).pictures).toEqual([]);
  });
});

describe("frontend/tests/features/posts/page", async () => {
  await isolate("frontend", []);
  const { newestOf } = await import("@/features/feed/fresh");
  const {
    answersTo,
    applyPostEvent,
    mergePosts,
    readAgain,
    refreshPosts,
    takePostEvent,
  } = await import("@/features/posts/page");
  const at = (minute: number) =>
    `2026-12-30T10:${String(minute).padStart(2, "0")}:00.000001+00:00`;

  const post = (id: string, over: Partial<Post> = {}): Post => ({
    attachment: null,
    author: { avatarUrl: null, displayName: "Ada", username: "ada" },
    authorId: "ada",
    content: id,
    createdAt: at(0),
    editedAt: null,
    id,
    isSpoiler: false,
    liked: false,
    likes: 0,
    parentId: null,
    pictures: [],
    replies: 0,
    tags: [],
    ...over,
  });
  const ids = (posts: readonly ThreadPost[]) => posts.map(({ id }) => id);
  const run = (...minutes: number[]) =>
    minutes.map((minute) => post(`p${minute}`, { createdAt: at(minute) }));
  const cursor = (minute: number) => ({ at: at(minute), id: `p${minute}` });

  test("merging keeps the first of two with one id and the order", () => {
    const shown = [post("a", { likes: 3 }), post("b")];
    const merged = mergePosts(shown, [post("a"), post("c")]);
    expect(ids(merged)).toEqual(["a", "b", "c"]);
    expect(merged[0]).toMatchObject({ likes: 3 });
  });

  test("a removed post with replies stays as gone, without leaves", () => {
    const shown = [post("a", { replies: 2 }), post("b")];
    const remove = (id: string, gaps?: boolean) =>
      applyPostEvent(
        shown,
        { post: { id, parentId: null }, type: "remove" },
        { gaps },
      );
    expect(remove("a")[0]).toEqual({
      createdAt: at(0),
      gone: true,
      id: "a",
      parentId: null,
      replies: 2,
    });
    expect(ids(remove("b"))).toEqual(["a"]);
    expect(ids(remove("a", false))).toEqual(["b"]);
  });

  test("a reply counts under its post, and no longer once it is removed", () => {
    const reply = post("r", { parentId: "a" });
    const added = applyPostEvent([post("a")], { post: reply, type: "add" });
    expect(added[0]).toMatchObject({ replies: 1 });
    const removed = applyPostEvent(added, { post: reply, type: "remove" });
    expect(removed[0]).toMatchObject({ replies: 0 });
  });

  test("a changed post is replaced wherever it is shown", () => {
    const shown = applyPostEvent([post("a"), post("b")], {
      post: { id: "b", liked: true, likes: 4 },
      type: "change",
    });
    expect(shown[0]).toMatchObject({ likes: 0 });
    expect(shown[1]).toMatchObject({ content: "b", liked: true, likes: 4 });
  });

  test("the posts of someone muted leave the page", () => {
    const shown = [post("a"), post("b", { authorId: "bob" })];
    expect(
      ids(applyPostEvent(shown, { authorId: "bob", type: "hide" })),
    ).toEqual(["a"]);
  });

  test("reading the first page again keeps the pages after it", () => {
    const shown = { items: run(9, 8, 7, 6, 5), next: cursor(5) };
    const first = {
      items: [
        ...run(10),
        post("p9", { createdAt: at(9), likes: 2 }),
        ...run(7),
      ],
      next: cursor(7),
    };
    const quiet = refreshPosts(shown, first, {
      order: "newest" as const,
      quiet: true,
    });
    expect(ids(quiet.items)).toEqual(["p9", "p7", "p6", "p5"]);
    expect(quiet.items[0]).toMatchObject({ likes: 2 });
    expect(quiet.next).toEqual(cursor(5));
    const all = refreshPosts(shown, first, {
      order: "newest" as const,
      quiet: false,
    });
    expect(ids(all.items)).toEqual(["p10", "p9", "p7", "p6", "p5"]);
  });

  test("replies read again stand from the oldest on", () => {
    const shown = { items: run(1, 2), next: null };
    const first = { items: run(1, 2, 3), next: null };
    const read = refreshPosts(shown, first, {
      order: "oldest" as const,
      quiet: false,
    });
    expect(ids(read.items)).toEqual(["p1", "p2", "p3"]);
  });

  const FEED = { order: "newest" as const, ownId: "me", quiet: true };

  test("going back to a list finds what was done to it since", () => {
    const first = { items: run(3, 2, 1), next: null };
    const how = { accepts: () => true, gaps: false, order: "newest" as const };
    let page: typeof first | ReturnType<typeof takePostEvent> = first;
    for (const event of [
      { post: post("p9", { createdAt: at(9) }), type: "add" },
      { post: { id: "p2", liked: true, likes: 1 }, type: "change" },
      { post: { id: "p1", parentId: null }, type: "remove" },
    ] as const)
      page = takePostEvent(page, event, how);
    const back = readAgain({ first, page, waiting: false }, first, FEED);
    expect(ids(back.page.items)).toEqual(["p9", "p3", "p2"]);
    expect(back.page.items[2]).toMatchObject({ liked: true, likes: 1 });
  });

  test("new posts left out of the feed are said to be waiting", () => {
    const first = { items: run(3, 2), next: null };
    const list = { first, page: first, waiting: false };
    const fresh = { items: [...run(5), ...run(3, 2)], next: null };
    const read = readAgain(list, fresh, FEED);
    expect(ids(read.page.items)).toEqual(["p3", "p2"]);
    expect(read.waiting).toBe(true);
    expect(readAgain(list, { ...first }, FEED).waiting).toBe(false);
  });

  test("one's own post is shown at once, wherever it was written", () => {
    const first = { items: run(3), next: null };
    const mine = post("mine", { authorId: "me", createdAt: at(4) });
    const read = readAgain(
      { first, page: first, waiting: false },
      { items: [mine, ...run(3)], next: null },
      FEED,
    );
    expect(ids(read.page.items)).toEqual(["mine", "p3"]);
    expect(read.waiting).toBe(false);
  });

  test("a reply of one's own stays last when older ones come after it", () => {
    const how = { accepts: () => true, order: "oldest" as const };
    const page = { items: run(1, 2), next: cursor(2) };
    const mine = post("p9", { createdAt: at(9), parentId: "p0" });
    const written = takePostEvent(page, { post: mine, type: "add" }, how);
    expect(
      ids(mergePosts(written.items, run(3, 4), { order: "oldest" as const })),
    ).toEqual(["p1", "p2", "p3", "p4", "p9"]);
  });

  const GIVEN = { order: "given" as const, ownId: "me", quiet: true };

  test("a list in a given order is not sorted by time", () => {
    expect(ids(mergePosts(run(1, 5), run(3), GIVEN))).toEqual([
      "p1",
      "p5",
      "p3",
    ]);
  });

  test("in a given order a post just written goes on top", () => {
    const page = { items: run(1, 5), next: null };
    const written = takePostEvent(
      page,
      { post: post("p9", { createdAt: at(9) }), type: "add" },
      { accepts: () => true, order: "given" },
    );
    expect(ids(written.items)).toEqual(["p9", "p1", "p5"]);
  });

  test("read again in another order, what is shown stays where it is", () => {
    const next = { queue: ["p8"], tail: null };
    const first = { items: run(1, 5), next };
    const list = {
      first,
      page: { items: run(1, 5, 3), next },
      waiting: false,
    };
    const again = {
      items: [
        post("p5", { createdAt: at(5), likes: 9 }),
        ...run(1, 7),
        post("old", { authorId: "me", createdAt: at(2) }),
        post("mine", { authorId: "me", createdAt: at(8) }),
      ],
      next: { queue: ["p6"], tail: null },
    };
    const read = readAgain(list, again, GIVEN);
    expect(ids(read.page.items)).toEqual(["mine", "p1", "p5", "p3"]);
    expect(read.page.items[2]).toMatchObject({ likes: 9 });
    expect(read.page.next).toBe(next);
    expect(read.waiting).toBe(false);
  });

  test("the newest of a ranked page is found by its time", () => {
    expect(newestOf({ items: run(1, 5, 3) })).toEqual(cursor(5));
    expect(newestOf({ items: [] })).toBeNull();
    expect(newestOf({ items: run(1, 5), newest: cursor(9) })).toEqual(
      cursor(9),
    );
  });

  test("a picture that came late does not push down what is being read", () => {
    const still = { href: "/movie/1", path: "/a.jpg", title: "Dune" };
    const next = null;
    const without = post("a", { still: null });
    const withOne = post("b", { still });
    const page = { items: [without, withOne], next };
    const again = {
      items: [post("b", { still: null }), post("a", { likes: 2, still })],
      next,
    };
    const { items } = refreshPosts(page, again, GIVEN);
    expect(items).toMatchObject([
      { id: "a", likes: 2, still: null },
      { id: "b", still },
    ]);
  });

  const branch = () =>
    post("r", {
      below: [
        post("a", { parentId: "r", replies: 1 }),
        post("b", { parentId: "a" }),
        post("c", { authorId: "bob", parentId: "r" }),
      ],
      replies: 2,
    });
  const belowOf = (posts: readonly ThreadPost[]) => posts[0]!.below ?? [];

  test("the answers to each post of a branch are found, and those of nobody", () => {
    expect(ids(answersTo(branch().below, "r"))).toEqual(["a", "c"]);
    expect(ids(answersTo(branch().below, "a"))).toEqual(["b"]);
    expect(answersTo(undefined, "a")).toEqual([]);
  });

  test("what is done to an answer under a reply is seen there", () => {
    const liked = applyPostEvent([branch()], {
      post: { id: "b", liked: true, likes: 1 },
      type: "change",
    });
    expect(belowOf(liked)[1]).toMatchObject({ liked: true, likes: 1 });
    const hidden = applyPostEvent([branch()], {
      authorId: "bob",
      type: "hide",
    });
    expect(ids(belowOf(hidden))).toEqual(["a", "b"]);
    const removed = applyPostEvent([branch()], {
      post: { id: "a", parentId: "r" },
      type: "remove",
    });
    expect(removed[0]).toMatchObject({ replies: 1 });
    expect(belowOf(removed)[0]).toMatchObject({ gone: true, id: "a" });
  });

  test("an answer just written joins its branch, once", () => {
    const event = { post: post("n", { parentId: "a" }), type: "add" } as const;
    const once = applyPostEvent([branch()], event);
    expect(ids(answersTo(belowOf(once), "a"))).toEqual(["b", "n"]);
    expect(belowOf(once)[0]).toMatchObject({ replies: 2 });
    const elsewhere = applyPostEvent([branch()], {
      post: post("n", { parentId: "z" }),
      type: "add",
    });
    expect(belowOf(elsewhere)).toHaveLength(3);
  });

  test("a deleted reply keeps the answers under it", () => {
    const removed = applyPostEvent([branch()], {
      post: { id: "r", parentId: null },
      type: "remove",
    });
    expect(removed[0]).toMatchObject({ gone: true, id: "r" });
    expect(ids(belowOf(removed))).toEqual(["a", "b", "c"]);
  });
});

describe("frontend/tests/features/search/arrange", async () => {
  await isolate("frontend", []);
  const { arrange, hrefOf, tabsOf } = await import("@/features/search/arrange");
  const title = (id: number, score: number, more = {}) => ({
    backdropPath: "/still.jpg",
    id,
    match: 1,
    originalTitle: null,
    posterPath: null,
    score,
    title: `Title ${id}`,
    year: 1999,
    ...more,
  });

  const person = (id: number, score: number) => ({
    department: null,
    id,
    knownFor: [],
    match: 1,
    name: `Person ${id}`,
    profilePath: null,
    score,
  });

  const review = (id: number, score: number) => ({
    author: { avatarUrl: null, displayName: "Ann", username: "ann" },
    excerpt: "",
    id: `review-${id}`,
    isSpoiler: false,
    likesCount: 0,
    match: 1,
    media: "movie" as const,
    posterPath: null,
    rating: null,
    score,
    title: "Title",
    tmdbId: id,
    year: 1999,
  });

  const results = (some: Partial<SearchResults>): SearchResults => ({
    lists: [],
    movies: [],
    people: [],
    reviews: [],
    series: [],
    users: [],
    ...some,
  });

  const all = (some: Partial<SearchResults>) =>
    arrange("all", results(some), 0);
  const ids = ({ entries }: ReturnType<typeof arrange>) =>
    entries.map(({ hit }) => hit.id);

  describe("the lead", () => {
    it("is the highest scored title, and is not in the list again", () => {
      const view = all({
        movies: [title(1, 1.5), title(2, 1.9)],
        series: [title(3, 1.7)],
      });
      expect(view.lead?.hit.id).toBe(2);
      expect(ids(view)).toEqual([3, 1]);
    });

    it("can stand alone", () => {
      const view = all({ movies: [title(1, 1.9)] });
      expect(view.lead?.hit.id).toBe(1);
      expect(view.entries).toEqual([]);
    });

    it.each([
      ["has no still", { backdropPath: null }],
      ["was kept from before stills were sent", { backdropPath: undefined }],
      ["only resembles the words", { match: 0.79 }],
    ])("is left out when the title %s", (_, more) => {
      const view = all({ movies: [title(1, 1.9, more), title(2, 1.5)] });
      expect(view.lead).toBeNull();
      expect(ids(view)).toEqual([1, 2]);
    });

    it("is left out when a person comes first", () => {
      const view = all({ movies: [title(1, 1.5)], people: [person(9, 1.9)] });
      expect(view.lead).toBeNull();
      expect(ids(view)).toEqual([9, 1]);
    });

    it("is not kept away by a liked review of the same title", () => {
      const view = all({
        reviews: [review(20, 1.9), review(21, 1.8)],
        series: [title(3, 1.5), title(4, 1.2)],
      });
      expect(view.lead?.hit.id).toBe(3);
      expect(ids(view)).toEqual([4, "review-20", "review-21"]);
    });

    it("belongs to the search of everything", () => {
      const found = results({ movies: [title(1, 1.9), title(2, 1.5)] });
      const view = arrange("movies", found, 0);
      expect(view.lead).toBeNull();
      expect(ids(view)).toEqual([1, 2]);
    });
  });

  describe("the list", () => {
    it("has six rows at most and one of every kind that answers", () => {
      const view = all({
        movies: [1, 2, 3, 4, 5].map((id) => title(id, 2 - id / 100)),
        reviews: [review(20, 1.0)],
        series: [6, 7, 8, 9].map((id) => title(id, 1.9 - id / 100)),
      });
      expect(view.entries).toHaveLength(6);
      expect(view.entries.at(-1)?.kind).toBe("reviews");
    });

    it("is not filled by the reviews of one film", () => {
      const view = all({
        movies: [title(1, 1.9)],
        reviews: [1, 2, 3, 4, 5].map((id) => review(id, 1.3)),
      });
      expect(view.entries).toHaveLength(2);
    });
  });

  it("knows where a hit leads", () => {
    const { lead } = all({ series: [title(3, 1.9)] });
    expect(lead && hrefOf(lead)).toMatch(/3/);
  });

  describe("the tabs", () => {
    const none = { lists: 0, people: 0, users: 0 };

    it("leave out a kind known to have nothing", () => {
      expect(
        tabsOf("all", { ...none, movies: 11, reviews: 2, series: 7 }),
      ).toEqual([
        { scope: "all" },
        { count: 11, scope: "movies" },
        { count: 7, scope: "series" },
        { count: 2, scope: "reviews" },
      ]);
    });

    it("keep the open one and those not asked yet", () => {
      const tabs = tabsOf("movies", { ...none, movies: 0 });
      expect(tabs.map(({ scope }) => scope)).toEqual<("all" | SearchType)[]>([
        "all",
        "movies",
        "series",
        "reviews",
      ]);
      expect(tabs[2]).toEqual({ count: undefined, scope: "series" });
    });
  });
});

describe("frontend/tests/features/series/seasons", async () => {
  await isolate("frontend", []);
  const { shiftFor } =
    await import("../frontend/src/features/title/series/page.model");
  describe("shiftFor", () => {
    const row = { view: 1000, width: 500 };

    it("leaves the row alone while the open card is in sight", () => {
      expect(shiftFor({ ...row, last: 0, start: 400 })).toBe(0);
    });

    it("moves the row back just enough for the last card", () => {
      expect(shiftFor({ ...row, last: 0, start: 800 })).toBe(300);
    });

    it("keeps the row where it is for the card before", () => {
      expect(shiftFor({ ...row, last: 300, start: 600 })).toBe(300);
    });

    it("comes forward for a card that would be cut off at the start", () => {
      expect(shiftFor({ ...row, last: 300, start: 200 })).toBe(200);
    });
  });
});

describe("frontend/tests/features/spotlight/sentences", async () => {
  const actions = now(() => ({
    addToListAction: vi.fn(),
    createSpotlightListAction: vi.fn(),
    getSpotlightCastAction: vi.fn(),
    saveTitleAction: vi.fn(),
    undoSpotlightAction: vi.fn(),
  }));
  const getAiredSeasonsAction = now(() => vi.fn());
  const getTitleListsAction = now(() => vi.fn());
  await isolate("frontend", [
    ["@/features/spotlight/actions", () => actions],
    ["@/features/log/series/actions", () => ({ getAiredSeasonsAction })],
    [
      "@/features/log/series/state",
      () => ({
        SERIES_LOG_CHANGE: "series-log:change",
      }),
    ],
    ["@/features/lists/actions", () => ({ getTitleListsAction })],
  ]);
  const { globalEvents } = await import("@omerdlw/core/events");
  const LIST = "0b0f3f39-6d0e-4a51-9d0e-0e6f0f0c1a11";
  const RUN = "7f0f3f39-6d0e-4a51-9d0e-0e6f0f0c1a22";

  const { createSpotlightSentences } =
    await import("@/features/spotlight/sentences");
  const { findAnything, findForList, findTitles, titleValue } =
    await import("@/features/spotlight/lookups");
  const { REVIEW_EVENTS } =
    await import("@guffin/shared/features/reviews/model");

  const film = titleValue("movie", {
    id: 313369,
    posterPath: "/la.jpg",
    title: "La La Land",
    year: 2016,
  });
  const series = titleValue("series", {
    id: 1399,
    posterPath: null,
    title: "Game of Thrones",
    year: 2011,
  });
  const collection = (id: number, films: number[]): SentenceValue => ({
    data: { films },
    key: `collection:${id}`,
    kind: "collection",
    label: `Collection ${id}`,
  });
  const one = (key: string, label = key) => [{ key, label }];

  const navigate = vi.fn(async () => true);
  const refresh = vi.fn();
  const make = (username: string | null = "ada") => {
    const sentences = createSpotlightSentences({
      navigate,
      refresh,
      render: () => null,
      username,
    });
    return (id: string) => sentences.find((sentence) => sentence.id === id)!;
  };
  const signal = new AbortController().signal;
  const options = async (
    id: string,
    blank: string,
    values: Record<string, SentenceValue[]>,
    username?: string | null,
  ) => {
    const found = make(username)(id).blanks[blank];
    if (found.type !== "choice") throw new Error("not a choice");
    return found.options({ signal, values });
  };

  const hit = (id: number, title: string, match = 1) => ({
    id,
    match,
    posterPath: null,
    score: 1,
    title,
    year: 2000,
  });
  const asked: string[] = [];
  const answers: {
    collections: unknown;
    movies: unknown[];
    series: unknown[];
  } = { collections: [], movies: [], series: [] };

  beforeEach(() => {
    vi.clearAllMocks();
    asked.length = 0;
    Object.assign(answers, { collections: [], movies: [], series: [] });
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      if (url.startsWith("/api/spotlight/collections"))
        return answers.collections === null
          ? new Response("", { status: 503 })
          : Response.json({ collections: answers.collections });
      const kinds = new URL(url, "http://x").searchParams.get("kinds")!;
      return Response.json({
        data: Object.fromEntries(
          kinds
            .split(",")
            .map((kind) => [
              kind,
              { hits: kind === "movies" ? answers.movies : answers.series },
            ]),
        ),
      });
    });
  });

  describe("the sentences", () => {
    test("are the ones in the spec", () => {
      const texts = createSpotlightSentences({
        navigate,
        refresh,
        render: () => null,
        username: null,
      }).map(({ text }) => text);
      expect(texts).toEqual([
        "Mark {title} watched on {day} {rating} {like}",
        "Mark {title} watched through {season} on {day} {rating} {like}",
        "Rate {title} {stars}",
        "Like {title}",
        "Add {title} to your watchlist",
        "Add {title} to {list}",
        "Make a {privacy} list called {name} with {titles}",
        "Show the cast of {title}",
        "Go to {place}",
      ]);
    });

    test("only looking and going work without an account", () => {
      const get = make(null);
      expect(get("cast").needsAccount).toBeFalsy();
      expect(get("go").needsAccount).toBeFalsy();
      for (const id of [
        "watch-movie",
        "rate",
        "like",
        "add-to-list",
        "new-list",
      ])
        expect(get(id).needsAccount).toBe(true);
    });

    test("a title says what it is", () => {
      expect(film).toMatchObject({
        detail: "2016 · Film",
        key: "movie:313369",
        kind: "movie",
      });
    });
  });

  describe("saving", () => {
    const log = { library: {} };
    const saved = (over = {}) => ({
      canUndo: true,
      changed: ["watched"],
      implied: [],
      log,
      success: true,
      ...over,
    });

    test("what is left empty is not sent", async () => {
      actions.saveTitleAction.mockResolvedValue(saved());
      await make()("watch-movie").run({
        id: RUN,
        values: { day: one("2026-12-22"), title: [film] },
      });
      expect(actions.saveTitleAction).toHaveBeenCalledWith(
        RUN,
        "movie",
        313369,
        {
          day: "2026-12-22",
        },
      );
    });

    test("no date is sent as no date", async () => {
      actions.saveTitleAction.mockResolvedValue(saved());
      await make()("watch-series").run({
        id: RUN,
        values: {
          day: one("none"),
          like: one("on"),
          rating: one("5"),
          season: one("3"),
          title: [series],
        },
      });
      expect(actions.saveTitleAction).toHaveBeenCalledWith(
        RUN,
        "series",
        1399,
        {
          day: null,
          liked: true,
          rating: 5,
          season: 3,
        },
      );
    });

    test("pages hear about it, and about the undo", async () => {
      const heard: unknown[] = [];
      const stops = [REVIEW_EVENTS.CHANGE, "series-log:change"].map((name) =>
        globalEvents.subscribe(
          name,
          (change: unknown) => void heard.push(change),
        ),
      );
      actions.saveTitleAction.mockResolvedValue(saved());
      actions.undoSpotlightAction.mockResolvedValue({
        log,
        outcome: "undone",
        success: true,
      });
      const outcome = await make()("like").run({
        id: RUN,
        values: { title: [film] },
      });
      if (outcome.status !== "done") throw new Error("not done");
      expect(await make()("like").undo!(outcome.undo)).toEqual({
        status: "undone",
      });
      await make()("like").run({ id: RUN, values: { title: [series] } });
      expect(heard).toEqual([
        { log, reason: "save", tmdbId: 313369 },
        { log, reason: "save", tmdbId: 313369 },
        { log, seriesId: 1399 },
      ]);
      stops.forEach((stop) => stop());
    });

    test("nothing changed means nothing to undo", async () => {
      actions.saveTitleAction.mockResolvedValue(
        saved({ canUndo: false, changed: [] }),
      );
      const outcome = await make()("like").run({
        id: RUN,
        values: { title: [film] },
      });
      expect(outcome).not.toHaveProperty("undo");
    });

    test("a failure keeps its reason, and undo says what changed since", async () => {
      actions.saveTitleAction.mockResolvedValue({
        error: "No",
        success: false,
      });
      expect(
        await make()("rate").run({
          id: RUN,
          values: { stars: one("4.5"), title: [film] },
        }),
      ).toEqual({ reason: "No", status: "failed" });
      actions.undoSpotlightAction.mockResolvedValue({
        log,
        outcome: "changed",
        success: true,
      });
      expect(
        await make()("rate").undo!({ id: RUN, target: null }),
      ).toMatchObject({ status: "changed" });
    });
  });

  describe("blanks", () => {
    test("seasons are the ones that aired in the chosen series", async () => {
      getAiredSeasonsAction.mockResolvedValue({
        seasons: [
          { episodes: [], name: "Specials", season: 0, still: null },
          { episodes: [], name: "Season 1", season: 1, still: null },
          { episodes: [], name: "The end", season: 2, still: null },
        ],
        success: true,
      });
      expect(
        await options("watch-series", "season", { title: [series] }),
      ).toEqual([
        { key: "1", label: "Season 1" },
        { detail: "The end", key: "2", label: "Season 2" },
      ]);
      expect(getAiredSeasonsAction).toHaveBeenCalledWith(1399);
    });

    test("lists are the ones of the title's kind", async () => {
      getTitleListsAction.mockResolvedValue({
        lists: [
          { id: LIST, isPrivate: true, itemsCount: 2, title: "Epics" },
          { id: RUN, isPrivate: false, itemsCount: 1, title: "Others" },
        ],
        memberships: [RUN],
        success: true,
      });
      const found = await options("add-to-list", "list", { title: [series] });
      expect(getTitleListsAction).toHaveBeenCalledWith("series", 1399);
      expect(found).toMatchObject([
        { detail: "2 series", key: LIST, label: "Epics" },
        { detail: "Already in it", key: RUN },
      ]);
    });

    test("signed out, a list can be left for after signing in", async () => {
      const [later] = await options(
        "add-to-list",
        "list",
        { title: [film] },
        null,
      );
      const values = { list: [later], title: [film] };
      expect(make(null)("add-to-list").check!(values)).toBeNull();
      expect(make()("add-to-list").check!(values)).toBe(
        "Choose one of your lists",
      );
    });

    test("a film sentence looks for films only", async () => {
      answers.movies = [hit(1, "Fargo")];
      const { title } = make()("watch-movie").blanks;
      if (title.type !== "search") throw new Error("not a search");
      expect(await title.find("fargo", { signal, values: {} })).toMatchObject([
        { key: "movie:1" },
      ]);
      expect(asked[0]).toContain("kinds=movies&");
    });

    test("films and series are ranked together", async () => {
      answers.movies = [hit(1, "Fargo", 0.8)];
      answers.series = [hit(2, "Fargo", 1)];
      const found = await findTitles("fargo", signal);
      expect(found.map(({ key }) => key)).toEqual(["series:2", "movie:1"]);
    });
  });

  describe("a new list", () => {
    test("the first title decides films or series", async () => {
      answers.movies = [hit(1, "Fargo")];
      answers.series = [hit(2, "Fargo")];
      answers.collections = [
        {
          films: [{ id: 1 }, { id: 3 }],
          id: 9,
          name: "Fargo Collection",
          posterPath: null,
        },
      ];
      const keys = async (first?: SentenceValue) =>
        (await findForList("fargo", signal, first)).map(({ key }) => key);
      expect(await keys()).toEqual(["collection:9", "movie:1", "series:2"]);
      expect(await keys(film)).toEqual(["collection:9", "movie:1"]);
      expect(await keys(collection(4, [5, 6]))).toEqual([
        "collection:9",
        "movie:1",
      ]);
      asked.length = 0;
      expect(await keys(series)).toEqual(["series:2"]);
      expect(asked).toHaveLength(1);
    });

    test("collections that cannot be searched do not hide titles", async () => {
      answers.collections = null;
      answers.movies = [hit(1, "Fargo")];
      expect(await findForList("fargo", signal, undefined)).toHaveLength(1);
    });

    test("a film in two collections is added once", async () => {
      actions.createSpotlightListAction.mockResolvedValue({
        count: 3,
        slug: "both",
        success: true,
      });
      const titles = [collection(1, [603, 604]), collection(2, [604, 671])];
      const outcome = await make()("new-list").run({
        id: RUN,
        values: { name: one("Both"), privacy: one("private"), titles },
      });
      expect(actions.createSpotlightListAction).toHaveBeenCalledWith(
        RUN,
        { isPrivate: true, kind: "movie", title: "Both" },
        [603, 604, 671],
      );
      expect(outcome).toMatchObject({
        result: { count: 3, href: "/account/ada/lists/both" },
        undo: { id: RUN, target: null },
      });
      expect(refresh).toHaveBeenCalled();
    });

    test("more than 50 or both kinds are refused before saving", () => {
      const check = (titles: SentenceValue[]) =>
        make()("new-list").check!({ titles });
      const many = Array.from({ length: 51 }, (_, index) => index + 1);
      expect(check([collection(1, many)])).toContain("up to 50");
      expect(check([collection(1, many.slice(1))])).toBeNull();
      expect(check([film, series])).toContain("not both");
    });
  });

  describe("going somewhere", () => {
    const go = (key: string, username: string | null = "ada") =>
      make(username)("go").run({
        id: RUN,
        values: { place: one(key) },
      });

    test("leads to pages and titles, and leaves no entry", async () => {
      expect(await go("place:diary")).toEqual({ status: "left" });
      await go("place:settings");
      await go("place:home", null);
      await go("place:discover", null);
      await go("movie:313369", null);
      expect(navigate.mock.calls.map(([href]: unknown[]) => href)).toEqual([
        "/account/ada/diary",
        "/account/ada/edit",
        "/",
        "/discover",
        "/movie/313369",
      ]);
    });

    test("own pages need an account", async () => {
      expect(await go("place:diary", null)).toMatchObject({ status: "failed" });
      const signedOut = await findAnything("", signal, null);
      expect(signedOut.map(({ key }) => key)).toEqual([
        "place:home",
        "place:discover",
      ]);
      expect(await findAnything("", signal, "ada")).toHaveLength(7);
    });

    test("a page's name comes first, half a name after the best title", async () => {
      answers.movies = [hit(1, "Diary"), hit(2, "Diary of a Wimpy Kid")];
      const keys = async (query: string) =>
        (await findAnything(query, signal, "ada")).map(({ key }) => key);
      expect(await keys("my diary")).toEqual([
        "place:diary",
        "movie:1",
        "movie:2",
      ]);
      expect(await keys("dia")).toEqual(["movie:1", "place:diary", "movie:2"]);
    });
  });
});

describe("frontend/tests/features/spotlight/shrink-hold", async () => {
  await isolate("frontend", []);
  const { createShrinkHold, EMPTY_SHRINK_MS, SHRINK_MS } =
    await import("@/features/spotlight/shrink-hold");
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("grows at once and stays up while suggestions empty and fill again", () => {
    const keep = vi.fn();
    const hold = createShrinkHold(keep);
    hold.measure(400, false);
    expect(keep).toHaveBeenLastCalledWith(400);
    hold.measure(80, true);
    vi.advanceTimersByTime(EMPTY_SHRINK_MS - 1);
    hold.measure(400, false);
    vi.advanceTimersByTime(EMPTY_SHRINK_MS * 2);
    expect(keep).toHaveBeenCalledTimes(1);
  });

  it("shrinks once the height has stayed down", () => {
    const keep = vi.fn();
    const hold = createShrinkHold(keep);
    hold.measure(400, false);
    hold.measure(80, true);
    vi.advanceTimersByTime(EMPTY_SHRINK_MS);
    expect(keep).toHaveBeenLastCalledWith(80);
  });

  it("waits again when more is typed", () => {
    const keep = vi.fn();
    const hold = createShrinkHold(keep);
    hold.measure(400, false);
    hold.measure(80, true);
    vi.advanceTimersByTime(EMPTY_SHRINK_MS - 1);
    hold.wait();
    vi.advanceTimersByTime(EMPTY_SHRINK_MS - 1);
    expect(keep).toHaveBeenCalledTimes(1);
  });

  it("shrinks soon once there is an answer", () => {
    const keep = vi.fn();
    const hold = createShrinkHold(keep);
    hold.measure(400, false);
    hold.measure(80, true);
    hold.measure(300, false);
    vi.advanceTimersByTime(SHRINK_MS);
    expect(keep).toHaveBeenLastCalledWith(300);
  });
});

describe("frontend/tests/features/spotlight/surface", async () => {
  await isolate("frontend", []);
  const { spotlightSurface } =
    await import("@/features/spotlight/spotlight.surface");
  test("it leaves nothing on the dock's edge when it closes", () => {
    expect(spotlightSurface({}).resident ?? null).toBeNull();
  });
});

describe("frontend/tests/lib/errors", async () => {
  await isolate("frontend", []);
  const { found, isMissing, notFound, orMissing } =
    await import("@/lib/errors");
  const overTheWire = async <T>(page: Promise<T>): Promise<T> =>
    JSON.parse(JSON.stringify(await page)) as T;

  describe("a page that does not exist", () => {
    test("is still a 404 after it was sent to the browser", async () => {
      const sent = await overTheWire(orMissing(Promise.reject(notFound())));
      let thrown: unknown;
      try {
        found(sent);
      } catch (error) {
        thrown = error;
      }
      expect(isMissing(thrown)).toBe(true);
    });

    test("does not hide other failures", async () => {
      const failure = new Error("Backend answered 500");
      await expect(orMissing(Promise.reject(failure))).rejects.toBe(failure);
    });

    test("leaves a page that exists alone", async () => {
      const page = { title: "One" };
      expect(found(await orMissing(Promise.resolve(page)))).toBe(page);
      expect(found(await orMissing(Promise.resolve(null)))).toBeNull();
    });
  });
});

describe("frontend/tests/lib/held-palette", async () => {
  await isolate("frontend", []);
  const { keepPick } = await import("@/lib/held-palette");
  const pick = (source: string, page: string) =>
    ({ page, source }) as Parameters<typeof keepPick>[0] & object;

  test("a page read again does not change the colour it is lit in", () => {
    const first = pick("cover.jpg", "red");
    const again = pick("cover.jpg", "blue");
    expect(keepPick(null, "cover.jpg", [first])).toBe(first);
    expect(keepPick(first, "cover.jpg", [again])).toBe(first);
  });

  test("another picture takes a colour of its own", () => {
    const first = pick("cover.jpg", "red");
    const other = pick("other.jpg", "blue");
    expect(keepPick(first, "other.jpg", [first, other])).toBe(other);
    expect(keepPick(first, "other.jpg", [first, null])).toBeNull();
    expect(keepPick(first, null, [first])).toBeNull();
  });
});

describe("frontend/tests/lib/lib", async () => {
  await isolate("frontend", []);
  const { describeUserAgent } = await import("@guffin/shared/lib/device");
  const { shareHead } = await import("@/lib/head");
  const { tmdbFit, tmdbImagePathOf, tmdbUrlSrcSet } =
    await import("@guffin/shared/lib/tmdb");
  describe("shareHead", () => {
    const share = { image: null, title: "One" };

    test("keeps a short description as it is", () => {
      expect(shareHead({ ...share, description: "About" })).toMatchObject({
        description: "About",
        title: "One",
      });
    });

    test("cuts a long description at the limit", () => {
      const { description } = shareHead({
        ...share,
        description: "a".repeat(300),
      });
      expect(description).toHaveLength(200);
      expect(description).toMatch(/…$/);
    });
  });

  describe("tmdbFit", () => {
    const base = "https://image.tmdb.org/t/p";

    test("picks the smallest size that covers the width", () => {
      expect(tmdbFit("backdrop", `${base}/original/a.jpg`, 700)).toBe(
        `${base}/w780/a.jpg`,
      );
      expect(tmdbFit("backdrop", `${base}/original/a.jpg`, 1100)).toBe(
        `${base}/w1280/a.jpg`,
      );
      expect(tmdbFit("poster", `${base}/w92/b.png`, 400)).toBe(
        `${base}/w500/b.png`,
      );
    });

    test("falls back to the original past the largest size", () => {
      expect(tmdbFit("backdrop", `${base}/w300/a.jpg`, 2400)).toBe(
        `${base}/original/a.jpg`,
      );
    });

    test("leaves other addresses alone", () => {
      const own = "https://example.com/me.jpg";
      expect(tmdbFit("backdrop", own, 300)).toBe(own);
      expect(tmdbImagePathOf(`${base}/original/a.jpg?gl`)).toBeNull();
      expect(tmdbUrlSrcSet("poster", own, ["w342"])).toBeNull();
    });

    test("builds a srcset from a full address", () => {
      expect(
        tmdbUrlSrcSet("backdrop", `${base}/original/a.jpg`, ["w780", "w1280"]),
      ).toBe(`${base}/w780/a.jpg 780w, ${base}/w1280/a.jpg 1280w`);
    });
  });

  describe("describeUserAgent", () => {
    test("names the browser and the device", () => {
      expect(
        describeUserAgent(
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
        ),
      ).toEqual({ browser: "Safari", device: "iPhone", kind: "mobile" });
    });
  });
});

describe("frontend/tests/lib/link", async () => {
  await isolate("frontend", []);
  const { default: RouteLink } = await import("@/lib/link");
  describe("route link", () => {
    it("prefetches the page once the reader shows intent", () => {
      expect(RouteLink({ href: "/terms" }).props).toMatchObject({
        prefetch: "intent",
        to: "/terms",
      });
    });
  });
});

describe("frontend/tests/lib/preferences", async () => {
  await isolate("frontend", []);
  const { homeModePreference } =
    await import("@guffin/shared/features/home/model");
  const { backdropPreference } = await import("@/lib/backdrop-store");
  const { watchRegionPreference } =
    await import("@/features/title/movie/region");
  describe("values saved before preferences existed", () => {
    test("a bare region code is kept", () => {
      expect(watchRegionPreference.parse("TR")).toBe("TR");
      expect(watchRegionPreference.parse("nonsense")).toBeNull();
      expect(
        watchRegionPreference.parse(watchRegionPreference.serialize("DE")),
      ).toBe("DE");
    });

    test("a bare home mode cookie is kept", () => {
      expect(homeModePreference.parse("series")).toBe("series");
      expect(homeModePreference.parse("other")).toBe("movies");
    });

    test("a bare artwork record is kept and cleaned", () => {
      const entry = { backdrop: "/a.jpg", updatedAt: 1 };
      const raw = JSON.stringify({ "movie:1": entry, "bad:key": entry });
      expect(backdropPreference.parse(raw)).toEqual({ "movie:1": entry });
      expect(backdropPreference.parse("{")).toEqual({});
    });
  });
});

describe("frontend/tests/motion/ages", async () => {
  await isolate("frontend", []);
  const { ROWS, rowShare } = await import("@/motion/effects/ages");
  const along = Array.from({ length: 41 }, (_, at) => at / 40);

  describe("the row of a title on the shelf", () => {
    test("opens as its picture goes, stays, and closes when the shelf is full", () => {
      expect(rowShare(-0.4)).toBe(0);
      expect(rowShare(0.5)).toBe(0.5);
      expect(rowShare(ROWS)).toBe(1);
      expect(rowShare(ROWS + 1)).toBe(0);
    });

    test("takes no more room than the rows there are", () => {
      for (const part of along) {
        const works = Array.from({ length: 30 }, (_, at) => at);
        const taken = works.reduce(
          (sum, at) => sum + rowShare(12 + part - at),
          0,
        );
        expect(taken).toBeCloseTo(ROWS);
      }
    });
  });
});

describe("frontend/tests/motion/beam", async () => {
  await isolate("frontend", []);
  const {
    advance,
    BEAM_MS,
    book,
    booked,
    FRONT_FROM,
    FRONT_RUN,
    footIn,
    light,
    passes,
    softAt,
    score,
    stand,
    standing,
  } = await import("@/motion/webgl/beam");
  const { SIZES, TALL_FADE_FROM, tallFade } =
    await import("@/design/tokens/backdrop");
  describe("the fade of a tall screen", () => {
    it("is whole above the fade, gone at the foot, and never rises", () => {
      expect(tallFade(0)).toBe(1);
      expect(tallFade(TALL_FADE_FROM)).toBe(1);
      expect(tallFade(1)).toBe(0);
      const at = Array.from({ length: 101 }, (_, i) => tallFade(i / 100));
      expect(at.every((v, i) => i === 0 || v <= at[i - 1]!)).toBe(true);
    });

    it("is what the CSS mask says", () => {
      const css = String(SIZES.tall.mask.maskImage);
      const stops = [...css.matchAll(/rgb\(0 0 0 \/ ([\d.]+)\) ([\d.]+)%/g)];
      expect(stops).toHaveLength(33);
      for (const [, alpha, at] of stops)
        expect(tallFade(Number(at) / 100)).toBeCloseTo(Number(alpha), 2);
    });
  });

  describe("where the light comes from", () => {
    it("is the foot of the window, on whatever screen", () => {
      expect(footIn(0, 800, 900)).toBeCloseTo(1.125);
      expect(footIn(0, 1000, 900)).toBeCloseTo(0.9);
      expect(footIn(-400, 800, 900)).toBeCloseTo(1.625);
      expect(footIn(0, 0, 900)).toBe(1);
    });
  });

  describe("the desk", () => {
    const beam = (): Beam => ({ length: () => BEAM_MS });
    let start = vi.fn();

    beforeEach(() => {
      start = vi.fn();
      book(beam())();
      light();
    });

    it("lights once, and only a beam that stands ready", () => {
      const one = beam();
      book(one);
      expect(light()).toBe(false);
      stand(one, start);
      expect(booked()).toBeNull();
      expect(standing()).toBe(true);
      expect(light()).toBe(true);
      expect(light()).toBe(false);
      expect(start).toHaveBeenCalledTimes(1);
    });

    it("forgets a booking taken back, but not a later one", () => {
      const two = beam();
      const first = book(beam());
      book(two);
      first();
      expect(booked()).toBe(two);
    });

    it("no longer stands once the projector stops", () => {
      const one = beam();
      book(one);
      stand(one, start)!();
      expect(standing()).toBe(false);
      expect(light()).toBe(false);
      expect(start).not.toHaveBeenCalled();
    });

    it("leaves no scene in the dark when a booking is taken back", () => {
      const one = beam();
      book(one)();
      expect(stand(one, start)).toBeNull();
      const two = beam();
      const late = book(two);
      stand(two, start);
      late();
      late();
      expect(start).toHaveBeenCalledTimes(1);
    });

    it("tells who booked it that it stands ready, and may be lit there and then", () => {
      const one: Beam = { ...beam(), ready: () => void light() };
      book(one);
      stand(one, start);
      expect(start).toHaveBeenCalledTimes(1);
      expect(standing()).toBe(false);
    });
  });

  describe("the beam's clock", () => {
    it("runs with the time between two frames", () => {
      expect(advance(0.5, 17, 1700)).toBeCloseTo(0.51);
    });

    it("waits for a page that stalls, and skips nothing", () => {
      expect(advance(0.2, 900, 1700)).toBeLessThan(0.23);
    });

    it("ends at one", () => {
      expect(advance(0.999, 17, 1700)).toBe(1);
    });
  });

  describe("the score of an opening", () => {
    const steps = Array.from({ length: 101 }, (_, index) => score(index / 100));

    it("ends with the scene as it is at rest", () => {
      expect(score(1)).toEqual({
        air: 0,
        climb: 1,
        glow: 0,
        lead: 0.26,
        leave: 1,
        open: 1,
      });
    });

    it("starts in the dark, with nothing drawn", () => {
      const { open, ...rest } = score(0);
      expect(rest).toEqual({ air: 0, climb: 0, glow: 0, lead: 0, leave: 0 });
      expect(open).toBeLessThan(0.1);
    });

    it("never takes back what is drawn or painted", () => {
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i]!.climb).toBeGreaterThanOrEqual(steps[i - 1]!.climb);
        expect(steps[i]!.lead).toBeGreaterThanOrEqual(steps[i - 1]!.lead);
        expect(steps[i]!.open).toBeGreaterThanOrEqual(steps[i - 1]!.open);
        expect(steps[i]!.leave).toBeGreaterThanOrEqual(steps[i - 1]!.leave);
      }
    });

    it("is at work from the first moment on", () => {
      const soon = score(600 / BEAM_MS);
      expect(soon.climb).toBeGreaterThan(0.03);
      expect(soon.glow).toBeGreaterThan(0.4);
      expect(soon.lead).toBeGreaterThan(0.1);
    });

    it("is seen while it is still small, and grows in plain sight", () => {
      const seen = steps.findIndex(({ air }) => air > 0.5);
      expect(steps[seen]!.open).toBeLessThan(0.25);
      expect(steps[seen]!.climb).toBeLessThan(0.05);
    });

    it("has left the foot of the window before it goes out", () => {
      const gone = steps.find(({ leave }) => leave > 0.9)!;
      expect(gone.air).toBeGreaterThan(0.5);
    });

    it("passes what stands lower first, and has passed all in time", () => {
      expect(passes(0.2)).toBeLessThan(passes(0.5));
      expect(passes(0.5)).toBeLessThan(passes(1));
      expect(passes(1.1)).toBeLessThan(0.78);
    });

    it("does not hurry at the end", () => {
      const pace = (at: number) => steps[at + 1]!.climb - steps[at]!.climb;
      for (let i = 0; i < 100; i++) {
        expect(pace(i)).toBeGreaterThan(0);
        expect(pace(i)).toBeLessThan(pace(30) * 1.5);
      }
    });

    it("is in the air as long as it has something to paint", () => {
      const top = steps.findIndex(
        ({ climb }) => FRONT_FROM + FRONT_RUN * climb >= 1,
      );
      expect(steps[top]!.air).toBeGreaterThan(0.5);
    });
  });

  describe("the softness of a scene under the light", () => {
    it("is most as the light sets off and gone before it is over", () => {
      expect(softAt(0)).toBeGreaterThan(softAt(0.5));
      expect(softAt(0.5)).toBeGreaterThan(softAt(0.8));
      expect(softAt(1)).toBe(0);
    });
  });
});

describe("frontend/tests/motion/carry", async () => {
  await isolate("frontend", []);
  const { isSeason, kin } = await import("@/motion/choreography/carry");
  const {
    before,
    clearsAt,
    correction,
    pictureFrame,
    placing,
    shareOf,
    sheetOf,
  } = await import("@/motion/choreography/screening");
  class Rect {
    constructor(
      public left: number,
      public top: number,
      public width: number,
      public height: number,
    ) {}
  }

  const rect = (left: number, top: number, width: number, height: number) =>
    new Rect(left, top, width, height) as unknown as DOMRect;

  beforeAll(() => {
    vi.stubGlobal("DOMRect", Rect);
    return () => vi.unstubAllGlobals();
  });

  describe("carry", () => {
    const short = rect(48, 0, 1344, 512);
    const tall = rect(0, 0, 1440, 796);

    it("lays the old picture on the new one, point for point", () => {
      const from = pictureFrame(short, 16 / 9);
      const to = pictureFrame(tall, 16 / 9);
      const move = placing(short, from, to);
      const x = (at: number) =>
        short.left + move.x + (at - short.left) * move.scale;
      const y = (at: number) =>
        short.top + move.y + (at - short.top) * move.scale;

      expect(x(from.left)).toBeCloseTo(to.left);
      expect(x(from.left + from.width)).toBeCloseTo(to.left + to.width);
      expect(y(from.top)).toBeCloseTo(to.top);
      expect(y(from.top + from.height)).toBeCloseTo(to.top + to.height);
    });

    it("keeps the dark on the picture's sides until they are out of sight", () => {
      const frame = pictureFrame(tall, 16 / 9);
      const at = rect(0, 0, 0, 0);
      const move = placing(at, frame, pictureFrame(short, 16 / 9));
      const sheet = sheetOf(tall, move, frame);
      const clear = clearsAt(sheet, move, tall);
      const left = (share: number) => {
        const small = move.x + sheet.left * move.scale;
        return small + (sheet.left - small) * share;
      };

      expect(left(0)).toBeGreaterThan(0);
      expect(clear).toBeGreaterThan(0);
      expect(clear).toBeLessThan(1);
      expect(left(clear)).toBeLessThanOrEqual(0);
    });

    it("covers the box with the picture", () => {
      const frame = pictureFrame(tall, 16 / 9);

      expect(frame.left).toBeLessThanOrEqual(tall.left);
      expect(frame.top).toBeLessThanOrEqual(tall.top);
      expect(frame.width / frame.height).toBeCloseTo(16 / 9);
      expect(frame.left + frame.width).toBeGreaterThanOrEqual(1440);
      expect(frame.top + frame.height).toBeGreaterThanOrEqual(796);
    });

    it("corrects a running move so that it ends where it should", () => {
      const move = { scale: 1.07, x: -53, y: 40 };
      const to = { scale: 1.2, x: -80, y: 22 };
      const over = correction(move, to);

      expect(over.scale * move.scale).toBeCloseTo(to.scale);
      expect(over.x + over.scale * move.x).toBeCloseTo(to.x);
      expect(over.y + over.scale * move.y).toBeCloseTo(to.y);
      expect(correction(move, move)).toEqual({ scale: 1, x: 0, y: 0 });
    });

    it("knows a series' page from the boards below it: reviews and seasons", () => {
      expect(kin("/series/1396/reviews", "/series/1396")).toBe(true);
      expect(kin("/series/1396", "/series/1396/reviews")).toBe(true);
      expect(kin("/series/1396/season/1", "/series/1396")).toBe(true);
      expect(kin("/series/1396", "/series/1396/season/0")).toBe(true);
      expect(kin("/series/1396", "/movie/1396/reviews")).toBe(false);
      expect(kin("/series/1396", "/series/139/season/1")).toBe(false);
      expect(kin("/series/1396/season/1", "/series/1396/season/2")).toBe(false);
      expect(kin("/series/1396/season/1", "/series/1396/reviews")).toBe(false);
    });

    it("knows a season, which may be opened from far below the logo", () => {
      expect(isSeason("/series/1396/season/1")).toBe(true);
      expect(isSeason("/series/1396/season/1/")).toBe(true);
      expect(isSeason("/series/1396/reviews")).toBe(false);
      expect(isSeason("/series/1396")).toBe(false);
    });

    it("knows a film's page and its reviews from any other pair", () => {
      expect(kin("/movie/240/reviews", "/movie/240")).toBe(true);
      expect(kin("/movie/240", "/movie/240/reviews")).toBe(true);
      expect(kin("/movie/240", "/movie/240")).toBe(false);
      expect(kin("/movie/240/reviews", "/movie/24")).toBe(false);
      expect(kin("/", "/movie/240")).toBe(false);
    });

    it.each([
      ["desk", rect(48, 0, 1344, 512), rect(0, 0, 1440, 796)],
      ["phone", rect(0, 0, 390, 256), rect(0, 0, 390, 780)],
    ])("keeps the window filled at both ends on a %s", (_, from, to) => {
      const frame = pictureFrame(to, 16 / 9);
      const at = new Rect(0, 0, 0, 0) as unknown as DOMRect;
      const move = placing(at, frame, pictureFrame(from, 16 / 9));
      const sheet = sheetOf(to, move, frame);

      for (const need of [to, before(from, move)]) {
        const [x, y, width, height] = shareOf(need, sheet);
        expect(x).toBeGreaterThanOrEqual(-1e-9);
        expect(y).toBeGreaterThanOrEqual(-1e-9);
        expect(x + width).toBeLessThanOrEqual(1 + 1e-9);
        expect(y + height).toBeLessThanOrEqual(1 + 1e-9);
      }
    });
  });
});

describe("frontend/tests/motion/cursor", async () => {
  await isolate("frontend", []);
  const { feel } = await import("@/motion/core/math");
  const { contains, distance, edgeLeads, grown, Spring, stretch, Velocity } =
    await import("@/motion/cursor/physics");
  const { findShape, handMode, hug, radiusPx } =
    await import("@/motion/cursor/resolve");
  describe("stretch", () => {
    test("keeps the drop's area whatever the direction", () => {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [3, -4],
        [-2, 7],
      ] as const) {
        const [a, b, c, d] = stretch(dx, dy, 0.4);
        expect(a * d - b * c).toBeCloseTo(1, 9);
      }
    });

    test("lengthens along the travel and shortens across it", () => {
      const [a, b, c, d] = stretch(1, 0, 0.4);
      expect(a).toBeCloseTo(1.4, 9);
      expect(d).toBeCloseTo(1 / 1.4, 9);
      expect(b).toBeCloseTo(0, 9);
      expect(c).toBeCloseTo(0, 9);
    });

    test("is the identity at rest", () => {
      expect(stretch(0, 0, 0.3)).toEqual([1, 0, 0, 1]);
      expect(stretch(1, 1, 0)).toEqual([1, 0, 0, 1]);
    });
  });

  describe("Velocity", () => {
    test("reads a steady hand's speed", () => {
      const hand = new Velocity();
      for (let i = 0; i <= 30; i++) hand.add(i * 8, 0, i / 120);
      const [vx, vy] = hand.read(30 / 120);
      expect(vx).toBeGreaterThan(900);
      expect(vx).toBeLessThan(1000);
      expect(vy).toBeCloseTo(0, 6);
    });

    test("fades once the events stop", () => {
      const hand = new Velocity();
      for (let i = 0; i <= 30; i++) hand.add(i * 8, 0, i / 120);
      const [moving] = hand.read(30 / 120);
      const [later] = hand.read(30 / 120 + 0.2);
      expect(later).toBeLessThan(moving * 0.01);
    });

    test("takes a long gap for a new gesture, not a speed", () => {
      const hand = new Velocity();
      hand.add(0, 0, 0);
      hand.add(500, 0, 1);
      expect(hand.read(1)).toEqual([0, 0]);
    });
  });

  describe("Spring", () => {
    test("lands on its goal at any frame rate", () => {
      const tune = feel({ duration: 0.3, bounce: 0.2 });
      for (const fps of [30, 60, 120, 240]) {
        const spring = new Spring(0);
        for (let t = 0; t < 2; t += 1 / fps) spring.step(100, 1 / fps, tune);
        expect(spring.x).toBeCloseTo(100, 3);
      }
    });

    test("carries its momentum across a change of goal", () => {
      const tune = feel({ duration: 0.3, bounce: 0 });
      const spring = new Spring(0);
      for (let i = 0; i < 6; i++) spring.step(100, 1 / 60, tune);
      const { v, x } = spring;
      spring.step(0, 1 / 1000, tune);
      expect(spring.v).toBeGreaterThan(v * 0.9);
      expect(spring.x).toBeGreaterThan(x);
    });
  });

  describe("edges", () => {
    test("an edge going out leads, one coming in trails", () => {
      expect(edgeLeads("left", 100, 50)).toBe(true);
      expect(edgeLeads("left", 100, 150)).toBe(false);
      expect(edgeLeads("right", 100, 150)).toBe(true);
      expect(edgeLeads("bottom", 100, 50)).toBe(false);
      expect(edgeLeads("top", 100, 50)).toBe(true);
    });

    test("the hold round a target is spatial", () => {
      const box = { bottom: 100, left: 0, right: 100, top: 0 };
      expect(contains(grown(box, 14), 110, 50)).toBe(true);
      expect(contains(grown(box, 14), 120, 50)).toBe(false);
    });

    test("distance counts the centre and the size together", () => {
      const a = { bottom: 10, left: 0, right: 10, top: 0 };
      expect(distance(a, a)).toBe(0);
      expect(distance(a, { bottom: 10, left: 5, right: 15, top: 0 })).toBe(5);
      expect(distance(a, { bottom: 10, left: 0, right: 20, top: 0 })).toBe(10);
    });
  });

  describe("handMode", () => {
    const hand = { aimed: false, gripped: true, refused: false };

    test("closes while carrying and opens once let go", () => {
      expect(handMode(hand)).toBe("carry");
      expect(handMode({ ...hand, aimed: true, gripped: false })).toBe("grab");
    });

    test("a target that takes it wins over a refusing neighbour", () => {
      expect(handMode({ ...hand, refused: true })).toBe("refuse");
      expect(handMode({ ...hand, aimed: true, refused: true })).toBe("drop");
    });
  });

  interface Node {
    box: [number, number, number, number];
    children?: Node[];
    painted?: boolean;
    radius?: string;
  }

  const probe: ShapeProbe<Node> = {
    children: (node) => node.children ?? [],
    painted: (node) => Boolean(node.painted),
    radius: (node) => node.radius ?? "0px",
    rect: ({ box: [left, top, right, bottom] }) => ({
      bottom,
      left,
      right,
      top,
    }),
  };

  describe("findShape", () => {
    test("a bare link round an avatar takes the avatar's circle", () => {
      const avatar: Node = { box: [0, 0, 40, 40], radius: "50%" };
      const link: Node = { box: [0, 0, 40, 40], children: [avatar] };
      expect(findShape(link, probe)).toEqual({ node: avatar, radius: 20 });
    });

    test("stops at a painted node", () => {
      const icon: Node = { box: [10, 10, 30, 30], radius: "50%" };
      const button: Node = {
        box: [0, 0, 40, 40],
        children: [icon],
        painted: true,
      };
      expect(findShape(button, probe).node).toBe(button);
    });

    test("does not descend into a child much smaller than its parent", () => {
      const label: Node = { box: [0, 0, 20, 10], radius: "4px" };
      const row: Node = { box: [0, 0, 200, 40], children: [label] };
      expect(findShape(row, probe)).toEqual({ node: row, radius: 0 });
    });

    test("a corner never exceeds half the short side", () => {
      expect(radiusPx("999px", 40, 20)).toBe(10);
      expect(radiusPx("50%", 40, 20)).toBe(10);
      expect(radiusPx("0px", 40, 20)).toBe(0);
    });
  });

  describe("hug", () => {
    const box = (left: number, top: number, right: number, bottom: number) => ({
      bottom,
      left,
      right,
      top,
    });
    const words = { box: box(130, 5, 260, 58), radius: 0 };

    test("a row takes the curve of the picture in its corner", () => {
      const still = { box: box(0, 0, 112, 63), radius: 12 };
      expect(hug(box(0, 0, 400, 63), [still, words])).toEqual({
        corner: 12,
        x: 0,
        y: 0,
      });
    });

    test("a picture set in from the edge keeps the same centre", () => {
      const still = { box: box(8, 8, 120, 71), radius: 12 };
      const { corner } = hug(box(0, 0, 400, 79), [
        still,
        { box: box(130, 0, 400, 79), radius: 0 },
      ]);
      expect(corner).toBe(20);
    });

    test("leaves out what is only there to be hit, the same on both sides", () => {
      const avatar = { box: box(0, 10, 24, 34), radius: 12 };
      const name = { box: box(32, 12, 105, 32), radius: 0 };
      expect(hug(box(0, 0, 105, 44), [avatar, name])).toEqual({
        corner: 12,
        x: 0,
        y: 10,
      });
    });

    test("keeps the width of a row whose words end early", () => {
      expect(
        hug(box(0, 0, 400, 20), [{ ...words, box: box(0, 0, 90, 20) }]).x,
      ).toBe(0);
    });

    test("a round thing in the middle gives no curve", () => {
      const badge = { box: box(180, 0, 200, 20), radius: 10 };
      expect(
        hug(box(0, 0, 400, 20), [badge, { box: box(0, 0, 400, 20), radius: 0 }])
          .corner,
      ).toBe(0);
    });
  });
});

describe("frontend/tests/motion/dock-turn", async () => {
  await isolate("frontend", []);
  const { sink } = await import("@/motion/choreography/drop");
  const attributes = new Set<string>();

  beforeEach(() => {
    attributes.clear();
    vi.stubGlobal("document", {
      documentElement: {
        hasAttribute: (name: string) => attributes.has(name),
        removeAttribute: (name: string) => attributes.delete(name),
        setAttribute: (name: string) => attributes.add(name),
      },
      querySelector: () => null,
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const sunk = () => attributes.has("data-dock-sunk");

  test("the dock comes back once enough of an opening is over", () => {
    const rise = sink();
    rise(0.5);
    expect(sunk()).toBe(true);
    rise(0.9);
    expect(sunk()).toBe(false);
  });

  test("an opening left behind does not call the dock back into the next one", () => {
    const before = sink();
    const now = sink();
    before(1);
    expect(sunk()).toBe(true);
    now(1);
    expect(sunk()).toBe(false);
  });
});

describe("frontend/tests/motion/drawn", async () => {
  await isolate("frontend", []);
  const { drawn, resting } = await import("@/motion/choreography/drawn");
  const DRAW = 8;
  const MS = 1400;
  const path = (from: Motion, to: number) =>
    Array.from({ length: 60 }, (_, i) => drawn(from, to, (i / 59) * MS, DRAW));

  describe("what is drawn to its place", () => {
    test("sets out gently and comes to rest there", () => {
      const way = path(resting(400), 100);
      expect(way[0]).toEqual({ at: 400, pull: 0, speed: 0 });
      expect(way[59]!.at).toBeCloseTo(100, 0);
      expect(Math.abs(way[59]!.speed)).toBeLessThan(10);
    });

    test("never turns back or goes past it", () => {
      const way = path(resting(400), 100).map(({ at }) => at);
      expect(way).toEqual([...way].sort((a, b) => b - a));
      expect(Math.min(...way)).toBeGreaterThanOrEqual(100);
    });

    test("keeps its speed when it is sent elsewhere on the way", () => {
      const now = drawn(resting(0), 300, 150, DRAW);
      const next = drawn(now, 900, 0, DRAW);
      expect(next.at).toBeCloseTo(now.at);
      expect(next.speed).toBeCloseTo(now.speed);
      expect(next.pull).toBeCloseTo(now.pull);
    });
  });
});

describe("frontend/tests/motion/drop", async () => {
  await isolate("frontend", []);
  const { upright } = await import("@/motion/choreography/berth");
  const { opensDark, opensFramed } =
    await import("@/motion/choreography/hand-off");
  const { nextAct, sceneInView } = await import("@/motion/choreography/drop");
  const at = (more: Partial<Standing>): Standing => ({
    beam: false,
    calm: true,
    claimed: true,
    landed: true,
    screen: true,
    shown: false,
    since: 1000,
    waited: 0,
    ...more,
  });

  describe("what a dark page does next", () => {
    test.each<[string, Partial<Standing>, string]>([
      [
        "dock still leaving",
        { landed: false, shown: true, beam: true },
        "wait",
      ],
      ["no page yet", { claimed: false }, "wait"],
      ["picture loading", {}, "wait"],
      ["ready", { shown: true, beam: true }, "beam"],
      [
        "ready, page still busy",
        { shown: true, beam: true, calm: false },
        "wait",
      ],
      ["scene slow to come", { waited: 2000 }, "late"],
      ["scene slow, dock leaving", { landed: false, waited: 2000 }, "wait"],
      ["no backdrop", { screen: false }, "words"],
      ["shown without WebGL", { shown: true }, "words"],
      ["too late", { since: 5000 }, "giveUp"],
      ["too late, no page", { claimed: false, since: 5000 }, "giveUp"],
      [
        "ready at the last moment",
        { shown: true, beam: true, since: 5000 },
        "beam",
      ],
    ])("%s", (_, more, act) => expect(nextAct(at(more))).toBe(act));
  });

  describe("whether a scene is in view on the way back", () => {
    const rect = (top: number) =>
      ({ bottom: top + 800, height: 800, top }) as DOMRect;

    test.each([
      [0, true],
      [-400, true],
      [-500, false],
      [-3000, false],
      [850, false],
    ])("a screen at %i", (top, seen) =>
      expect(sceneInView(rect(top), 900)).toBe(seen),
    );
  });

  describe("which trips open with the dock's light", () => {
    test.each([
      ["/", "/movie/27205", true],
      ["/movie/157336", "/movie/27205", true],
      ["/person/1813", "/series/1396", true],
      ["/movie/27205/reviews", "/movie/157336", true],
      ["/movie/27205/reviews", "/movie/27205", false],
      ["/movie/27205", "/movie/27205/reviews", false],
      ["/movie/27205", "/movie/27205", false],
      ["/movie/27205", "/person/1813", false],
      ["/series/1396", "/series/1396/season/1", false],
    ])("%s to %s: %s", (from, to, dark) =>
      expect(opensDark(from, to)).toBe(dark),
    );
  });

  describe("which trips are framed", () => {
    test.each([
      ["/movie/27205", "/person/1813", true],
      ["/person/6193", "/person/1813", true],
      ["/", "/person/1813", true],
      ["/person/1813", "/movie/27205", false],
      ["/person/1813", "/person/1813", false],
    ])("%s to %s: %s", (from, to, framed) =>
      expect(opensFramed(from, to)).toBe(framed),
    );
  });

  describe("which pictures pass for a film's poster", () => {
    test.each([
      ["a poster", 40, 60, true],
      ["a face", 48, 48, false],
      ["a still", 320, 180, false],
      ["nothing", 0, 0, false],
    ])("%s", (_, width, height, is) => expect(upright(width, height)).toBe(is));
  });
});

describe("frontend/tests/motion/entrance", async () => {
  await isolate("frontend", []);
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const read = (path: string) =>
    readFileSync(
      join(join_(ROOT, "frontend/tests/motion"), "../../src", path),
      "utf8",
    );
  const css = read("design/styles/entrance.css");

  describe("entrance", () => {
    test("the stage waits for the page's own fade, first or later", () => {
      const rewind = read("motion/choreography/rewind.ts");
      expect(rewind).toMatch(/PAGE_FADE_ID = "page-fade"/);
      expect(rewind).toMatch(/new Set\(\[\s*"page-arrive",\s*PAGE_FADE_ID/);
    });

    test("no hero part comes in ahead of or behind its page", () => {
      expect(css).not.toContain("enter-fade");
    });
  });

  describe("acts of a hero", () => {
    test("only a hero's parts come in, and a board of reviews is one", () => {
      const animated = css.slice(
        css.indexOf("prefers-reduced-motion: no-pref"),
      );
      expect(animated).toMatch(/:is\(\[data-hero\], \[data-hero\] \*\)/);
      expect(read("features/title/shared/reviews.tsx")).toMatch(
        /cue="board" hero/,
      );
    });

    test("all of a hero comes at once, when the page is uncovered", () => {
      expect(css).not.toContain("data-named");
      expect(css).toContain("[data-veiled]");
    });
  });

  describe("a person's name", () => {
    test("the dark behind it is not on what is masked and blurred as it comes in", () => {
      const person = read("design/styles/person.css");
      expect(person).not.toMatch(/\.person-name \{[^}]*::before/);
      expect(person).toMatch(/\.person-title \{[^}]*::before/);
    });
  });
});

describe("frontend/tests/motion/frame", async () => {
  await isolate("frontend", []);
  const { fitted, shiftOf } = await import("@/motion/choreography/frame");
  const { spreadOf } = await import("@/motion/webgl/beam");
  const box = { height: 300, left: 100, top: 50, width: 200 };

  describe("how far the light spreads", () => {
    test("a corner is as far from a photo in the middle as from one at the side", () => {
      const far = (at: typeof box) => {
        const x = Math.max(at.left, 1440 - at.left - at.width);
        const y = Math.max(at.top, 900 - at.top - at.height);
        return (Math.hypot(x, y) / 900) * spreadOf(at, 1440, 900);
      };
      expect(far({ ...box, left: 620 })).toBeCloseTo(far(box));
    });
  });

  describe("how far a name has its portrait from the middle", () => {
    const shift = (name: string) => shiftOf(name, 252, 1440, 16);

    test("is to the side of its shorter half", () => {
      expect(Math.abs(shift("Bob Odenkirk") + 173)).toBeLessThan(8);
      expect(Math.abs(shift("Leonardo DiCaprio") - 23)).toBeLessThan(8);
    });

    test("is nothing when it does not part", () =>
      expect(shift("Zendaya")).toBe(0));
  });

  describe("a photo laid in a box", () => {
    test("of its own shape is not cut", () =>
      expect(fitted({ height: 600, width: 400 }, box, 20, [0.5, 0.5])).toEqual({
        clip: "inset(0px 0px 0px 0px round 40px)",
        transform: "translate(100px, 50px) scale(0.5)",
      }));

    test("that is square shows its top, when the page does", () =>
      expect(
        fitted(
          { height: 600, width: 400 },
          { height: 200, left: 0, top: 0, width: 200 },
          0,
          [0.5, 0],
        ),
      ).toEqual({
        clip: "inset(0px 0px 200px 0px round 0px)",
        transform: "translate(0px, 0px) scale(0.5)",
      }));

    test("that a narrower frame cuts is cut there, too, and no smaller for it", () =>
      expect(
        fitted({ height: 600, width: 400 }, box, 0, [0.5, 0.5], {
          height: 300,
          left: 150,
          top: 50,
          width: 60,
        }),
      ).toEqual({
        clip: "inset(0px 180px 0px 100px round 0px)",
        transform: "translate(100px, 50px) scale(0.5)",
      }));
  });
});

describe("frontend/tests/motion/hues", async () => {
  await isolate("frontend", []);
  const { lightHues, PLAIN_HUES } = await import("@/motion/webgl/hues");
  const WIDTH = 30;

  const picture = (at: (x: number, y: number) => Hue) =>
    Array.from({ length: WIDTH * 10 }, (_, i) => [
      ...at((i % WIDTH) / WIDTH, Math.floor(i / WIDTH) / 10),
      255,
    ]).flat();

  const spread = (hue: Hue) => Math.max(...hue) - Math.min(...hue);

  describe("the colours of a film's light", () => {
    it("come from what is colourful, however much of it is white", () => {
      const hues = lightHues(
        picture((_, y) => (y < 0.8 ? [250, 250, 250] : [30, 60, 160])),
        WIDTH,
      );
      for (const hue of hues) {
        expect(hue[2]).toBe(1);
        expect(spread(hue)).toBeGreaterThan(0.5);
      }
    });

    it("differ from side to side as the picture does", () => {
      const [left, , right] = lightHues(
        picture((x) => (x < 0.5 ? [200, 90, 20] : [20, 90, 200])),
        WIDTH,
      );
      expect(left[0]).toBe(1);
      expect(right[2]).toBe(1);
    });

    it("are at full strength in a dark picture", () => {
      for (const hue of lightHues(
        picture(() => [10, 40, 14]),
        WIDTH,
      ))
        expect(Math.max(...hue)).toBeCloseTo(1);
    });

    it("stay neutral in black and white, and without a picture", () => {
      expect(
        lightHues(
          picture((x) => [x * 255, x * 255, x * 255]),
          WIDTH,
        ),
      ).toEqual(PLAIN_HUES);
      expect(lightHues([], WIDTH)).toEqual(PLAIN_HUES);
    });
  });
});

describe("frontend/tests/motion/motion", async () => {
  const sheets = now(() => new Map<string, string>());
  await isolate("frontend", [
    [
      "@/motion/choreography/choreo",
      async (original) => {
        const real =
          await original<typeof import("@/motion/choreography/choreo")>();
        return {
          ...real,
          compile: (...args: Parameters<typeof real.compile>) => {
            const css = real.compile(...args);
            sheets.set(args[0], css);
            return css;
          },
        };
      },
    ],
  ]);
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const pace = await import("@/motion/choreography/pace");
  const { bezier, feel, oscillate } = await import("@/motion/core/math");
  const { HAND } = await import("@/motion/motion");
  type Pair = { duration: number; bounce: number };

  function run(pair: Pair, hz = 60) {
    const spring = feel(pair);
    const dt = 1 / hz;
    let x = 0;
    let v = 0;
    let peak = 0;
    let crossed = Infinity;
    for (let t = 0; t < 4; t += dt) {
      [x, v] = oscillate(x, v, 1, spring, dt);
      peak = Math.max(peak, x);
      if (x >= 1 && crossed === Infinity) crossed = t;
    }
    return { overshoot: peak - 1, crossed };
  }

  function euler(pair: Pair, seconds: number) {
    const { stiffness, damping } = feel(pair);
    const dt = 1e-5;
    let x = 0;
    let v = 0;
    for (let t = 0; t < seconds - 1e-12; t += dt) {
      v += ((1 - x) * stiffness - v * damping) * dt;
      x += v * dt;
    }
    return x;
  }

  describe("springs", () => {
    test("are the four SwiftUI pairs", () => {
      expect(pace.SPRINGS).toEqual({
        touch: { duration: 0.25, bounce: 0 },
        snappy: { duration: 0.35, bounce: 0.15 },
        smooth: { duration: 0.55, bounce: 0 },
        heavy: { duration: 0.9, bounce: 0.1 },
      });
    });

    test.each(["touch", "snappy", "smooth", "heavy"] as const)(
      "%s is written to CSS from 0 to 1 and rests there",
      (name) => {
        const { ease, duration } = pace.spring(name);
        const points = ease.slice(7, -1).split(", ").map(Number);
        expect(points[0]).toBe(0);
        expect(points.at(-1)).toBe(1);
        expect(Math.abs(points.at(-2)! - 1)).toBeLessThan(0.01);
        expect(duration).toBeGreaterThan(pace.SPRINGS[name].duration * 0.5);
        const peak = Math.max(...points);
        if (pace.SPRINGS[name].bounce) expect(peak).toBeGreaterThan(1);
        else expect(peak).toBe(1);
      },
    );

    test("leaving is 60% of the arrival and never bounces", () => {
      expect(pace.exit("smooth")).toEqual({
        duration: 0.33,
        ease: pace.EASE_EXIT,
      });
    });

    test.each([pace.EASE_LIGHT, pace.EASE_EXIT])(
      "a curve runs 0 to 1",
      (...c) => {
        const ease = bezier(...(c as unknown as Bezier));
        expect(ease(0)).toBe(0);
        expect(ease(1)).toBe(1);
      },
    );
  });

  describe("feel: the one spring", () => {
    test("is SwiftUI's pair: the period, and a damping ratio of 1 − bounce", () => {
      const { stiffness, damping } = feel({ duration: 0.5, bounce: 0.25 });
      const omega = (2 * Math.PI) / 0.5;
      expect(stiffness).toBeCloseTo(omega ** 2, 9);
      expect(damping / (2 * Math.sqrt(stiffness))).toBeCloseTo(0.75, 9);
    });

    test("bounce 0 is critical and never overshoots", () => {
      expect(run({ duration: 0.382, bounce: 0 }).overshoot).toBeLessThan(1e-9);
    });

    test("more bounce overshoots more, at 60 and 120 Hz", () => {
      for (const hz of [60, 120]) {
        let last = 0;
        for (const bounce of [0.1, 0.2, 0.3, 0.45, 0.6]) {
          const { overshoot } = run({ duration: 0.4, bounce }, hz);
          expect(overshoot, `${bounce} at ${hz} Hz`).toBeGreaterThan(last);
          last = overshoot;
        }
      }
    });

    test.each([
      [0.382, 0.191],
      [0.431, 0.478],
      [0.266, 0],
      [0.786, 0.14],
    ])(
      "{ %f, %f } moved exactly matches a fine numerical solution",
      (duration, bounce) => {
        for (const seconds of [0.05, 0.2, 0.5]) {
          const [x] = oscillate(0, 0, 1, feel({ duration, bounce }), seconds);
          expect(x).toBeCloseTo(euler({ duration, bounce }, seconds), 3);
        }
      },
    );

    test("one long step lands where many short ones do", () => {
      const spring = feel({ duration: 0.339, bounce: 0.582 });
      let [x, v] = [0, 0];
      for (let i = 0; i < 30; i++) [x, v] = oscillate(x, v, 1, spring, 1 / 60);
      const [y, w] = oscillate(0, 0, 1, spring, 0.5);
      expect(x).toBeCloseTo(y, 10);
      expect(v).toBeCloseTo(w, 8);
    });

    test("an over-damped spring creeps in without crossing", () => {
      const thick = { stiffness: 400, damping: 2 * 1.3 * 20 };
      let [x, v] = [0, 0];
      for (let i = 0; i < 240; i++) {
        [x, v] = oscillate(x, v, 1, thick, 1 / 60);
        expect(x).toBeLessThanOrEqual(1);
      }
      expect(x).toBeCloseTo(1, 4);
    });

    test("a shorter spring is a quicker one", () => {
      for (let duration = 0.2; duration < 1; duration += 0.1)
        expect(run({ duration, bounce: 0.3 }, 4800).crossed).toBeLessThan(
          run({ duration: duration + 0.1, bounce: 0.3 }, 4800).crossed,
        );
    });
  });

  describe("a hand answers on named springs", () => {
    const named = Object.keys(pace.SPRINGS).map((name) =>
      pace.spring(name as pace.SpringName),
    );
    const beats: [string, { duration: number; ease?: unknown }][] = [];
    const collect = (path: string, moves: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(moves)) {
        if (!value || typeof value !== "object") continue;
        if (key === "slots")
          for (const [slot, inner] of Object.entries(value))
            collect(`${path}.${slot}`, inner as Record<string, unknown>);
        else if ("duration" in value)
          beats.push([`${path}.${key}`, value as { duration: number }]);
      }
    };
    collect("media", HAND as Record<string, unknown>);

    test("HAND has beats to check", () =>
      expect(beats.length).toBeGreaterThan(2));

    test.each(beats)("%s is a named spring's time and curve", (_, beat) => {
      expect(
        named.some((s) => s.duration === beat.duration && s.ease === beat.ease),
      ).toBe(true);
    });
  });

  describe("no hand-tuned springs", () => {
    const root = process.cwd();
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const entry of readdirSync(join(root, dir))) {
        const path = `${dir}/${entry}`;
        if (statSync(join(root, path)).isDirectory()) walk(path, out);
        else if (/\.(ts|tsx)$/.test(path)) out.push(path);
      }
      return out;
    };
    const RAW =
      /\b(stiffness|damping):\s*\d[\d.]*\s*[,}]|\bmass:\s*(?!1\b)\d|\bfeel\(\d|spring\([^)]*,\s*0\.\d/;

    test.each(walk("src"))("%s writes no spring by hand", (path) => {
      const lines = readFileSync(join(root, path), "utf8").split("\n");
      const raw = lines.filter(
        (line) => RAW.test(line) && !/\bperiod:/.test(line),
      );
      expect(raw).toEqual([]);
    });
  });

  const STAGES = {
    surface: () => import("@/design/dock/surface"),
    home: () => import("@/features/home/theme"),
    detail: () => import("@/features/detail/theme"),
    person: () => import("@/features/person/theme"),
    profile: () => import("@/features/account/theme"),
    search: () => import("@/features/search/theme"),
    company: () => import("@/features/company/theme"),
  };

  test.each(Object.entries(STAGES))(
    "%s compiles to the same stylesheet",
    async (_, load) => {
      const before = new Set(sheets.keys());
      await load();
      const scopes = [...sheets.keys()].filter((scope) => !before.has(scope));
      expect(scopes.length).toBeGreaterThan(0);
      for (const scope of scopes) {
        const css = sheets.get(scope)!;
        expect(css.length).toBeGreaterThan(0);
        expect(sha1(css), scope).toBe(SHEETS[scope as keyof typeof SHEETS]);
      }
    },
  );

  test("no stage scales a button on hover", async () => {
    for (const load of Object.values(STAGES)) await load();
    for (const css of sheets.values()) {
      const rules = css.match(/\.choreo-button:hover\{[^}]*\}/g) ?? [];
      for (const rule of rules) expect(rule).not.toMatch(/[{;]scale:/);
    }
  });
});

describe("frontend/tests/motion/parts", async () => {
  await isolate("frontend", []);
  const { readFileSync } = await import("node:fs");
  const read = (path: string) => readFileSync(path, "utf8");

  describe("the page's one fade", () => {
    test("blurs by one strength everywhere", () => {
      const written = [
        read("src/design/styles/entrance.css"),
        read("src/motion/core/parts.ts"),
      ].flatMap(
        (source) => source.match(/blur\((var\([^)]*\)|[^)]*)\)/g) ?? [],
      );
      expect(written.length).toBeGreaterThan(0);
      expect(new Set(written)).toEqual(new Set(["blur(var(--fade-blur))"]));
      expect(read("src/design/styles/springs.css")).toContain(
        "--fade-blur: 5px;",
      );
    });
  });
});

describe("frontend/tests/motion/passage", async () => {
  await isolate("frontend", []);
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { opensPlainly } = await import("@/motion/choreography/veil");
  const { TRAVEL_MS } = await import("@/motion/choreography/screening");
  const { bezier } = await import("@/motion/core/math");
  const { BACK, PAGE_EASE, PAGE_FADE_MS, SCENE_PAGES, mirrored, PASSAGES } =
    await import("@/motion/core/passage");
  const { BEAM_MS } = await import("@/motion/webgl/beam");
  const read = (name: string) =>
    readFileSync(join(process.cwd(), "src/design/styles", name), "utf8");

  const EXITS = {
    swap: [382, 1000],
    plain: [1000, 2618],
    logo: [1000, 3236],
    reel: [1000, 2618],
    person: [1000, 4236],
    scene: [1000, 4600],
  } as const;

  describe("the time from one page to another", () => {
    test.each(Object.entries(EXITS))(
      "of %s is its own",
      (name, [out, into]) => {
        const pace = PASSAGES[name as keyof typeof PASSAGES];
        expect([pace.exit, pace.enter]).toEqual([out, into]);
        expect(pace.rewind + pace.home).toBeCloseTo((out + into) * BACK, 0);
        expect(pace.standBack + pace.airBack).toBeCloseTo((out + into) * BACK);
        expect(pace.airBack).toBeGreaterThan(pace.home);
      },
    );

    test("leaves a page long enough for its fade", () => {
      for (const [name, pace] of Object.entries(PASSAGES))
        if (name !== "swap")
          expect(pace.exit).toBeGreaterThanOrEqual(PAGE_FADE_MS);
    });

    test("fades by the same time and curve in the styles", () => {
      expect(read("springs.css")).toContain(
        `--fade-time: ${PAGE_FADE_MS / 1000}s;`,
      );
      expect(read("springs.css")).toContain(`--fade-ease: ${PAGE_EASE};`);
    });

    test("lasts as long as the light where that paints the hero", () => {
      for (const pace of [PASSAGES.scene, PASSAGES.person])
        expect(read("entrance.css")).toContain(
          `--scene-fade: ${pace.enter / 1000}s;`,
        );
    });

    test("knows every stage such a page has", () => {
      const styles = read("entrance.css");
      for (const scope of SCENE_PAGES.match(/"\w+"/g) ?? [])
        expect(styles).toContain(`[data-choreo=${scope}]`);
    });

    test("goes back along the same curve", () => {
      const curve = [0.5, 0, 0.15, 1] as const;
      const [there, back] = [bezier(...curve), bezier(...mirrored(curve))];
      for (const t of [0.1, 0.3, 0.5, 0.8])
        expect(back(t)).toBeCloseTo(1 - there(1 - t), 3);
    });

    test("is kept to by the light and the picture that goes along", () => {
      expect(BEAM_MS).toBe(PASSAGES.scene.enter);
      expect(TRAVEL_MS).toBe(PASSAGES.logo.air);
    });
  });

  test.each([
    ["/", "/privacy", true],
    ["/movie/350", "/", true],
    ["/account/a", "/company/5", true],
    ["/account/a", "/account/a/diary", false],
    ["/", "/account", false],
    ["/", "/", false],
  ])("from %s to %s goes through the dark: %s", (from, to, dark) =>
    expect(opensPlainly(from, to)).toBe(dark),
  );
});

describe("frontend/tests/motion/projection", async () => {
  await isolate("frontend", []);
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { Projection } = await import("@/motion/webgl/projection");
  const { rushOf } = await import("@/motion/webgl/projector");
  const BASE = "https://image.tmdb.org/t/p";

  const markup = () =>
    renderToStaticMarkup(
      createElement(Projection, {
        className: "",
        mask: {},
        src: `${BASE}/original/still.jpg`,
      }),
    );

  describe("projection first paint", () => {
    it("asks for drafts, never the originals", () => {
      const html = markup();
      expect(html).toContain("/w1280/still.jpg?gl 1280w");
      expect(html).not.toContain("/original/");
      expect(html).not.toContain("<source");
    });
  });

  describe("the streak of a page that scrolls", () => {
    it("grows with the speed, either way, up to a point", () => {
      expect(rushOf(0)).toBe(0);
      expect(rushOf(2000)).toBeGreaterThan(rushOf(500));
      expect(rushOf(-2000)).toBe(-rushOf(2000));
      expect(rushOf(12_000)).toBeLessThanOrEqual(36);
    });

    it("leaves out a page that was put somewhere else", () => {
      expect(rushOf(90_000)).toBe(0);
      expect(rushOf(-90_000)).toBe(0);
    });
  });
});

describe("frontend/tests/motion/recede", async () => {
  await isolate("frontend", []);
  const { undoes } = await import("@/motion/choreography/hand-off");
  const { duskAt } = await import("@/motion/choreography/recede");
  const { retreat } = await import("@/motion/webgl/beam");
  describe("the light drawn in again", () => {
    test("goes back with the time between two frames, and ends at nothing", () => {
      expect(retreat(0.5, 11, 1100)).toBeCloseTo(0.49);
      expect(retreat(0.001, 17, 1100)).toBe(0);
    });

    test("waits for a page that stalls", () =>
      expect(retreat(1, 900, 1100)).toBeGreaterThan(0.95));
  });

  describe("the dark that follows it down", () => {
    const steps = Array.from({ length: 101 }, (_, i) =>
      duskAt(1 - i / 100, 0.9),
    );

    test("starts out of sight above the window", () =>
      expect(steps[0]! + 0.45).toBeLessThan(0));

    test("covers the whole window in the end", () =>
      expect(steps.at(-1)).toBeGreaterThanOrEqual(1));

    test("only ever comes down", () =>
      expect(steps.every((at, i) => !i || at >= steps[i - 1]!)).toBe(true));
  });

  describe("what is taken back on the way back", () => {
    test.each([
      ["/movie/157336", "/movie/27205", "scene"],
      ["/movie/157336", "/", "scene"],
      ["/series/1396", "/account/a", "scene"],
      ["/person/1813", "/movie/27205", "photo"],
      ["/person/1813", "/person/5", "photo"],
      ["/account/a", "/movie/27205", "veil"],
      ["/", "/person/1813", "veil"],
      ["/movie/157336", "/movie/157336/reviews", "veil"],
      ["/account/a/diary", "/account/a", null],
      ["/movie/157336", "/movie/157336", null],
    ])("from %s to %s: %s", (from, to, what) =>
      expect(undoes(from, to)).toBe(what),
    );
  });
});

describe("frontend/tests/motion/reel", async () => {
  await isolate("frontend", []);
  const {
    containedIn,
    lightEdge,
    goesAlong,
    headingOf,
    otherStep,
    pastEdge,
    peekMask,
  } = await import("@/motion/choreography/reel.place");
  class Rect {
    constructor(
      public left: number,
      public top: number,
      public width: number,
      public height: number,
    ) {}
  }

  const rect = (left: number, top: number, width: number, height: number) =>
    new Rect(left, top, width, height) as unknown as DOMRect;

  beforeAll(() => {
    vi.stubGlobal("DOMRect", Rect);
    return () => vi.unstubAllGlobals();
  });

  describe("reel", () => {
    it("goes to the left for the next film and to the right for the one before", () => {
      expect(headingOf("next")).toBe(-1);
      expect(headingOf("previous")).toBe(1);
      expect(otherStep("next")).toBe("previous");
    });

    it("shows the side of a neighbour's logo that is at the name", () => {
      expect(peekMask("next")).toContain("to right");
      expect(peekMask("previous")).toContain("to left");
    });

    it("is born along the whole edge the new film comes from", () => {
      expect(lightEdge("next", false, 1440, 900)).toEqual({
        height: 900,
        left: 1440,
        top: 0,
        width: 0,
      });
      expect(lightEdge("previous", false, 1440, 900).left).toBe(0);
    });

    it("goes back to the edge it came from", () => {
      expect(lightEdge("previous", true, 1440, 900).left).toBe(1440);
      expect(lightEdge("next", true, 1440, 900).left).toBe(0);
    });

    it("finds a logo in a box that is wider or taller than it", () => {
      expect(containedIn(rect(0, 0, 400, 100), 2)).toEqual(
        rect(100, 0, 200, 100),
      );
      expect(containedIn(rect(0, 0, 100, 400), 2)).toEqual(
        rect(0, 175, 100, 50),
      );
      expect(containedIn(rect(5, 6, 7, 8), Number.NaN)).toEqual(
        rect(5, 6, 7, 8),
      );
    });

    it("leaves past the side it goes to, where no neighbour shows", () => {
      expect(pastEdge(rect(50, 300, 275, 80), -1, 375).left).toBe(-275);
      expect(pastEdge(rect(50, 300, 275, 80), 1, 375).left).toBe(375);
    });

    it("plays with the hero in view and a picture on both films", () => {
      const way = { inView: true, pictures: true, pressed: true, scrolled: 0 };
      expect(goesAlong(way)).toBe(true);
      expect(goesAlong({ ...way, inView: false })).toBe(false);
      expect(goesAlong({ ...way, pictures: false })).toBe(false);
      expect(goesAlong({ ...way, pressed: false })).toBe(true);
      expect(goesAlong({ ...way, pressed: false, scrolled: 1.4 })).toBe(false);
      expect(goesAlong({ ...way, pressed: true, scrolled: 1.4 })).toBe(true);
    });
  });
});

describe("frontend/tests/motion/reveal", async () => {
  await isolate("frontend", []);
  const { KEPT, unitsOf } = await import("@/motion/effects/reveal");
  interface Node {
    name: string;
    height: number;
    kept?: boolean;
    words?: boolean;
    children?: Node[];
  }

  const holds = (node: Node): boolean =>
    (node.children ?? []).some((child) => child.kept || holds(child));

  const block: Block<Node> = {
    childrenOf: (node) => node.children ?? [],
    heightOf: (node) => node.height,
    isKept: (node) => Boolean(node.kept),
    holdsKept: holds,
    hasWords: (node) => Boolean(node.words),
  };

  const names = (node: Node) => unitsOf(node, block).map((one) => one.name);
  const leaf = (name: string, height = 100): Node => ({ name, height });

  describe("what comes in as one", () => {
    test("a block does, however tall", () =>
      expect(
        names({ name: "a", height: 9000, children: [leaf("b"), leaf("c")] }),
      ).toEqual(["a"]));

    test("words are never left behind", () =>
      expect(
        names({ name: "p", height: 900, words: true, children: [leaf("a")] }),
      ).toEqual(["p"]));

    test("what is kept stays, and nothing round it moves it", () =>
      expect(
        names({
          name: "a",
          height: 200,
          children: [leaf("b"), { name: "c", height: 100, kept: true }],
        }),
      ).toEqual(["b"]));

    test("a box without a box of its own is looked into", () =>
      expect(names({ name: "a", height: 0, children: [leaf("b")] })).toEqual([
        "b",
      ]));
  });

  describe("what a page's fade passes over", () => {
    test("a skeleton, but no picture that is still loading", () => {
      expect(KEPT).toContain("[data-loading]:not([data-part])");
      expect(KEPT).not.toMatch(/\[data-loading\](?!:not)/);
    });
  });
});

describe("frontend/tests/motion/scroll", async () => {
  await isolate("frontend", []);
  const { keepsWheel, returnTo, tripSeconds } =
    await import("@/motion/core/scroll");
  const box = { chains: true, height: 200, scrolled: 100, whole: 600 };

  describe("a box inside the page", () => {
    test("keeps the wheel while it can scroll that way", () => {
      expect(keepsWheel(box, 40)).toBe(true);
      expect(keepsWheel(box, -40)).toBe(true);
    });

    test("hands it to the page at either end", () => {
      expect(keepsWheel({ ...box, scrolled: 400 }, 40)).toBe(false);
      expect(keepsWheel({ ...box, scrolled: 0 }, -40)).toBe(false);
      expect(keepsWheel({ ...box, scrolled: 400 }, -40)).toBe(true);
    });

    test("keeps it at its ends too when it contains its scroll", () => {
      const contained = { ...box, chains: false };
      expect(keepsWheel({ ...contained, scrolled: 400 }, 40)).toBe(true);
      expect(keepsWheel({ ...contained, scrolled: 0 }, -40)).toBe(true);
    });

    test("never keeps it with nothing to scroll", () => {
      const short = { ...box, chains: false, scrolled: 0, whole: 201 };
      expect(keepsWheel(short, 40)).toBe(false);
    });
  });

  test("a longer trip takes longer, up to a point", () => {
    expect(tripSeconds(-300)).toBe(tripSeconds(300));
    expect(tripSeconds(1200)).toBeGreaterThan(tripSeconds(300));
    expect(tripSeconds(50_000)).toBe(tripSeconds(100_000));
  });

  describe("a page gone back to", () => {
    const heard = new Map<string, () => void>();
    let frames: (() => void)[] = [];
    const root = { scrollHeight: 1000 };
    const scrollTo = vi.fn();
    const frame = () => frames.splice(0).forEach((run) => run());

    beforeEach(() => {
      vi.useFakeTimers();
      heard.clear();
      frames = [];
      root.scrollHeight = 1000;
      scrollTo.mockClear();
      vi.stubGlobal("document", { documentElement: root });
      vi.stubGlobal("window", {
        addEventListener: (type: string, run: () => void) =>
          heard.set(type, run),
        innerHeight: 900,
        removeEventListener: (type: string) => heard.delete(type),
        scrollTo,
        scrollY: 0,
      });
      vi.stubGlobal("requestAnimationFrame", (run: () => void) =>
        frames.push(run),
      );
      vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    test("goes to its place once it is tall enough", () => {
      returnTo(1800);
      frame();
      expect(scrollTo).not.toHaveBeenCalled();
      root.scrollHeight = 3000;
      frame();
      expect(scrollTo).toHaveBeenCalledWith({ behavior: "instant", top: 1800 });
      expect(frames).toHaveLength(0);
      expect(heard.size).toBe(0);
    });

    test("stays where someone moves it first", () => {
      returnTo(1800);
      heard.get("wheel")?.();
      root.scrollHeight = 3000;
      frame();
      expect(scrollTo).not.toHaveBeenCalled();
    });

    test("is not waited for without end", () => {
      returnTo(1800);
      vi.advanceTimersByTime(3001);
      frame();
      expect(frames).toHaveLength(0);
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });
});

describe("frontend/tests/motion/slide", async () => {
  await isolate("frontend", []);
  const { edgeAt, seatIn } = await import("@/motion/choreography/slide");
  describe("where a slide stands", () => {
    test.each([
      [1440, 900],
      [2000, 1200],
      [375, 700],
    ])("in the middle of the foot of %i by %i", (width, height) => {
      const { height: tall, left, top, width: wide } = seatIn(width, height);
      expect(left + wide / 2).toBeCloseTo(width / 2);
      expect(wide / tall).toBeCloseTo(2 / 3);
      expect(top).toBeGreaterThan(height / 2);
      expect(top + tall).toBeLessThan(height);
    });
  });

  describe("the light going through it", () => {
    const steps = Array.from({ length: 101 }, (_, i) =>
      edgeAt(i / 100, 900, 54, 243),
    );

    test("has not come to it at the start", () =>
      expect(steps[0]).toBeLessThan(0));

    test("only ever climbs", () =>
      expect(steps.every((at, i) => !i || at >= steps[i - 1]!)).toBe(true));

    test("is through it before the first half is over", () =>
      expect(steps[50]).toBeGreaterThan(1.4));
  });
});

describe("frontend/tests/motion/veil", async () => {
  await isolate("frontend", []);
  const { memberOf } = await import("@/motion/choreography/veil");
  test("the tabs of a profile belong to one member", () => {
    expect(memberOf("/account/zara61/diary")).toBe("/account/zara61");
    expect(memberOf("/account")).toBeNull();
    expect(memberOf("/movie/350")).toBeNull();
  });
});

describe("frontend/tests/scripts/compress", async () => {
  await isolate("frontend", []);
  const { mkdtempSync, readdirSync, readFileSync, writeFileSync } =
    await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { brotliDecompressSync } = await import("node:zlib");
  const { compress } =
    await import("../frontend/scripts/generate/compress.mjs");
  describe("build compression", () => {
    it("writes a smaller brotli copy beside each text file only", () => {
      const folder = mkdtempSync(join(tmpdir(), "compress-"));
      const script = "const film = 1;\n".repeat(200);
      writeFileSync(join(folder, "app.js"), script);
      writeFileSync(join(folder, "poster.png"), script);
      writeFileSync(join(folder, "tiny.css"), "a{}");

      compress(folder);

      expect(readdirSync(folder).sort()).toEqual([
        "app.js",
        "app.js.br",
        "poster.png",
        "tiny.css",
      ]);
      expect(
        brotliDecompressSync(
          readFileSync(join(folder, "app.js.br")),
        ).toString(),
      ).toBe(script);
    });
  });
});

describe("frontend/tests/server/backend", async () => {
  await isolate("frontend", []);
  const { reads } = await import("../frontend/src/server/backend.server");
  const { inRequest, requestHeaders } =
    await import("../frontend/src/server/request");
  interface Films {
    getFilm: (id: number) => Promise<unknown>;
  }

  const within = <T>(module: typeof inRequest, read: () => T) =>
    module(
      { request: new Request("http://guffin.test") } as Parameters<
        typeof inRequest
      >[0],
      read as never,
    ) as T;

  describe("reads", () => {
    it("rejects outside a request instead of throwing at its caller", async () => {
      const asked = reads<Films>("film").getFilm(1);
      await expect(asked).rejects.toThrow("only be read in a loader");
    });
  });

  describe("inRequest", () => {
    it("is found by another copy of its module", async () => {
      vi.resetModules();
      const copy = await import("../frontend/src/server/request");
      expect(copy.inRequest).not.toBe(inRequest);
      expect(within(copy.inRequest, requestHeaders)).toBeInstanceOf(Headers);
    });
  });
});

describe("frontend/tests/structure", async () => {
  await isolate("frontend", []);
  const { existsSync, readdirSync, readFileSync, statSync } =
    await import("node:fs");
  const { basename, dirname, join } = await import("node:path");
  const { FEATURE_TIERS, LAYERS, SURFACES } =
    await import("../frontend/scripts/checks/layers.mjs");
  const root = process.cwd();
  const FEATURES = [...FEATURE_TIERS.flat(), SURFACES].sort();
  const ROLES: [RegExp, RegExp, string][] = [
    [
      /(^|\.)(actions|queries)\.ts$/,
      /^import type \{ \w+ as remote \} from "@guffin\/backend\//,
      "the backend's types",
    ],
  ];

  const entries = (dir: string) => readdirSync(join(root, dir)).sort();
  const isFolder = (path: string) => statSync(join(root, path)).isDirectory();

  function walk(dir: string, out: string[] = []): string[] {
    for (const entry of entries(dir)) {
      const path = `${dir}/${entry}`;
      if (isFolder(path)) walk(path, out);
      else out.push(path);
    }
    return out;
  }

  const files = walk("src/features");

  describe("the shape of src", () => {
    test("holds the layers and nothing else", () => {
      const folders = entries("src").filter((name) => isFolder(`src/${name}`));
      expect(folders).toEqual([...LAYERS].sort());
    });

    test("gives every feature a folder and a place in one tier", () => {
      expect(entries("src/features")).toEqual(FEATURES);
    });

    test("starts every file with what its role promises", () => {
      const wrong = files.flatMap((path) =>
        ROLES.filter(
          ([name, start]) =>
            name.test(basename(path)) &&
            !start.test(readFileSync(join(root, path), "utf8")),
        ).map(([, , promise]) => `${path} does not start with ${promise}`),
      );
      expect(wrong).toEqual([]);
    });

    test("names files in kebab-case, with the role after a dot", () => {
      const odd = files.filter(
        (path) => !/^[a-z0-9]+([-.][a-z0-9]+)*\.tsx?$/.test(basename(path)),
      );
      expect(odd).toEqual([]);
    });

    test("turns three files with one prefix into a folder", () => {
      const groups = new Map<string, string[]>();
      for (const path of files) {
        const [prefix] = basename(path).split(/[-.]/);
        const key = `${dirname(path)}/${prefix}`;
        groups.set(key, [...(groups.get(key) ?? []), basename(path)]);
      }
      const crowded = [...groups].filter(([, names]) => names.length > 2);
      expect(crowded).toEqual([]);
    });

    test("has no barrel in a feature and no relative import between two", () => {
      const wrong = files.filter((path) => {
        if (/^index\.tsx?$/.test(basename(path))) return true;
        const home = path.split("/").slice(0, 3).join("/");
        const source = readFileSync(join(root, path), "utf8");
        return [...source.matchAll(/from "(\.[^"]+)"/g)].some(
          ([, target]) => !join(dirname(path), target!).startsWith(`${home}/`),
        );
      });
      expect(wrong).toEqual([]);
    });
  });
});

describe("shared/address and input reading", async () => {
  await isolate("shared", []);
  const { sanitizeNextPath } =
    await import("@guffin/shared/features/auth/model");
  const params = await import("@guffin/shared/lib/params");
  const { compact, uniqueBy, uniqueById } =
    await import("@guffin/shared/lib/array");
  const { endpointOf } = await import("@guffin/shared/lib/endpoint");

  test("a way back stays on the site", () => {
    expect(sanitizeNextPath("/movie/550?tab=1")).toBe("/movie/550?tab=1");
    expect(sanitizeNextPath("  /account/ada  ")).toBe("/account/ada");
    for (const bad of [
      "//evil.test",
      "https://evil.test",
      "/\\evil.test",
      "account",
      "/a\nb",
      "",
      null,
      7,
    ])
      expect(sanitizeNextPath(bad), String(bad)).toBe("/account");
    expect(sanitizeNextPath("//evil.test", "/")).toBe("/");
  });

  test("an id is a plain positive number", () => {
    expect(params.parseId("550")).toBe(550);
    for (const bad of ["0", "-1", "05", "1.5", "1e3", "", "12345678901"])
      expect(params.parseId(bad), bad).toBeNull();
    expect(params.isUuid("0b6f7a4e-2c1d-4e5f-8a9b-0c1d2e3f4a5b")).toBe(true);
    expect(params.isUuid("0b6f7a4e")).toBe(false);
    expect(params.isUuid(5)).toBe(false);
  });

  test("a query value is read once, trimmed, and only if it is known", () => {
    expect(params.readParam({ q: ["  a ", "b"] }, "q")).toBe("a");
    expect(params.readParam(undefined, "q")).toBe("");
    const table = { title: 1 };
    expect(params.readKey({ s: "title" }, "s", table, "title")).toBe("title");
    expect(params.readKey({ s: "toString" }, "s", table, "title")).toBe(
      "title",
    );
    expect(params.readPageNumber({ page: "3" })).toBe(3);
    expect(params.readPageNumber({ page: "-3" })).toBe(1);
  });

  test("lists lose what is repeated or empty", () => {
    expect(
      uniqueById([
        { id: 1, n: "a" },
        { id: 1, n: "b" },
        { id: 2, n: "c" },
      ]).map((i) => i.n),
    ).toEqual(["a", "c"]);
    expect(uniqueBy(["aa", "ab", "bb"], (s) => s[0])).toEqual(["aa", "bb"]);
    expect(compact([0, "", null, undefined, false, "x"])).toEqual(["x"]);
  });

  test("an action is served under its name in kebab case", () => {
    expect(endpointOf("followUserAction")).toBe("follow-user");
    expect(endpointOf("getHoldFacts")).toBe("get-hold-facts");
  });
});

describe("shared/what pages are told of films, shelves and people", async () => {
  await isolate("shared", []);
  const movie = await import("@guffin/shared/features/movie/model");
  const library = await import("@guffin/shared/features/library/model");
  const { toPerson } = await import("@guffin/shared/features/follows/model");
  const company = await import("@guffin/shared/features/company/model");

  test("money is shown only when it was reported", () => {
    expect(movie.formatMoney(63_000_000)).toBe("$63M");
    expect(movie.formatMoney(1_500_000_000)).toBe("$1.5B");
    expect(movie.formatMoney(0)).toBeNull();
    expect(movie.formatMoney(null)).toBeNull();
    expect(movie.isReportedMoney(9_999)).toBe(false);
    expect(movie.isReportedMoney(10_000)).toBe(true);
  });

  test("a film is named with its year, and its directors once each", () => {
    expect(
      movie.movieTitleWithYear({ releaseYear: 1999, title: "Fight Club" }),
    ).toBe("Fight Club (1999)");
    expect(movie.movieTitleWithYear({ releaseYear: null, title: "Soon" })).toBe(
      "Soon",
    );
    const crew = [
      { id: 1, job: "Director" },
      { id: 1, job: "Director" },
      { id: 2, job: "Writer" },
    ];
    expect(movie.getDirectors({ credits: { crew } } as never)).toHaveLength(1);
    expect(movie.hasFilmStats(null)).toBe(false);
    expect(
      movie.hasFilmStats({ watched: 0, listed: 0, liked: 0 } as never),
    ).toBe(false);
    expect(
      movie.hasFilmStats({ watched: 0, listed: 1, liked: 0 } as never),
    ).toBe(true);
  });

  test("shelf filters take only what makes sense", () => {
    expect(
      library.readTitleFilters({ decade: "1990", genre: "18", q: "  la " }),
    ).toEqual({ decade: 1990, genre: 18, query: "la" });
    expect(library.readTitleFilters({ decade: "1995", genre: "-2" })).toEqual({
      decade: null,
      genre: null,
      query: "",
    });
    expect(library.readQuery({ q: "x".repeat(300) })).toHaveLength(
      library.QUERY_MAX,
    );
    expect(library.readMedia({ media: "series" })).toBe("series");
    expect(library.readMedia({ media: "other" })).toBe("movies");
    expect(library.readSeriesSegment({ show: "completed" })).toBe("completed");
    expect(library.readSeriesSegment({})).toBe("watching");
  });

  test("an empty shelf says why, and its fields show what is chosen", () => {
    const none = { decade: null, genre: null, query: "" };
    expect(library.emptyShelfMessage(none, "films", "Nothing yet")).toBe(
      "Nothing yet",
    );
    expect(
      library.emptyShelfMessage({ ...none, query: "up" }, "films", "-"),
    ).toBe("No films match “up”");
    expect(
      library.emptyShelfMessage({ ...none, genre: 18 }, "films", "-"),
    ).toBe("No films match these filters");
    const [genre, decade, order] = library.titleFields({
      facets: { decades: [1990], genres: [{ id: 18, label: "Drama" }] },
      fallback: "title",
      filters: { ...none, genre: 18 },
      sort: "added_desc",
      sorts: library.LIBRARY_SORTS,
    });
    expect([genre!.value, decade!.value, order!.value]).toEqual([
      "18",
      "any",
      "added_desc",
    ]);
    expect(decade!.options.map((o) => o.label)).toEqual([
      "Any decade",
      "1990s",
    ]);
    expect(order!.options).toHaveLength(
      Object.keys(library.LIBRARY_SORTS).length,
    );
  });

  test("a member without a display name goes by the username", () => {
    const row = {
      account_id: "1",
      avatar_url: null,
      display_name: "  ",
      username: "ada",
    };
    expect(toPerson(row)).toEqual({
      avatarUrl: null,
      displayName: "ada",
      id: "1",
      username: "ada",
    });
    expect(toPerson({ ...row, display_name: " Ada L " }).displayName).toBe(
      "Ada L",
    );
  });

  test("a studio's shows are listed as series", () => {
    const show = {
      id: 1,
      backdropPath: null,
      overview: null,
      posterPath: null,
      firstAirYear: 2008,
      title: "BB",
    };
    expect(company.companySeriesOf(show as never, 5)).toMatchObject({
      kind: "series",
      releaseYear: 2008,
      seasons: 5,
    });
    expect(
      company.companyFilmOf({ ...show, releaseYear: 1999 } as never),
    ).not.toHaveProperty("kind");
    expect(company.parseCompanyId("420")).toBe(420);
  });
});

describe("frontend/requests to the site", async () => {
  await isolate("frontend", []);
  const http = await import("@/lib/http");
  const { EVENT_TYPES, globalEvents } = await import("@omerdlw/core/events");
  const answer = (status: number, body: unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(body), { status })),
    );
  const heard: string[] = [];
  globalEvents.subscribe(EVENT_TYPES.API_ERROR, () => heard.push("error"));
  globalEvents.subscribe(EVENT_TYPES.API_UNAUTHORIZED, () =>
    heard.push("unauthorized"),
  );
  beforeEach(() => void heard.splice(0));
  afterEach(() => vi.unstubAllGlobals());

  test("gives back what was answered, and says JSON only with a body", async () => {
    answer(200, { a: 1 });
    expect(await http.requestJson("/x")).toEqual({ a: 1 });
    await http.sendJson("/x", "PATCH", { b: 2 });
    const calls = vi.mocked(fetch).mock.calls;
    expect(calls[0]![1]!.headers).toEqual({});
    expect(calls[1]![1]).toMatchObject({
      body: '{"b":2}',
      method: "PATCH",
      headers: { "content-type": "application/json" },
    });
  });

  test("throws the server's words with the status, and tells the page", async () => {
    answer(409, { error: "Taken" });
    await expect(http.requestJson("/x")).rejects.toMatchObject({
      message: "Taken",
      status: 409,
    });
    answer(500, {});
    await expect(http.requestJson("/x")).rejects.toThrow("status 500");
    expect(heard).toEqual(["error", "error"]);
  });

  test("stays quiet when asked to", async () => {
    answer(401, {});
    await expect(
      http.requestJson("/x", { notifyOnUnauthorized: false }),
    ).rejects.toThrow();
    await expect(
      http.requestJson("/x", { notifyOnError: false }),
    ).rejects.toThrow();
    expect(heard).toEqual([]);
    await expect(http.requestJson("/x")).rejects.toThrow();
    expect(heard).toEqual(["unauthorized"]);
  });

  test("shares one load while it is under way, and loads again after", async () => {
    let loads = 0;
    const load = http.shareInFlight(async () => ++loads);
    expect(await Promise.all([load(), load()])).toEqual([1, 1]);
    expect(await load()).toBe(2);
    const failing = http.shareInFlight(async () => {
      throw new Error(String(++loads));
    });
    await expect(failing()).rejects.toThrow("3");
    await expect(failing()).rejects.toThrow("4");
  });

  test("an aborted signal aborts the request with it", () => {
    const controller = new AbortController();
    const signal = http.withTimeout(controller.signal);
    expect(signal.aborted).toBe(false);
    controller.abort();
    expect(signal.aborted).toBe(true);
  });
});

describe("frontend/what the server says about itself", async () => {
  await isolate("frontend", []);
  const { securityHeaders } = await import("@/server/edge");
  const robots = await import("@/app/routes/files/robots");
  const manifest = await import("@/app/routes/files/manifest");
  const { existsSync } = await import("node:fs");

  test("no page may be framed, and eval is for development only", () => {
    const live = securityHeaders({ development: false });
    const dev = securityHeaders({ development: true });
    expect(live["X-Frame-Options"]).toBe("DENY");
    expect(live["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(live["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(live["Content-Security-Policy"]).toContain(
      "upgrade-insecure-requests",
    );
    expect(live["Content-Security-Policy"]).not.toContain("unsafe-eval");
    expect(dev["Content-Security-Policy"]).toContain("unsafe-eval");
    expect(dev["Content-Security-Policy"]).not.toContain(
      "upgrade-insecure-requests",
    );
  });

  test("robots are kept out of the api and crawlers for models out of all of it", async () => {
    const text = await robots.loader().text();
    expect(text).toMatch(/User-Agent: GPTBot\n[\s\S]*Disallow: \/\n/);
    expect(text).toContain("Disallow: /api/");
    expect(text).toContain("/sitemap.xml");
  });

  test("every icon the manifest names is there", async () => {
    const { icons } = (await manifest.loader().json()) as {
      icons: { src: string }[];
    };
    expect(icons.length).toBeGreaterThan(0);
    for (const { src } of icons)
      expect(existsSync(`public${src}`), src).toBe(true);
  });
});

describe("frontend/small rules of the interface", async () => {
  await isolate("frontend", []);
  const colour = await import("@/design/tokens/colour");
  const { getAuthCallbackUrl, getAuthErrorMessage } =
    await import("@/features/auth/client.model");
  const { cursorProps } = await import("@/motion/cursor/props");
  const { nounOf } = await import("@/features/search/scopes");

  test("colours are written from their parts", () => {
    expect(colour.hexRgb("#ff8000")).toEqual([1, 128 / 255, 0]);
    expect(colour.channels([1, 2, 3], 0.5)).toBe("rgb(1 2 3 / 0.5)");
    expect(colour.shade(0.2)).toBe("rgb(0 0 0 / 0.2)");
  });

  test("signing in comes back only to the site", () => {
    expect(
      new URL(getAuthCallbackUrl("/movie/1")).searchParams.get("next"),
    ).toBe("/movie/1");
    expect(
      new URL(getAuthCallbackUrl("//evil.test")).searchParams.get("next"),
    ).toBe("/account");
  });

  test("sign-in errors are told in plain words", () => {
    expect(getAuthErrorMessage({ name: "AbortError" })).toBe(
      "Passkey request was cancelled",
    );
    expect(getAuthErrorMessage({ code: "otp_expired" })).toContain("expired");
  });

  test("a cursor is described only by what was asked of it", () => {
    expect(cursorProps({})).toEqual({});
    expect(
      cursorProps({ mode: "drag", label: "Drag", frame: true, owned: false }),
    ).toEqual({
      "data-cursor": "drag",
      "data-cursor-frame": "",
      "data-cursor-label": "Drag",
    });
  });

  test("a search of everything finds results", () => {
    expect(nounOf("all")).toBe("results");
  });
});

describe("backend/guards at the door", async () => {
  await isolate("backend", []);
  const security = await import("#lib/security");
  const tmdb = await import("#lib/tmdb.transport");
  const { UserError } = await import("@omerdlw/core/utils");

  test("the client's address is taken from the nearest proxy", () => {
    const from = (headers: Record<string, string>) =>
      security.getClientIp(new Request("http://x.test", { headers }));
    expect(
      from({ "cf-connecting-ip": "1.1.1.1", "x-real-ip": "2.2.2.2" }),
    ).toBe("1.1.1.1");
    expect(from({ "x-forwarded-for": "3.3.3.3, 4.4.4.4" })).toBe("3.3.3.3");
    expect(from({})).toBe("127.0.0.1");
  });

  test("a minute's allowance runs out and comes back", async () => {
    vi.useFakeTimers();
    for (const left of [1, 0])
      expect(await security.checkRateLimit("k", 2)).toMatchObject({
        success: true,
        remaining: left,
      });
    expect((await security.checkRateLimit("k", 2)).success).toBe(false);
    expect((await security.checkRateLimit("other", 2)).success).toBe(true);
    vi.advanceTimersByTime(60_001);
    expect((await security.checkRateLimit("k", 2)).success).toBe(true);
    vi.useRealTimers();
  });

  test("only a user's error is told as it is", async () => {
    const said = security.apiErrorResponse(new UserError("No such list", 404));
    expect(said.status).toBe(404);
    expect(await said.json()).toEqual({ error: "No such list" });
    const hidden = security.apiErrorResponse(new Error("password is hunter2"), {
      fallback: "Failed",
    });
    expect(hidden.status).toBe(500);
    expect(await hidden.json()).toEqual({ error: "Failed" });
  });

  test("TMDB is not asked with input it would refuse", () => {
    expect(tmdb.checkId(5, "Movie")).toBeNull();
    for (const bad of [0, -1, 1.5, "5"])
      expect(tmdb.checkId(bad, "Movie")?.message).toBe(
        "Movie id must be a positive integer",
      );
    expect(tmdb.checkLanguage("en-US")).toBeNull();
    expect(tmdb.checkLanguage("english")?.kind).toBe("invalid_request");
    expect(tmdb.checkPage(0)).not.toBeNull();
    expect(tmdb.checkPage(1)).toBeNull();
    expect(tmdb.checkSearchInput("  la   la  ", 1, "en")).toEqual({
      query: "la la",
    });
    expect(tmdb.checkSearchInput("   ", 1, "en")).toHaveProperty("error");
    expect(tmdb.checkSearchInput("x".repeat(1000), 1, "en")).toHaveProperty(
      "error",
    );
  });
});

if (process.env.DB) {
  const docker = (...args: string[]) =>
    execFileSync("docker", args, { encoding: "utf8" }).trim();

  async function connect(url: string): Promise<pg.Client> {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const client = new pg.Client({ connectionString: url });
      client.on("error", () => {});
      try {
        await client.connect();
        await client.query("select 1");
        return client;
      } catch {
        await client.end().catch(() => {});
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
    throw new Error("The test database did not start");
  }

  async function migrate(client: pg.Client) {
    const { entries } = JSON.parse(
      readFileSync(new URL("meta/_journal.json", MIGRATIONS), "utf8"),
    ) as { entries: { tag: string }[] };
    for (const { tag } of entries) {
      const text = readFileSync(new URL(`${tag}.sql`, MIGRATIONS), "utf8");
      await client.query(`begin; ${text}\n; commit`);
      await client.query("reset all");
    }
  }

  const id = docker(
    "run",
    "--rm",
    "-d",
    "-p",
    "127.0.0.1::5432",
    "-e",
    "POSTGRES_PASSWORD=test",
    "-e",
    "POSTGRES_DB=guffin_test",
    "postgres:18",
  );
  afterAll(() => void docker("rm", "-f", id));
  const port = docker("port", id, "5432/tcp").split(":").at(-1);
  const databaseUrl = `postgres://postgres:test@127.0.0.1:${port}/guffin_test`;
  const client = await connect(databaseUrl);
  await migrate(client);
  await client.end();
  process.env.DATABASE_URL = databaseUrl;
  ENV.DATABASE_URL = databaseUrl;

  async function dbSetup() {
    const { admin, viewer } = await import("#lib/db");
    const asViewer = viewer;
    async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(
      text: string,
      values: unknown[] = [],
    ): Promise<T[]> {
      const client = new pg.Client({ connectionString: databaseUrl });
      await client.connect();
      try {
        return (await client.query<T>(text, values)).rows;
      } finally {
        await client.end();
      }
    }

    async function newAccount(): Promise<string> {
      const id = randomUUID();
      await sql(
        "insert into auth_users (id, name, email) values ($1, 'A', $2)",
        [id, `${id}@guffin.test`],
      );
      return id;
    }

    let next = 1000;
    const film = (over: Record<string, unknown> = {}) => ({
      backdropPath: null,
      payload: { genre_ids: [18] },
      posterPath: "/p.jpg",
      releaseDate: "2016-12-01",
      title: "La La Land",
      tmdbId: ++next,
      ...over,
    });

    const series = (over: Record<string, unknown> = {}) => ({
      backdropPath: null,
      firstAirDate: "2011-04-17",
      payload: { genre_ids: [18] },
      posterPath: "/g.jpg",
      title: "Game of Thrones",
      tmdbId: ++next,
      ...over,
    });

    async function rows(tables: readonly string[], id: string, tmdbId: number) {
      const out: Record<string, unknown[]> = {};
      for (const table of tables) {
        out[table] = (
          await sql<{ row: unknown }>(
            `select to_jsonb(t) as row from ${table} t
         where account_id = $1 and tmdb_id = $2 order by to_jsonb(t)::text`,
            [id, tmdbId],
          )
        ).map(({ row }) => row);
      }
      return out;
    }

    async function filmRows(
      id: string,
      tmdbId: number,
    ): Promise<Record<string, unknown>> {
      const [stats] = await sql(
        `select watched_count, liked_count, watchlist_count, reviews_count, ratings
     from film_stats where tmdb_id = $1`,
        [tmdbId],
      );
      return {
        ...(await rows(
          [
            "account_watched",
            "account_diary",
            "account_likes",
            "account_watchlist",
            "reviews",
            "account_activity",
          ],
          id,
          tmdbId,
        )),
        stats,
      };
    }

    const seriesRows = (id: string, tmdbId: number) =>
      rows(
        [
          "account_series",
          "account_series_diary",
          "account_series_likes",
          "account_series_ratings",
          "account_series_reviews",
          "account_series_watchlist",
        ],
        id,
        tmdbId,
      );

    return {
      admin,
      asViewer,
      uuid: randomUUID,
      sql,
      newAccount,
      film,
      series,
      filmRows,
      seriesRows,
    };
  }

  describe("backend/tests/account.delete.db", async () => {
    await isolate("backend", []);
    const { mkdtemp, readdir } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { newAccount, sql } = await dbSetup();
    const root = await mkdtemp(join(tmpdir(), "guffin-media-"));
    let cwd: { mockRestore(): void };
    beforeAll(() => {
      cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
    });
    const { removeAccount } = await import("#features/account");
    const { mediaBucket } = await import("#lib/storage");

    let gone: string;
    let stays: string;

    beforeAll(async () => {
      gone = await newAccount();
      stays = await newAccount();
      const bucket = await mediaBucket();
      for (const id of [gone, stays])
        for (const kind of ["avatar", "background"])
          await bucket.put(`${kind}/${id}/a.webp`, new Uint8Array([1]), {
            httpMetadata: { cacheControl: "", contentType: "" },
          });
      await sql(
        "insert into taste_built (account_id) values ($1::uuid), ($2::uuid)",
        [gone, stays],
      );
      await sql(
        `insert into taste_neighbors (account_id, neighbor_id, score, shared)
     values ($1, $2, 1, 1), ($2, $1, 1, 1)`,
        [gone, stays],
      );
    });
    afterAll(() => cwd.mockRestore());

    test("an account goes with its pictures and what was reckoned from it", async () => {
      await removeAccount(gone);
      for (const kind of ["avatar", "background"])
        expect(await readdir(join(root, ".media", kind))).toEqual([stays]);
      expect(await sql("select 1 from accounts where id = $1", [gone])).toEqual(
        [],
      );
      expect(await sql("select 1 from taste_neighbors")).toEqual([]);
      expect(await sql("select account_id from taste_built")).toEqual([
        { account_id: stays },
      ]);
    });

    test("nothing that is no account's id is taken for a folder", async () => {
      await expect(removeAccount("..")).rejects.toThrow();
      expect(await readdir(join(root, ".media", "avatar"))).toEqual([stays]);
    });
  });

  describe("backend/tests/account.pictures.db", async () => {
    await isolate("backend", []);
    const { randomUUID } = await import("node:crypto");
    const { mediaUrl } = await import("@guffin/shared/features/settings/media");
    const { updateAccount } = await import("#features/account");
    const { asViewer, newAccount, sql } = await dbSetup();
    async function save(avatarUrl: string) {
      const id = await newAccount();
      await sql("update accounts set username = $2 where id = $1", [
        id,
        `u${id.slice(0, 8)}`,
      ]);
      const { account } = await updateAccount({
        input: { avatarUrl },
        session: asViewer(id),
        userId: id,
      });
      return account.avatarUrl;
    }

    test("a picture kept on this site can be put on a profile", async () => {
      const url = mediaUrl(`avatar/${randomUUID()}/${randomUUID()}.jpg`);
      expect(await save(url)).toBe(url);
    });

    test("a picture from another site still can", async () => {
      expect(await save("https://example.com/a.jpg")).toBe(
        "https://example.com/a.jpg",
      );
    });

    test("any other path is turned away", async () => {
      await expect(save("/account/settings")).rejects.toThrow();
    });
  });

  describe("backend/tests/diary.db", async () => {
    const state = now(() => ({ account: "" }));
    await isolate("backend", [
      [
        "#lib/auth",
        async (original) => ({
          ...(await original<object>()),
          getOptionalUser: async () => ({ id: state.account }),
          requireUser: async () => ({ id: state.account }),
        }),
      ],
      [
        "#lib/tmdb",
        async (original) => {
          const details = async () => ({
            data: {
              backdropPath: null,
              firstAirDate: "2025-07-11",
              genres: [],
              originalTitle: null,
              posterPath: null,
              seasons: [{ episodes: SEASON, number: 1 }],
              title: "Dexter: Resurrection",
            },
            success: true,
          });
          return {
            ...(await original<object>()),
            getAiredEpisodes: async () =>
              Array.from({ length: SEASON }, (_, at) => ({
                airDate: `2025-08-${String(at + 1).padStart(2, "0")}`,
                episode: at + 1,
                season: 1,
              })),
            getAmbientPalette: async () => null,
            getAnySeriesDetails: details,
            getSeriesDetails: details,
          };
        },
      ],
    ]);
    const { getDiaryMonth, getSeriesDiaryMonth } =
      await import("#features/diary");
    const { seriesActions } = await import("#features/log");
    const { asViewer, newAccount, seriesRows, sql } = await dbSetup();
    const SEASON = 10;
    const SHOW = 219_937;

    const {
      restartSeriesAction,
      setSeriesMarkDayAction,
      setSeriesProgressAction,
      undoSeriesProgressAction,
    } = seriesActions;

    const diary = async () =>
      (
        (await seriesRows(state.account, SHOW)).account_series_diary as {
          episode_number: number;
          watched_on: string;
        }[]
      ).map((row) => [row.episode_number, row.watched_on]);

    const month = (of: string | null) => ({
      accountId: state.account,
      month: of,
      session: asViewer(state.account),
    });

    async function markSeason(watchedOn: string | null) {
      const result = await setSeriesProgressAction(
        SHOW,
        { kind: "season", season: 1 },
        watchedOn,
      );
      if (!result.success) throw new Error(result.error);
      return result;
    }

    beforeEach(async () => {
      state.account = await newAccount();
    });

    describe("the day of the mark just made", () => {
      test("is put on it, moved and taken off again without a second entry", async () => {
        const { diaryId, log } = await markSeason(null);
        expect(log.completed).toBe(true);
        expect(diaryId).toBeNull();
        expect(await diary()).toEqual([]);

        const dated = await setSeriesMarkDayAction(SHOW, null, "2026-08-14");
        if (!dated.success) throw new Error(dated.error);
        expect(await diary()).toEqual([[SEASON, "2026-08-14"]]);

        const moved = await setSeriesMarkDayAction(
          SHOW,
          dated.diaryId,
          "2026-08-20",
        );
        expect(moved).toMatchObject({ diaryId: dated.diaryId, success: true });
        expect(await diary()).toEqual([[SEASON, "2026-08-20"]]);

        const bare = await setSeriesMarkDayAction(SHOW, dated.diaryId, null);
        expect(bare).toMatchObject({ diaryId: null, success: true });
        expect(await diary()).toEqual([]);
      });

      test("is never before the episode came out, nor ahead of today", async () => {
        const { diaryId } = await markSeason("2026-08-14");
        for (const day of ["2025-08-09", "2999-01-01"]) {
          expect(
            await setSeriesMarkDayAction(SHOW, diaryId, day),
          ).toMatchObject({
            success: false,
          });
        }
        expect(await diary()).toEqual([[SEASON, "2026-08-14"]]);
      });

      test("goes when the mark is undone", async () => {
        const { restore } = await markSeason(null);
        const dated = await setSeriesMarkDayAction(SHOW, null, "2026-08-14");
        if (!dated.success) throw new Error(dated.error);
        await undoSeriesProgressAction(SHOW, restore!, dated.diaryId);
        expect(await diary()).toEqual([]);
      });

      test("is not that of another account's mark", async () => {
        const { diaryId } = await markSeason("2026-08-14");
        const owner = state.account;
        state.account = await newAccount();
        expect(
          await setSeriesMarkDayAction(SHOW, diaryId, "2026-08-20"),
        ).toMatchObject({ success: false });
        await setSeriesMarkDayAction(SHOW, diaryId, null);
        state.account = owner;
        expect(await diary()).toEqual([[SEASON, "2026-08-14"]]);
      });
    });

    describe("an episode that goes back to unwatched", () => {
      const mark = async (episode: number, watchedOn: string) => {
        const result = await setSeriesProgressAction(
          SHOW,
          { episode, kind: "episode", season: 1 },
          watchedOn,
        );
        if (!result.success) throw new Error(result.error);
      };
      const unmark = async (episode: number) => {
        const result = await setSeriesProgressAction(SHOW, {
          episode,
          kind: "unmark",
          season: 1,
        });
        if (!result.success) throw new Error(result.error);
        return result;
      };
      const restart = async () => {
        const result = await restartSeriesAction(SHOW);
        if (!result.success) throw new Error(result.error);
      };

      test("leaves the diary, with the ones after it", async () => {
        await mark(2, "2026-08-14");
        await mark(5, "2026-08-15");
        await mark(7, "2026-08-16");
        await unmark(4);
        expect(await diary()).toEqual([[2, "2026-08-14"]]);
      });

      test("is not there twice once it is watched again", async () => {
        await mark(3, "2026-08-14");
        await unmark(3);
        await mark(3, "2026-08-15");
        expect(await diary()).toEqual([[3, "2026-08-15"]]);
      });

      test("comes back as it was, and only once, when that is undone", async () => {
        await mark(2, "2026-08-14");
        await mark(5, "2026-08-15");
        const before = await seriesRows(state.account, SHOW);
        const { restore } = await unmark(1);
        expect(await diary()).toEqual([]);
        for (let time = 0; time < 2; time += 1) {
          const undone = await undoSeriesProgressAction(SHOW, restore!, null);
          expect(undone.success).toBe(true);
        }
        const kept = (rows: Record<string, unknown[]>) =>
          (rows.account_series_diary as Record<string, unknown>[])
            .map(({ created_at: _created, watched_at, ...row }) => ({
              ...row,
              watched_at: new Date(String(watched_at)).toISOString(),
            }))
            .sort((a, b) => a.watched_at.localeCompare(b.watched_at));
        expect(kept(await seriesRows(state.account, SHOW))).toEqual(
          kept(before),
        );
      });

      test("stays in the diary of the viewings before", async () => {
        await mark(SEASON, "2026-08-01");
        await restart();
        await mark(SEASON, "2026-09-01");
        await unmark(SEASON);
        expect(await diary()).toEqual([[SEASON, "2026-08-01"]]);

        await mark(SEASON, "2026-09-02");
        await restart();
        await mark(4, "2026-10-01");
        await mark(SEASON, "2026-10-02");
        await unmark(1);
        expect((await diary()).sort()).toEqual([
          [SEASON, "2026-08-01"],
          [SEASON, "2026-09-02"],
        ]);
      });
    });

    describe("the diary", () => {
      test("shows a season marked at once as finished on its day", async () => {
        await markSeason("2026-08-14");
        const { journeys } = await getSeriesDiaryMonth(month(null));
        expect(journeys?.[0]?.seasons).toEqual([
          {
            before: [1, 2, 3, 4, 5, 6, 7, 8, 9],
            finishedOn: "2026-08-14",
            now: [10],
            season: 1,
            total: 10,
            undated: 9,
          },
        ]);
      });

      test("steps over the months with nothing in them", async () => {
        for (const [id, day] of [
          [238, "1980-03-02"],
          [313_369, "2026-11-30"],
          [77_338, "2026-12-01"],
        ]) {
          await sql(
            "insert into account_diary (account_id, tmdb_id, title, watched_on) values ($1, $2, 'A film', $3)",
            [state.account, id, day],
          );
        }
        const steps = async (of: string | null) => {
          const {
            month: shown,
            next,
            previous,
          } = await getDiaryMonth(month(of));
          return [previous, shown, next];
        };
        expect(await steps(null)).toEqual(["2026-11", "2026-12", null]);
        expect(await steps("2026-11")).toEqual([
          "1980-03",
          "2026-11",
          "2026-12",
        ]);
        expect(await steps("1980-03")).toEqual([null, "1980-03", "2026-11"]);
        expect(await steps("2001-01")).toEqual([
          "1980-03",
          "2001-01",
          "2026-11",
        ]);
      });

      test("opens empty on this month", async () => {
        expect(await getDiaryMonth(month(null))).toMatchObject({
          entries: [],
          month: new Date().toISOString().slice(0, 7),
          next: null,
          previous: null,
        });
      });
    });
  });

  describe("backend/tests/feed.extras.db", async () => {
    const signedIn = now(() => ({ id: null as string | null }));
    await isolate("backend", [
      [
        "#lib/auth",
        async (original) => ({
          ...(await original<object>()),
          getOptionalUser: async () =>
            signedIn.id ? { id: signedIn.id } : null,
          getViewerSession: async () => asViewer(signedIn.id),
        }),
      ],
    ]);
    const { readFeedExtras } = await import("#features/feed.extras");
    const { asViewer, newAccount, sql, uuid } = await dbSetup();
    let round = 0;
    let reader: string;
    let friends: string[];

    const member = async (name: string) => {
      const id = await newAccount();
      await sql("update accounts set username = $2 where id = $1", [id, name]);
      return id;
    };

    const extras = (viewerId: string | null = reader) => {
      signedIn.id = viewerId;
      return readFeedExtras({ session: asViewer(viewerId), viewerId });
    };

    const watched = (id: string, daysAgo = 1, type = "WATCH_DIARY_LOGGED") =>
      sql(
        `insert into account_activity (account_id, type, tmdb_id, payload, dedupe_key, created_at)
     values ($1, $2, 693134, $3, $4, now() - $5::integer * interval '1 day')`,
        [
          id,
          type,
          {
            poster_path: "/dune.jpg",
            release_date: "2024-02-27",
            title: "Dune",
          },
          uuid(),
          daysAgo,
        ],
      );

    const says = async (id: string, tmdbId = 693134, hoursAgo = 1) => {
      const postId = uuid();
      await sql(
        `insert into posts (id, account_id, content, created_at)
     values ($1, $2, 'Hello', now() - $3::integer * interval '1 hour')`,
        [postId, id, hoursAgo],
      );
      await sql(
        "insert into post_tags (post_id, kind, tmdb_id, name) values ($1, 'movie', $2, 'Dune')",
        [postId, tmdbId],
      );
    };

    beforeEach(async () => {
      await sql("delete from posts");
      round += 1;
      reader = await member(`extrareader${round}`);
      friends = [];
      for (const n of [1, 2, 3]) {
        const id = await member(`extrafriend${round}n${n}`);
        friends.push(id);
        await sql(
          "insert into account_follows (follower_id, following_id, status) values ($1, $2, 'accepted')",
          [reader, id],
        );
      }
    });

    test("two friends who watched a film this week are one line", async () => {
      await watched(friends[0]!);
      await watched(friends[0]!, 2, "WATCHED_ADDED");
      await watched(friends[1]!);
      const found = (await extras()).friends;
      expect(found).toEqual([
        expect.objectContaining({
          friends: 2,
          id: 693134,
          media: "movie",
          posterPath: "/dune.jpg",
          title: "Dune",
          year: 2024,
        }),
      ]);
      expect(found[0]!.faces).toHaveLength(2);
    });

    test("one friend alone, one last month, or one who only liked it make no line", async () => {
      await watched(friends[0]!);
      await watched(friends[1]!, 30);
      await watched(friends[2]!, 1, "LIKED_ADDED");
      expect((await extras()).friends).toEqual([]);
    });

    test("someone muted is not counted among friends", async () => {
      await watched(friends[0]!);
      await watched(friends[1]!);
      await sql(
        "insert into account_mutes (muter_id, muted_id) values ($1, $2)",
        [reader, friends[1]],
      );
      expect((await extras()).friends).toEqual([]);
    });

    test("a title several people post about is a topic, one person's is not", async () => {
      for (const id of friends) await says(id);
      await says(friends[0]!, 2);
      await says(friends[0]!, 2);
      expect((await extras()).topics).toMatchObject({
        period: "week",
        titles: [{ id: 693134, media: "movie", people: 3, title: "Dune" }],
      });
    });

    test("with enough of them today, older talk is left out", async () => {
      for (const title of [1, 2, 3])
        for (const id of friends) await says(id, title);
      for (const id of friends) await says(id, 4, 72);
      const { topics } = await extras();
      expect(topics.period).toBe("today");
      expect(topics.titles.map(({ id }) => id).sort()).toEqual([1, 2, 3]);
    });

    test("a private account's posts make no topic, even for its followers", async () => {
      await says(friends[0]!);
      await says(friends[1]!);
      await sql("update accounts set is_private = true where id = $1", [
        friends[1],
      ]);
      expect((await extras()).topics.titles).toEqual([]);
    });

    test("a guest has topics and no friends", async () => {
      await watched(friends[0]!);
      await watched(friends[1]!);
      await says(friends[0]!);
      await says(friends[1]!);
      const found = await extras(null);
      expect(found.friends).toEqual([]);
      expect(found.topics.titles).toHaveLength(1);
    });
  });

  describe("backend/tests/moderation.db", async () => {
    const signedIn = now(() => ({ id: null as string | null }));
    const mailed = now(() => [] as { text: string }[]);
    await isolate("backend", [
      [
        "#lib/auth",
        async (original) => ({
          ...(await original<object>()),
          getOptionalUser: async () =>
            signedIn.id ? { id: signedIn.id } : null,
          getViewerSession: async () => asViewer(signedIn.id),
          requireUser: async () => ({ id: signedIn.id }),
        }),
      ],
      [
        "#lib/email",
        async (original) => ({
          ...(await original<object>()),
          sendEmail: async (message: { text: string }) =>
            void mailed.push(message),
        }),
      ],
      [
        "#lib/security",
        async (original) => ({
          ...(await original<object>()),
          checkRateLimit: async () => ({ success: true }),
        }),
      ],
    ]);
    const { mkdtemp } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { default: sharp } = await import("sharp");
    const { asViewer, newAccount, sql, uuid } = await dbSetup();
    process.chdir(await mkdtemp(join(tmpdir(), "guffin-moderation-")));
    const { actions: moderation, reads } = await import("#features/moderation");
    const { actions: posts } = await import("#features/posts");
    const { uploadPicture } = await import("#features/posts.media");
    const { actions: safety } = await import("#features/safety");
    const { mediaBucket } = await import("#lib/storage");

    let round = 0;
    let author: string;
    let moderator: string;
    let reader: string;

    const as = <T>(id: string | null, work: () => Promise<T>): Promise<T> => {
      signedIn.id = id;
      return work();
    };

    const upload = async (id: string) =>
      uploadPicture(
        id,
        new Request("http://guffin.test/", {
          body: new Uint8Array(
            await sharp({
              create: { background: "#a33", channels: 3, height: 9, width: 9 },
            })
              .png()
              .toBuffer(),
          ),
          method: "POST",
        }),
      );

    const send = (id: string, over: Partial<PostDraft> = {}) =>
      as(id, () =>
        posts.createPostAction(
          {
            attachment: null,
            content: "Hello",
            isSpoiler: false,
            media: [],
            parentId: null,
            tags: [],
            ...over,
          },
          uuid(),
        ),
      );

    async function post(id: string, over?: Partial<PostDraft>) {
      const sent = await send(id, over);
      if (!sent.success) throw new Error(String(sent.error));
      return sent.post;
    }

    const report = (
      postId: string,
      reason: "copyright" | "explicit" = "explicit",
    ) =>
      as(reader, () =>
        safety.reportAction(author, { details: "Look", postId, reason }),
      );
    const reports = () =>
      sql<{ id: string; status: string }>(
        "select id, status from account_reports where account_id = $1",
        [author],
      );
    const suspend = (id: string) =>
      as(moderator, () => moderation.suspendAccountAction(id, "Spam"));

    const HELD = { error: "Your account can't post right now", success: false };

    beforeEach(async () => {
      round += 1;
      await sql("delete from account_reports");
      const member = async (name: string) => {
        const id = await newAccount();
        await sql("update accounts set username = $2 where id = $1", [
          id,
          `${name}${round}`,
        ]);
        return id;
      };
      [author, moderator, reader] = [
        await member("writer"),
        await member("keeper"),
        await member("watcher"),
      ];
      await sql("insert into moderators (account_id) values ($1)", [moderator]);
    });

    test("a report of a post is kept once and mailed with its link", async () => {
      mailed.length = 0;
      vi.stubEnv("REPORTS_EMAIL", "reports@guffin.test");
      const { id } = await post(author);
      expect(await report(id)).toMatchObject({ success: true });
      await vi.waitFor(() => expect(mailed).toHaveLength(1));
      expect(await report(id, "copyright")).toMatchObject({ success: true });
      vi.unstubAllEnvs();
      expect(await reports()).toHaveLength(1);
      expect(mailed[0]!.text).toContain(`/post/${id}`);
      expect(mailed[0]!.text).toContain(`a post by @writer${round}`);
    });

    test("a post can't be pinned on someone who did not write it", async () => {
      const { id } = await post(moderator);
      expect(await report(id)).toMatchObject({ success: false });
    });

    test("a member sees no moderation page and can take no decision", async () => {
      const { id } = await post(author);
      await report(id);
      const [open] = await reports();
      for (const who of [null, reader])
        expect(await as(who, () => reads.getModeration())).toBeNull();
      const refused = { error: "That page is no longer there", success: false };
      for (const work of [
        () => moderation.removePostAction(id, ""),
        () => moderation.dismissReportAction(open!.id),
        () => moderation.suspendAccountAction(author, ""),
        () => moderation.restoreAccountAction(author),
      ])
        expect(await as(reader, work)).toMatchObject(refused);
      expect(await reports()).toMatchObject([{ status: "open" }]);
      await expect(
        asViewer(reader).db.execute("select * from moderators"),
      ).rejects.toThrow();
    });

    test("removing hides the post, deletes its files and closes its reports", async () => {
      const picture = await upload(author);
      const { id } = await post(author, {
        media: [{ alt: "", id: picture.id }],
      });
      await report(id);
      expect(
        await as(moderator, () => moderation.removePostAction(id, "Nude")),
      ).toMatchObject({ success: true });
      expect(await sql("select 1 from posts where id = $1", [id])).toEqual([]);
      expect(await reports()).toMatchObject([{ status: "resolved" }]);
      const key = picture.url.replace("/media/", "");
      await vi.waitFor(async () =>
        expect(await (await mediaBucket()).get(key)).toBeNull(),
      );
      expect(
        await sql(
          "select action, note, content, moderator_id from moderation_actions where post_id = $1",
          [id],
        ),
      ).toEqual([
        {
          action: "remove",
          content: "Hello",
          moderator_id: moderator,
          note: "Nude",
        },
      ]);
    });

    test("the author is told, without a name", async () => {
      const { id } = await post(author);
      await as(moderator, () =>
        moderation.removePostAction(id, "Private note"),
      );
      const told = await sql<{ actor_id: null; payload: object }>(
        "select actor_id, payload from notifications where user_id = $1 and type = 'POST_REMOVED'",
        [author],
      );
      expect(told).toMatchObject([{ actor_id: null }]);
      expect(JSON.stringify(told)).not.toContain("Private note");
    });

    test("a private account's reported post can be read and removed", async () => {
      const { id } = await post(author, { content: "Hidden" });
      await report(id);
      await sql("update accounts set is_private = true where id = $1", [
        author,
      ]);
      const page = await as(moderator, () => reads.getModeration());
      expect(page?.reports).toMatchObject([
        {
          account: { id: author, suspended: false },
          href: `/post/${id}`,
          post: { content: "Hidden", id },
          reporter: `watcher${round}`,
          subject: "post",
        },
      ]);
      expect(
        await as(moderator, () => moderation.removePostAction(id, "")),
      ).toMatchObject({ success: true });
    });

    test("a report can be dismissed, and the post stays", async () => {
      const { id } = await post(author);
      await report(id);
      const [open] = await reports();
      await as(moderator, () => moderation.dismissReportAction(open!.id));
      expect(await reports()).toMatchObject([{ status: "dismissed" }]);
      expect(await sql("select 1 from posts where id = $1", [id])).toHaveLength(
        1,
      );
    });

    test("a suspended member reads but cannot post, answer, like, edit or upload", async () => {
      const mine = await post(author);
      const theirs = await post(reader);
      expect(await suspend(author)).toMatchObject({ success: true });
      expect(await send(author)).toMatchObject(HELD);
      expect(await send(author, { parentId: theirs.id })).toMatchObject(HELD);
      expect(
        await as(author, () => posts.setPostLikeAction(theirs.id, true)),
      ).toMatchObject(HELD);
      expect(
        await as(author, () => posts.editPostAction(mine.id, "New")),
      ).toMatchObject(HELD);
      await expect(upload(author)).rejects.toMatchObject({
        message: HELD.error,
        status: 403,
      });
      const read = await as(author, () =>
        posts.getFeedPageAction("for-you", null),
      );
      expect(read).toMatchObject({ success: true });
      expect(
        await as(author, () => posts.deletePostAction(mine.id)),
      ).toMatchObject({ success: true });
    });

    test("a suspended member's answered post can still be removed", async () => {
      const { id } = await post(author);
      await post(reader, { parentId: id });
      await suspend(author);
      expect(
        await as(moderator, () => moderation.removePostAction(id, "")),
      ).toMatchObject({ success: true });
      expect(
        await sql("select content from posts where id = $1", [id]),
      ).toEqual([{ content: "" }]);
    });

    test("reactivating one's account does not end a suspension", async () => {
      await suspend(author);
      await sql("update accounts set is_active = false where id = $1", [
        author,
      ]);
      await sql("update accounts set is_active = true where id = $1", [author]);
      expect(await send(author)).toMatchObject(HELD);
    });

    test("restoring lets them post again", async () => {
      await suspend(author);
      const page = await as(moderator, () => reads.getModeration());
      expect(page?.suspended.map(({ id }) => id)).toContain(author);
      await as(moderator, () => moderation.restoreAccountAction(author));
      expect(await send(author)).toMatchObject({ success: true });
    });

    test("a moderator cannot be suspended", async () => {
      expect(await suspend(moderator)).toMatchObject({
        error: "A moderator can't be suspended",
      });
      expect(await send(moderator)).toMatchObject({ success: true });
    });

    test("every decision says who took it", async () => {
      const { id } = await post(author);
      await report(id);
      const [open] = await reports();
      await as(moderator, () => moderation.dismissReportAction(open!.id));
      await suspend(author);
      await suspend(author);
      await as(moderator, () => moderation.restoreAccountAction(author));
      await as(moderator, () => moderation.removePostAction(id, ""));
      expect(
        await sql(
          "select action, moderator_id from moderation_actions where account_id = $1 order by created_at",
          [author],
        ),
      ).toEqual(
        ["dismiss", "suspend", "restore", "remove"].map((action) => ({
          action,
          moderator_id: moderator,
        })),
      );
    });
  });

  describe("backend/tests/notifications.db", async () => {
    await isolate("backend", []);
    const {
      countUnread,
      deleteNotifications,
      getNotifications,
      markNotificationsRead,
    } = await import("#features/notifications");
    const { asViewer, newAccount, sql } = await dbSetup();
    let mine: string;
    let theirs: string;

    const notify = (userId: string, title: string, at: string) =>
      sql(
        `insert into notifications (user_id, type, payload, created_at)
     values ($1, 'SYSTEM_ANNOUNCEMENT', jsonb_build_object('title', $2::text), $3)`,
        [userId, title, at],
      );
    const titles = async (userId: string) =>
      (await getNotifications(asViewer(userId), userId)).map(
        ({ payload }) => (payload as { title: string }).title,
      );

    beforeEach(async () => {
      mine = await newAccount();
      theirs = await newAccount();
      await notify(mine, "old", "2026-12-01T10:00:00.123456Z");
      await notify(mine, "seen", "2026-12-02T10:00:00.654321Z");
      await notify(theirs, "other", "2026-12-01T10:00:00Z");
    });

    const latest = async () =>
      (await getNotifications(asViewer(mine), mine))[0]!.created_at;

    test("deleting all leaves what came after the latest on show", async () => {
      const until = await latest();
      await notify(mine, "new", "2026-12-02T10:00:00.654322Z");
      await deleteNotifications(asViewer(mine), mine, { until });
      expect(await titles(mine)).toEqual(["new"]);
      expect(await titles(theirs)).toEqual(["other"]);
    });

    test("marking all read leaves what came after unread", async () => {
      const until = await latest();
      await notify(mine, "new", "2026-12-03T10:00:00Z");
      await markNotificationsRead(asViewer(mine), mine, { until });
      expect(await countUnread(asViewer(mine), mine)).toBe(1);
      expect(await countUnread(asViewer(theirs), theirs)).toBe(1);
    });

    test("one is deleted by its id alone, and only by its owner", async () => {
      const [latestOne] = await getNotifications(asViewer(mine), mine);
      const target = { notificationId: latestOne!.id };
      await deleteNotifications(asViewer(theirs), theirs, target);
      expect(await titles(mine)).toHaveLength(2);
      await deleteNotifications(asViewer(mine), mine, target);
      expect(await titles(mine)).toEqual(["old"]);
    });
  });

  describe("backend/tests/posts.db", async () => {
    const signedIn = now(() => ({ id: null as string | null }));
    await isolate("backend", [
      [
        "#lib/auth",
        async (original) => ({
          ...(await original<object>()),
          getOptionalUser: async () =>
            signedIn.id ? { id: signedIn.id } : null,
          getViewerSession: async () => asViewer(signedIn.id),
          requireUser: async () => {
            if (!signedIn.id) throw new Error("Sign in to continue");
            return { id: signedIn.id };
          },
        }),
      ],
      [
        "#lib/tmdb",
        async (original) => ({
          ...(await original<object>()),
          getMovieDetails: async (id: number) =>
            id === 693134
              ? {
                  data: {
                    backdropPath: "/dune-wide.jpg",
                    posterPath: "/dune.jpg",
                    title: "Dune: Part Two",
                  },
                  success: true,
                }
              : id === 5
                ? new Promise(() => undefined)
                : {
                    error: { kind: id === 1 ? "timeout" : "not_found" },
                    success: false,
                  },
        }),
      ],
      [
        "#lib/security",
        async (original) => ({
          ...(await original<object>()),
          checkRateLimit: async () => ({ success: true }),
        }),
      ],
    ]);
    const { actions, reads } = await import("#features/posts");
    const { asViewer, newAccount, sql, uuid } = await dbSetup();
    let round = 0;
    let names: Record<"author" | "reader" | "stranger", string>;
    let author: string;
    let reader: string;
    let stranger: string;

    const as = <T>(id: string | null, work: () => Promise<T>): Promise<T> => {
      signedIn.id = id;
      return work();
    };

    const draft = (over: Partial<PostDraft> = {}): PostDraft => ({
      attachment: null,
      content: "Hello",
      isSpoiler: false,
      media: [],
      parentId: null,
      tags: [],
      ...over,
    });

    const send = (id: string | null, over?: Partial<PostDraft>, key = uuid()) =>
      as(id, () => actions.createPostAction(draft(over), key));

    async function post(id: string, over?: Partial<PostDraft>) {
      const sent = await send(id, over);
      if (!sent.success) throw new Error(String(sent.error));
      return sent.post;
    }

    const feed = async (
      id: string | null,
      tab: "for-you" | "following",
      after: FeedPage["next"] = null,
    ) => {
      const read = await as(id, () => actions.getFeedPageAction(tab, after));
      if (!read.success) throw new Error(String(read.error));
      return read.page;
    };
    const has = async (
      id: string | null,
      tab: "for-you" | "following",
      postId: string,
    ) => (await feed(id, tab)).items.some((item) => item.id === postId);

    const follow = (from: string, to: string) =>
      sql(
        "insert into account_follows (follower_id, following_id, status) values ($1, $2, 'accepted')",
        [from, to],
      );

    beforeEach(async () => {
      await sql("delete from posts");
      round += 1;
      names = {
        author: `poster${round}`,
        reader: `fan${round}`,
        stranger: `other${round}`,
      };
      const member = async (name: string) => {
        const id = await newAccount();
        await sql("update accounts set username = $2 where id = $1", [
          id,
          name,
        ]);
        return id;
      };
      author = await member(names.author);
      reader = await member(names.reader);
      stranger = await member(names.stranger);
    });

    test("a tag takes its name from TMDB, whatever the browser says", async () => {
      const tag = { id: 693134, kind: "movie", name: "Fake" } as const;
      expect((await post(author, { tags: [tag] })).tags).toEqual([
        {
          id: 693134,
          imagePath: "/dune.jpg",
          kind: "movie",
          name: "Dune: Part Two",
        },
      ]);
    });

    test("an unknown tag is refused and nothing is posted", async () => {
      expect(
        await send(author, { tags: [{ id: 2, kind: "movie" }] }),
      ).toMatchObject({
        error: "One of the tags could not be found",
        success: false,
      });
      expect(
        await send(author, { tags: [{ id: 1, kind: "movie" }] }),
      ).toMatchObject({
        error: "Couldn't reach the film data. Please try again",
      });
      expect(await sql("select 1 from posts")).toEqual([]);
    });

    test("sent twice, it is posted once", async () => {
      const key = uuid();
      const [one, two] = await Promise.all([
        send(author, {}, key),
        send(author, {}, key),
      ]);
      expect(one).toMatchObject({ post: { id: key }, success: true });
      expect(two).toMatchObject({ post: { id: key }, success: true });
      expect(await sql("select 1 from posts")).toHaveLength(1);
    });

    test("Following has mine and theirs, For you has all public ones", async () => {
      await follow(reader, author);
      const [mine, theirs, others] = [
        await post(reader),
        await post(author),
        await post(stranger),
      ];
      const ids = async (tab: "for-you" | "following") =>
        (await feed(reader, tab)).items.map(({ id }) => id);
      expect(await ids("following")).toEqual([theirs.id, mine.id]);
      expect((await ids("for-you")).sort()).toEqual(
        [others.id, theirs.id, mine.id].sort(),
      );
    });

    const tagWith = (postId: string, tmdbId: number) =>
      sql(
        "insert into post_tags (post_id, kind, tmdb_id, name, position) values ($1, 'movie', $2, 'Film', 1)",
        [postId, tmdbId],
      );

    test("a post about one film has its still, one about two has none", async () => {
      const tags = [{ id: 693134, kind: "movie" as const }];
      const one = await post(author, { tags });
      const two = await post(stranger, { tags });
      await tagWith(two.id, 77);
      const { items } = await feed(null, "for-you");
      const still = (id: string) => items.find((item) => item.id === id)?.still;
      expect(still(one.id)).toEqual({
        href: "/movie/693134",
        path: "/dune-wide.jpg",
        title: "Dune: Part Two",
      });
      expect(still(two.id) ?? null).toBeNull();
    });

    test("the feed comes without stills when TMDB does not answer", async () => {
      const { id } = await post(author);
      await tagWith(id, 5);
      const from = Date.now();
      const { items } = await feed(null, "for-you");
      expect(items[0]).toMatchObject({ id, still: null });
      expect(Date.now() - from).toBeLessThan(3000);
    });

    test("neither tab has replies, deleted posts or who I muted", async () => {
      await follow(reader, author);
      const kept = await post(author);
      const reply = await post(author, { parentId: kept.id });
      const gone = await post(author);
      await post(author, { parentId: gone.id });
      await as(author, () => actions.deletePostAction(gone.id));
      for (const tab of ["following", "for-you"] as const) {
        expect(await has(reader, tab, kept.id)).toBe(true);
        expect(await has(reader, tab, reply.id)).toBe(false);
        expect(await has(reader, tab, gone.id)).toBe(false);
      }
      await sql(
        "insert into account_mutes (muter_id, muted_id) values ($1, $2)",
        [reader, author],
      );
      expect(await has(reader, "following", kept.id)).toBe(false);
      expect(await has(reader, "for-you", kept.id)).toBe(false);
    });

    test("a private account is in both tabs for its followers, and in neither for others", async () => {
      await follow(reader, author);
      const { id } = await post(author);
      await sql("update accounts set is_private = true where id = $1", [
        author,
      ]);
      expect(await has(reader, "following", id)).toBe(true);
      expect(await has(reader, "for-you", id)).toBe(true);
      expect(await has(stranger, "for-you", id)).toBe(false);
      expect(await has(null, "for-you", id)).toBe(false);
    });

    const watch = (id: string, table: string, tmdbId: number) =>
      sql(
        `insert into ${table} (account_id, tmdb_id, title) values ($1, $2, 'Dune')`,
        [id, tmdbId],
      );

    test("For you puts a post about a film I liked first, and says why", async () => {
      await watch(reader, "account_likes", 693134);
      const tagged = await post(stranger, {
        tags: [{ id: 693134, kind: "movie" }],
      });
      await post(author);
      const { items } = await feed(reader, "for-you");
      expect(items[0]).toMatchObject({
        id: tagged.id,
        reason: "Because you liked Dune: Part Two",
      });
      expect(items[1]?.reason ?? null).toBeNull();
      expect(
        (await feed(stranger, "for-you")).items.map(
          ({ reason }) => reason ?? null,
        ),
      ).toEqual([null, null]);
    });

    test("those I follow and those I answer stand before strangers in For you", async () => {
      await follow(reader, author);
      const mine = await post(author);
      const other = await post(stranger);
      expect((await feed(reader, "for-you")).items[0]?.id).toBe(mine.id);
      await sql("delete from account_follows where follower_id = $1", [reader]);
      await post(reader, { parentId: mine.id });
      await as(reader, () => actions.setPostLikeAction(mine.id, true));
      expect((await feed(reader, "for-you")).items.map(({ id }) => id)).toEqual(
        [mine.id, other.id],
      );
    });

    const many = (id: string, count: number) =>
      sql(
        `insert into posts (account_id, content, created_at)
     select $1, 'n' || n, now() - n * interval '1 minute' from generate_series(1, $2::integer) n`,
        [id, count],
      );

    test("ranked pages neither repeat nor skip, and go on past the ranked ones", async () => {
      await many(author, 210);
      const seen: string[] = [];
      let next: FeedPage["next"] = null;
      do {
        const page = await feed(null, "for-you", next);
        seen.push(...page.items.map(({ id }) => id));
        next = page.next;
      } while (next);
      expect(seen).toHaveLength(210);
      expect(new Set(seen).size).toBe(210);
    });

    test("someone blocked while their posts wait is not on the next page", async () => {
      await many(author, 40);
      await many(stranger, 40);
      const first = await feed(reader, "for-you");
      await sql(
        "insert into account_blocks (blocker_id, blocked_id) values ($1, $2)",
        [reader, author],
      );
      const second = await feed(reader, "for-you", first.next);
      expect(second.items.length).toBeGreaterThan(0);
      expect(second.items.every(({ authorId }) => authorId === stranger)).toBe(
        true,
      );
    });

    test("an altered cursor yields no reply, deleted or private post", async () => {
      const kept = await post(stranger);
      const reply = await post(stranger, { parentId: kept.id });
      const gone = await post(stranger);
      await as(stranger, () => actions.deletePostAction(gone.id));
      const hidden = await post(author);
      await sql("update accounts set is_private = true where id = $1", [
        author,
      ]);
      const queue = [reply.id, gone.id, hidden.id, uuid(), kept.id];
      const page = await feed(reader, "for-you", { queue, tail: null });
      expect(page.items.map(({ id }) => id)).toEqual([kept.id]);
      expect(page.next).toBeNull();
    });

    test("a page whose posts are all gone gives way to the next", async () => {
      const kept = await post(stranger);
      const queue = [...Array.from({ length: 20 }, () => uuid()), kept.id];
      const page = await feed(reader, "for-you", { queue, tail: null });
      expect(page.items.map(({ id }) => id)).toEqual([kept.id]);
    });

    test("pages neither repeat nor skip posts of the same moment", async () => {
      await sql(
        `insert into posts (account_id, content, created_at)
     select $1, 'n' || n, '2026-12-01T10:00:00.123456Z' from generate_series(1, 45) n`,
        [author],
      );
      const first = await feed(null, "for-you");
      const second = await feed(null, "for-you", first.next);
      await sql("delete from posts where id = $1", [second.items.at(-1)!.id]);
      const third = await feed(null, "for-you", second.next);
      const all = [first, second, third].flatMap(({ items }) => items);
      expect(all).toHaveLength(45);
      expect(new Set(all.map(({ id }) => id)).size).toBe(45);
      expect(third.next).toBeNull();
    });

    test("answering a deleted post says it is gone", async () => {
      const { id } = await post(author);
      await post(stranger, { parentId: id });
      await as(author, () => actions.deletePostAction(id));
      expect(await send(reader, { parentId: id })).toMatchObject({
        error: "That post is no longer there",
      });
    });

    test("a thread has what stands above, in order, and direct replies only", async () => {
      const root = await post(author, { content: "root" });
      const middle = await post(reader, {
        content: "middle",
        parentId: root.id,
      });
      const one = await post(author, { content: "one", parentId: middle.id });
      const two = await post(stranger, { content: "two", parentId: middle.id });
      await post(reader, { content: "deeper", parentId: one.id });
      await as(author, () => actions.deletePostAction(root.id));
      const thread = await as(null, () => reads.getPostThread(middle.id));
      expect(thread?.above).toEqual([
        expect.objectContaining({ gone: true, id: root.id }),
      ]);
      expect(thread?.post).toMatchObject({ content: "middle", replies: 2 });
      expect(thread?.replies.items.map(({ id }) => id)).toEqual([
        one.id,
        two.id,
      ]);
      expect(thread?.isPrivate).toBe(false);
      const deep = await as(null, () => reads.getPostThread(one.id));
      expect(deep?.above.map(({ id }) => id)).toEqual([root.id, middle.id]);
    });

    test("each reply brings the answers under it, two deep and three to a post", async () => {
      const root = await post(author, { content: "root" });
      const reply = await post(reader, { parentId: root.id });
      const under: { id: string }[] = [];
      for (let n = 0; n < 4; n++)
        under.push(await post(stranger, { parentId: reply.id }));
      const second = await post(author, { parentId: under[0]!.id });
      const third = await post(reader, { parentId: second.id });
      const thread = await as(null, () => reads.getPostThread(root.id));
      const [item] = thread!.replies.items;
      expect(thread!.replies.items).toHaveLength(1);
      expect(item).toMatchObject({ id: reply.id, replies: 4 });
      expect(item!.below!.map(({ id }) => id).sort()).toEqual(
        [...under.slice(0, 3).map(({ id }) => id), second.id].sort(),
      );
      expect(item!.below!.some(({ id }) => id === third.id)).toBe(false);
      const deeper = await as(null, () => reads.getPostThread(under[0]!.id));
      expect(deeper!.replies.items[0]).toMatchObject({
        below: [{ id: third.id }],
        id: second.id,
      });
    });

    test("someone muted is not among the answers under a reply", async () => {
      const root = await post(author);
      const reply = await post(author, { parentId: root.id });
      const theirs = await post(stranger, { parentId: reply.id });
      const below = async () =>
        (await as(reader, () => reads.getPostThread(root.id)))!.replies
          .items[0]!.below;
      expect((await below())!.map(({ id }) => id)).toEqual([theirs.id]);
      await sql(
        "insert into account_mutes (muter_id, muted_id) values ($1, $2)",
        [reader, stranger],
      );
      expect(await below()).toEqual([]);
    });

    test("a thread nobody may see is as one that never was", async () => {
      const { id } = await post(author);
      await sql("update accounts set is_private = true where id = $1", [
        author,
      ]);
      expect(await as(stranger, () => reads.getPostThread(id))).toBeNull();
      expect(await as(stranger, () => reads.getPostThread(uuid()))).toBeNull();
      expect(
        await as(stranger, () => reads.getPostThread("nonsense")),
      ).toBeNull();
    });

    test("an attached list disappears once it is private", async () => {
      const [list] = await sql<{ id: string }>(
        "insert into lists (account_id, title) values ($1, 'Best') returning id",
        [author],
      );
      const { attachment, id } = await post(author, {
        attachment: { id: list!.id, kind: "list" },
      });
      expect(attachment).toMatchObject({ kind: "list", title: "Best" });
      await sql("update lists set is_private = true where id = $1", [list!.id]);
      const thread = await as(reader, () => reads.getPostThread(id));
      expect(thread?.post).toMatchObject({
        attachment: null,
        content: "Hello",
      });
    });

    test("someone who follows nobody gets For you", async () => {
      expect(await as(reader, () => reads.getFeed("following"))).toMatchObject({
        follows: 0,
        tab: "for-you",
      });
      expect(
        await as(reader, () => reads.getFeed("following", true)),
      ).toMatchObject({ page: { items: [] }, tab: "following" });
      await follow(reader, author);
      expect(await as(reader, () => reads.getFeed("following"))).toMatchObject({
        follows: 1,
        tab: "following",
      });
    });

    test("new posts are those of others since", async () => {
      const first = await post(author);
      const fresh = () =>
        as(reader, () =>
          actions.hasNewPostsAction("for-you", {
            at: first.createdAt,
            id: first.id,
          }),
        );
      await post(reader);
      expect(await fresh()).toMatchObject({ fresh: false });
      await post(stranger);
      expect(await fresh()).toMatchObject({ fresh: true });
    });

    test("a new post ranked further down is not said to be new again", async () => {
      for (let n = 1; n <= 25; n++) {
        const id = await newAccount();
        await sql("update accounts set username = $2 where id = $1", [
          id,
          `followed${round}n${n}`,
        ]);
        await follow(reader, id);
        await sql(
          "insert into posts (account_id, content, created_at) values ($1, 'Hi', now() - interval '1 hour' - $2::integer * interval '5 minutes')",
          [id, n],
        );
      }
      await sql(
        "update accounts set created_at = now() - interval '1 year' where id = $1",
        [stranger],
      );
      await sql(
        "insert into posts (account_id, content, created_at) values ($1, 'Hi', now() - interval '12 minutes')",
        [stranger],
      );
      const { items, newest } = await feed(reader, "for-you");
      expect(items.some(({ authorId }) => authorId === stranger)).toBe(false);
      const freshSince = (
        since: { at: string; id: string } | null | undefined,
      ) =>
        as(reader, () => actions.hasNewPostsAction("for-you", since ?? null));
      const shown = items.reduce((a, b) => (a.createdAt > b.createdAt ? a : b));
      expect(
        await freshSince({ at: shown.createdAt, id: shown.id }),
      ).toMatchObject({ fresh: true });
      expect(await freshSince(newest)).toMatchObject({ fresh: false });
    });

    test("a like is said back, and undone", async () => {
      const { id } = await post(author);
      const like = (on: boolean) =>
        as(reader, () => actions.setPostLikeAction(id, on));
      expect(await like(true)).toMatchObject({ liked: true, likes: 1 });
      expect(await like(true)).toMatchObject({ liked: true, likes: 1 });
      expect((await feed(reader, "for-you")).items[0]).toMatchObject({
        liked: true,
        likes: 1,
      });
      expect(await like(false)).toMatchObject({ liked: false, likes: 0 });
    });

    test("signed out, a public thread can be read and nothing can be written", async () => {
      const { id } = await post(author);
      expect(await as(null, () => reads.getPostThread(id))).not.toBeNull();
      expect(await send(null)).toMatchObject({ success: false });
      expect(
        await as(null, () => actions.setPostLikeAction(id, true)),
      ).toMatchObject({ success: false });
    });

    test("a profile has its owner's posts and not their replies", async () => {
      const mine = await post(author);
      await post(author, { parentId: mine.id });
      const page = await as(null, () => reads.getAccountPosts(names.author));
      expect(page.items.map(({ id }) => id)).toEqual([mine.id]);
    });
  });

  describe("backend/tests/posts.media.db", async () => {
    await isolate("backend", []);
    const { mkdtemp, readdir } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { default: sharp } = await import("sharp");
    const { asViewer, newAccount, sql } = await dbSetup();
    const home = process.cwd();
    beforeAll(async () => {
      process.chdir(await mkdtemp(join(tmpdir(), "guffin-media-")));
    });
    afterAll(() => process.chdir(home));

    const { pruneUnusedPictures, removePostPictures, uploadPicture } =
      await import("#features/posts.media");
    const { mediaBucket } = await import("#lib/storage");

    let author: string;

    const upload = (bytes: Uint8Array | Buffer) =>
      uploadPicture(
        author,
        new Request("http://guffin.test/api/posts/media", {
          body: new Uint8Array(bytes),
          method: "POST",
        }),
      );
    const drawn = (width: number, height: number) =>
      sharp({
        create: { background: "#a33", channels: 3, height, width },
      });
    const stored = async (url: string) => {
      const object = await (
        await mediaBucket()
      ).get(url.replace("/media/", ""));
      return object
        ? Buffer.from(await new Response(object.body).arrayBuffer())
        : null;
    };
    const kept = () =>
      sql<{ id: string }>("select id from post_media where account_id = $1", [
        author,
      ]);
    const files = () => readdir(join(".media", "post", author)).catch(() => []);

    beforeEach(async () => {
      vi.restoreAllMocks();
      author = await newAccount();
    });

    test("a picture is written again without its location", async () => {
      const bytes = await drawn(40, 20)
        .withExif({
          IFD3: { GPSLatitude: "41/1 0/1 0/1", GPSLatitudeRef: "N" },
        })
        .jpeg()
        .toBuffer();
      expect((await sharp(bytes).metadata()).exif).toBeDefined();
      const { url } = await upload(bytes);
      const meta = await sharp((await stored(url))!).metadata();
      expect(meta).toMatchObject({ format: "webp", height: 20, width: 40 });
      expect(meta.exif).toBeUndefined();
    });

    test("a large one is shrunk to 2048 and a small one kept", async () => {
      expect(
        await upload(await drawn(4000, 2000).jpeg().toBuffer()),
      ).toMatchObject({ height: 1024, width: 2048 });
      expect(await upload(await drawn(30, 60).png().toBuffer())).toMatchObject({
        height: 60,
        width: 30,
      });
    });

    test("a file that only begins like a picture is refused", async () => {
      const fake = Buffer.concat([
        Buffer.from([0xff, 0xd8, 0xff]),
        Buffer.from("<script>alert(1)</script>"),
      ]);
      await expect(upload(fake)).rejects.toMatchObject({
        message: "Use a JPEG, PNG or WebP image",
        status: 415,
      });
      expect(await kept()).toEqual([]);
      expect(await files()).toEqual([]);
    });

    test("a second upload leaves the first", async () => {
      const bytes = await drawn(10, 10).png().toBuffer();
      await upload(bytes);
      await upload(bytes);
      expect(await files()).toHaveLength(2);
    });

    test("deleting a post gives up its files", async () => {
      const picture = await upload(await drawn(10, 10).png().toBuffer());
      const id = await asViewer(author).call("create_post", {
        p_post: { media: [{ id: picture.id }] },
      });
      await removePostPictures(
        await asViewer(author).call("delete_post", { p_post_id: id }),
      );
      expect(await stored(picture.url)).toBeNull();
      expect(await kept()).toEqual([]);
    });

    test("unused pictures go after a day, used ones stay", async () => {
      const bytes = await drawn(10, 10).png().toBuffer();
      const used = await upload(bytes);
      const unused = await upload(bytes);
      await asViewer(author).call("create_post", {
        p_post: { media: [{ id: used.id }] },
      });
      await pruneUnusedPictures();
      expect(await kept()).toHaveLength(2);
      await pruneUnusedPictures(new Date(Date.now() + 25 * 3600_000));
      expect(await kept()).toEqual([{ id: used.id }]);
      expect(await stored(unused.url)).toBeNull();
      expect(await stored(used.url)).not.toBeNull();
    });

    test("signed out, nothing is taken", async () => {
      const { app } = await import("../backend/src/app");
      const response = await app.request("http://localhost/api/posts/media", {
        body: new Uint8Array(await drawn(10, 10).png().toBuffer()),
        headers: { origin: "http://localhost" },
        method: "POST",
      });
      expect(response.status).toBe(401);
    });
  });

  describe("backend/tests/posts.rules.db", async () => {
    await isolate("backend", []);
    const { eq } = await import("drizzle-orm");
    const { toServerMessage } = await import("#lib/db");
    const { posts } = await import("#lib/schema");
    const { asViewer, film, newAccount, sql, uuid } = await dbSetup();
    let author: string;
    let reader: string;
    let stranger: string;

    const make = (viewer: string, over: Record<string, unknown> = {}) =>
      asViewer(viewer).call("create_post", {
        p_post: { content: "Hello", ...over },
      });

    const seen = async (viewer: string | null, id: string) =>
      (await asViewer(viewer).db.select().from(posts).where(eq(posts.id, id)))
        .length === 1;

    const row = async (id: string) =>
      (
        await sql(
          "select content, deleted_at, likes_count, replies_count, edited_at from posts where id = $1",
          [id],
        )
      )[0];

    const refusal = async (work: Promise<unknown>) =>
      toServerMessage(
        await work.then(
          () => null,
          (error: unknown) => error,
        ),
      );

    const follow = (from: string, to: string) =>
      sql(
        "insert into account_follows (follower_id, following_id, status) values ($1, $2, 'accepted')",
        [from, to],
      );
    const block = (from: string, to: string) =>
      sql(
        "insert into account_blocks (blocker_id, blocked_id) values ($1, $2)",
        [from, to],
      );
    const hide = (id: string) =>
      sql("update accounts set is_private = true where id = $1", [id]);
    const like = (viewer: string, id: string) =>
      asViewer(viewer).db.execute(
        `insert into post_likes (post_id, account_id) values ('${id}', '${viewer}')`,
      );
    const unlike = (viewer: string, id: string) =>
      asViewer(viewer).db.execute(
        `delete from post_likes where post_id = '${id}' and account_id = '${viewer}'`,
      );
    const notes = (id: string) =>
      sql<{ actor_id: string; payload: { count?: number }; type: string }>(
        "select type, actor_id, payload, read from notifications where user_id = $1 and post_id is not null",
        [id],
      );

    async function picture(owner: string): Promise<string> {
      const id = uuid();
      await sql(
        "insert into post_media (id, account_id, key, width, height) values ($1, $2, $3, 10, 10)",
        [id, owner, `post/${owner}/${id}.webp`],
      );
      return id;
    }

    beforeEach(async () => {
      [author, reader, stranger] = [
        await newAccount(),
        await newAccount(),
        await newAccount(),
      ];
    });

    test("a public post is read by anyone, a private one by followers", async () => {
      const id = await make(author);
      expect(await seen(null, id)).toBe(true);
      await follow(reader, author);
      await hide(author);
      expect(await seen(null, id)).toBe(false);
      expect(await seen(stranger, id)).toBe(false);
      expect(await seen(reader, id)).toBe(true);
      expect(await seen(author, id)).toBe(true);
    });

    test("a reply goes out of sight with the post it answers", async () => {
      const root = await make(author);
      const reply = await make(reader, { parentId: root });
      const deeper = await make(reader, { parentId: reply });
      expect(await seen(stranger, deeper)).toBe(true);
      await block(author, stranger);
      expect(await seen(stranger, reply)).toBe(false);
      expect(await seen(null, reply)).toBe(true);
      await hide(author);
      expect(await seen(null, reply)).toBe(false);
      expect(await seen(null, deeper)).toBe(false);
    });

    test("a block stops replies and likes both ways", async () => {
      const theirs = await make(author);
      const mine = await make(reader);
      await block(author, reader);
      const gone = "That post is no longer there";
      expect(await refusal(make(reader, { parentId: theirs }))).toBe(gone);
      expect(await refusal(make(author, { parentId: mine }))).toBe(gone);
      expect(await refusal(like(reader, theirs))).toBe(gone);
      expect(await refusal(like(author, mine))).toBe(gone);
    });

    test("a picture of someone else, or one already used, is refused", async () => {
      const theirs = await picture(reader);
      const mine = await picture(author);
      const gone = "A picture is no longer there. Add it again";
      const id = uuid();
      expect(await refusal(make(author, { id, media: [{ id: theirs }] }))).toBe(
        gone,
      );
      expect(await row(id)).toBeUndefined();
      await make(author, { content: "", media: [{ alt: "A cat", id: mine }] });
      expect(await refusal(make(author, { media: [{ id: mine }] }))).toBe(gone);
    });

    test("only one's own review can be attached", async () => {
      const movie = film();
      const [review] = await sql<{ id: string }>(
        "insert into reviews (account_id, tmdb_id, title, content) values ($1, $2, 'X', 'A fine film') returning id",
        [reader, movie.tmdbId],
      );
      expect(await refusal(make(author, { reviewId: review!.id }))).toBe(
        "What you attached is no longer there",
      );
      expect(
        await seen(null, await make(reader, { reviewId: review!.id })),
      ).toBe(true);
    });

    test("a post without text or picture is refused, also by an edit", async () => {
      const empty = "Write something or add a picture";
      expect(await refusal(make(author, { content: " \n " }))).toBe(empty);
      const id = await make(author);
      expect(
        await refusal(
          asViewer(author)
            .db.update(posts)
            .set({ content: " " })
            .where(eq(posts.id, id))
            .execute(),
        ),
      ).toBe(empty);
    });

    test("500 emoji fit and 501 do not", async () => {
      await make(author, { content: "😀".repeat(500) });
      expect(await refusal(make(author, { content: "😀".repeat(501) }))).toBe(
        "A post can be up to 500 characters",
      );
    });

    test("the same id is written once, and never over someone else's", async () => {
      const id = uuid();
      expect(await make(author, { id })).toBe(id);
      expect(await make(author, { content: "Other", id })).toBe(id);
      expect((await row(id))?.content).toBe("Hello");
      expect(await refusal(make(reader, { id }))).toBe(
        "That post is no longer there",
      );
    });

    test("deleting keeps the place of a post that was answered", async () => {
      const media = await picture(author);
      const root = await make(author, { media: [{ id: media }] });
      const reply = await make(reader, { parentId: root });
      const keys = await asViewer(author).call("delete_post", {
        p_post_id: root,
      });
      expect(keys).toEqual([`post/${author}/${media}.webp`]);
      const kept = await row(root);
      expect(kept).toMatchObject({ content: "", replies_count: 1 });
      expect(kept?.deleted_at).not.toBeNull();
      await asViewer(reader).call("delete_post", { p_post_id: reply });
      expect(await row(reply)).toBeUndefined();
      expect(await row(root)).toBeUndefined();
    });

    test("counts follow likes and replies, and undoing them", async () => {
      const id = await make(author);
      const reply = await make(reader, { parentId: id });
      await like(reader, id);
      await like(stranger, id);
      expect(await row(id)).toMatchObject({ likes_count: 2, replies_count: 1 });
      await unlike(reader, id);
      await asViewer(reader).call("delete_post", { p_post_id: reply });
      expect(await row(id)).toMatchObject({ likes_count: 1, replies_count: 0 });
      expect(await refusal(like(author, id))).toBe(
        "You can't like your own post",
      );
    });

    test("nobody edits or deletes another's post, and an edit is dated", async () => {
      const id = await make(author);
      const edit = (viewer: string) =>
        asViewer(viewer)
          .db.update(posts)
          .set({ content: "Changed" })
          .where(eq(posts.id, id))
          .execute();
      await edit(reader);
      expect(await row(id)).toMatchObject({
        content: "Hello",
        edited_at: null,
      });
      expect(
        await refusal(asViewer(reader).call("delete_post", { p_post_id: id })),
      ).toBe("That post is no longer there");
      await edit(author);
      expect((await row(id))?.content).toBe("Changed");
      expect((await row(id))?.edited_at).not.toBeNull();
    });

    test("a reply that names the author tells them once", async () => {
      const name = `writer${Date.now() % 1e9}`;
      await sql("update accounts set username = $2 where id = $1", [
        author,
        name,
      ]);
      const root = await make(author);
      const reply = await make(reader, {
        content: `@${name} yes`,
        parentId: root,
      });
      expect((await notes(author)).map(({ type }) => type)).toEqual([
        "POST_REPLY",
      ]);
      await asViewer(reader).call("delete_post", { p_post_id: reply });
      expect(await notes(author)).toEqual([]);
      await make(reader, { content: `hello @${name}` });
      expect((await notes(author)).map(({ type }) => type)).toEqual([
        "MENTION",
      ]);
    });

    test("likes gather in one line and leave with the last like", async () => {
      const id = await make(author);
      await like(reader, id);
      await like(stranger, id);
      expect(await notes(author)).toMatchObject([
        { actor_id: stranger, payload: { count: 2 }, type: "POST_LIKE" },
      ]);
      await sql("update notifications set read = true where user_id = $1", [
        author,
      ]);
      await unlike(stranger, id);
      expect(await notes(author)).toMatchObject([
        { actor_id: reader, payload: { count: 1 }, read: true },
      ]);
      await unlike(reader, id);
      expect(await notes(author)).toEqual([]);
    });

    test("someone muted tells nobody", async () => {
      const id = await make(author);
      await sql(
        "insert into account_mutes (muter_id, muted_id) values ($1, $2)",
        [author, reader],
      );
      await like(reader, id);
      await make(reader, { parentId: id });
      expect(await notes(author)).toEqual([]);
    });

    test("pictures of others are left to the clean-up when an account goes", async () => {
      const media = await picture(reader);
      const root = await make(author);
      await make(reader, { media: [{ id: media }], parentId: root });
      await sql("delete from accounts where id = $1", [author]);
      expect(
        await sql("select post_id from post_media where id = $1", [media]),
      ).toEqual([{ post_id: null }]);
    });

    test("an answer in a talk that can no longer be read tells nobody", async () => {
      const root = await make(author);
      const answer = await make(reader, { parentId: root });
      await follow(stranger, author);
      await hide(author);
      await make(stranger, { parentId: answer });
      expect(
        (await notes(reader)).filter(({ type }) => type === "POST_REPLY"),
      ).toEqual([]);
    });

    test("taking a like back never names someone blocked", async () => {
      const id = await make(author);
      await like(reader, id);
      await like(stranger, id);
      await block(author, reader);
      await unlike(stranger, id);
      expect(
        (await notes(author)).map(({ actor_id }) => actor_id),
      ).not.toContain(reader);
    });
  });

  describe("backend/tests/safety.db", async () => {
    const signedIn = now(() => ({ id: null as string | null }));
    const mailed = now(() => [] as { text: string; to: string }[]);
    await isolate("backend", [
      [
        "#lib/email",
        async (original) => ({
          ...(await original<object>()),
          sendEmail: async (message: { text: string; to: string }) => {
            mailed.push(message);
          },
        }),
      ],
      [
        "#lib/auth",
        async (original) => ({
          ...(await original<object>()),
          getOptionalUser: async () =>
            signedIn.id ? { id: signedIn.id } : null,
          requireUser: async () => ({ id: signedIn.id }),
          getViewerSession: async () => asViewer(signedIn.id),
        }),
      ],
      [
        "#lib/tmdb",
        async (original) => {
          const failing = async () => ({
            error: { code: "down" },
            success: false,
          });
          return Object.fromEntries(
            Object.entries(await original<object>()).map(([name, value]) => [
              name,
              typeof value === "function" ? failing : value,
            ]),
          );
        },
      ],
    ]);
    const { loadAccountPage } = await import("#features/account");
    const { getHomeFeed } = await import("#features/home");
    const { actions } = await import("#features/safety");
    const { searchUserHits } = await import("#features/search");
    const { admin, asViewer, film, newAccount, sql } = await dbSetup();
    async function member(name: string): Promise<string> {
      const id = await newAccount();
      await sql(
        "update accounts set username = $2, display_name = $2, avatar_url = 'https://guffin.test/a.jpg' where id = $1",
        [id, name],
      );
      return id;
    }

    let round = 0;
    let author: string;
    let authorName: string;
    let reader: string;
    let readerName: string;

    const as = async <T>(id: string | null, work: () => Promise<T>) => {
      signedIn.id = id;
      return work();
    };

    const mute = (id: string) =>
      sql("insert into account_mutes (muter_id, muted_id) values ($1, $2)", [
        reader,
        id,
      ]);

    const block = (from: string, to: string) =>
      sql(
        "insert into account_blocks (blocker_id, blocked_id) values ($1, $2)",
        [from, to],
      );

    async function namedAtHome(viewer: string | null): Promise<string[]> {
      const feed = await as(viewer, () => getHomeFeed("movies"));
      return [
        ...feed.lists.map(({ owner }) => owner),
        ...feed.live.map(({ author: who }) => who),
        ...feed.members,
        ...feed.popular.flatMap(({ faces }) => faces),
        ...feed.reviews.map(({ author: who }) => who),
      ].map(({ username }) => username);
    }

    const found = async (viewer: string | null, name: string) => {
      const result = await as(viewer, () => searchUserHits(name));
      if (!result.success) throw new Error("Search failed");
      return result.data.hits.map(({ username }) => username);
    };

    beforeEach(async () => {
      round += 1;
      [authorName, readerName] = [`author${round}x`, `reader${round}x`];
      [author, reader] = [await member(authorName), await member(readerName)];
      const movie = film();
      for (const id of [
        author,
        await member(`second${round}x`),
        await member(`third${round}x`),
      ])
        await sql(
          `insert into reviews (account_id, tmdb_id, title, poster_path, content, rating)
       values ($1, $2, $3, '/p.jpg', $4, 4)`,
          [id, movie.tmdbId, movie.title, `${id} ${"lovely ".repeat(30)}`],
        );
      await sql(
        `insert into reviews (account_id, tmdb_id, title, poster_path, content, rating)
     values ($1, $2, 'Alone', '/p.jpg', $3, 4)`,
        [author, film().tmdbId, "only mine ".repeat(20)],
      );
      await admin().call("refresh_home_pulse");
    });

    describe("the home page", () => {
      test("names an author to everyone else", async () => {
        expect(await namedAtHome(null)).toContain(authorName);
        expect(await namedAtHome(reader)).toContain(authorName);
      });

      test("leaves out who the viewer muted", async () => {
        await mute(author);
        expect(await namedAtHome(reader)).not.toContain(authorName);
        expect(await namedAtHome(author)).toContain(authorName);
      });

      test("leaves out a blocked account, whoever blocked", async () => {
        await block(author, reader);
        expect(await namedAtHome(reader)).not.toContain(authorName);
      });
    });

    describe("people search", () => {
      test("still finds a muted account", async () => {
        await mute(author);
        expect(await found(reader, authorName)).toEqual([authorName]);
      });

      test("finds neither side of a block", async () => {
        await block(reader, author);
        expect(await found(reader, authorName)).toEqual([]);
        expect(await found(author, readerName)).toEqual([]);
        expect(await found(null, authorName)).toEqual([authorName]);
      });
    });

    describe("the safety actions", () => {
      const status = () =>
        as(reader, () => actions.getSafetyStateAction(author));
      const follows = () =>
        sql("select 1 from account_follows where follower_id = $1", [reader]);
      const reports = () =>
        sql(
          "select account_id, reason, details, status, review_id from account_reports where reporter_id = $1",
          [reader],
        );

      test("mute and unmute, keeping the follow", async () => {
        await sql(
          "insert into account_follows (follower_id, following_id, status) values ($1, $2, 'accepted')",
          [reader, author],
        );
        const set = (on: boolean) =>
          as(reader, () => actions.setMuteAction(author, on, authorName));
        expect(await set(true)).toMatchObject({ success: true });
        expect(await set(true)).toMatchObject({ success: true });
        expect(await status()).toMatchObject({ blocked: false, muted: true });
        expect(await follows()).toHaveLength(1);
        expect(await set(false)).toMatchObject({ success: true });
        expect(await status()).toMatchObject({ blocked: false, muted: false });
      });

      test("block ends the follow, and unblock lets them be found", async () => {
        await sql(
          "insert into account_follows (follower_id, following_id, status) values ($1, $2, 'accepted')",
          [reader, author],
        );
        const set = (on: boolean) =>
          as(reader, () => actions.setBlockAction(author, on, authorName));
        expect(await set(true)).toMatchObject({ success: true });
        expect(await status()).toMatchObject({ blocked: true, muted: false });
        expect(await follows()).toEqual([]);
        expect(
          await as(reader, () => actions.getSafetyPeopleAction()),
        ).toMatchObject({ blocked: [{ id: author }], muted: [] });
        expect(await set(false)).toMatchObject({ success: true });
        expect(await found(reader, authorName)).toEqual([authorName]);
      });

      test("a report is kept once while it is open", async () => {
        const [review] = await sql<{ id: string }>(
          "select id from reviews where account_id = $1 limit 1",
          [author],
        );
        const send = (reviewId: string | null) =>
          as(reader, () =>
            actions.reportAction(author, {
              details: " Ads ",
              listId: null,
              reason: "spam",
              reviewId,
            }),
          );
        expect(await send(null)).toMatchObject({ success: true });
        expect(await send(null)).toMatchObject({ success: true });
        expect(await reports()).toEqual([
          {
            account_id: author,
            details: "Ads",
            reason: "spam",
            review_id: null,
            status: "open",
          },
        ]);
        expect(await send(review!.id)).toMatchObject({ success: true });
        expect(await reports()).toHaveLength(2);
      });

      test("a report is mailed once, with a link to what it is about", async () => {
        mailed.length = 0;
        vi.stubEnv("REPORTS_EMAIL", "reports@guffin.test");
        const [review] = await sql<{ id: string; tmdb_id: number }>(
          "select id, tmdb_id from reviews where account_id = $1 limit 1",
          [author],
        );
        const send = () =>
          as(reader, () =>
            actions.reportAction(author, {
              details: "Look",
              reason: "hate",
              reviewId: review!.id,
            }),
          );
        await send();
        await vi.waitFor(() => expect(mailed).toHaveLength(1));
        await send();
        await new Promise((resolve) => setTimeout(resolve, 100));
        vi.unstubAllEnvs();
        expect(mailed).toHaveLength(1);
        expect(mailed[0]!.to).toBe("reports@guffin.test");
        for (const part of [
          `@${readerName} reported a review by @${authorName}`,
          "Hate speech",
          `/movie/${review!.tmdb_id}?review=${authorName}`,
          "Look",
        ])
          expect(mailed[0]!.text).toContain(part);
      });

      test("a report is kept when nobody is set to read them", async () => {
        mailed.length = 0;
        vi.stubEnv("REPORTS_EMAIL", "");
        const sent = await as(reader, () =>
          actions.reportAction(author, { details: "", reason: "other" }),
        );
        await new Promise((resolve) => setTimeout(resolve, 100));
        vi.unstubAllEnvs();
        expect(sent).toMatchObject({ success: true });
        expect(await reports()).toHaveLength(1);
        expect(mailed).toEqual([]);
      });

      test("a profile says it is blocked only to who blocked it", async () => {
        await block(reader, author);
        const page = (viewer: string, name: string) =>
          as(viewer, () => loadAccountPage(name));
        expect(await page(reader, authorName)).toMatchObject({
          blocked: true,
          visible: false,
        });
        expect(await page(author, readerName)).toMatchObject({
          blocked: false,
          visible: false,
        });
      });

      test("a report can't pin someone else's review on an account", async () => {
        const [review] = await sql<{ id: string }>(
          "select id from reviews where account_id <> $1 limit 1",
          [author],
        );
        const sent = await as(reader, () =>
          actions.reportAction(author, {
            details: "",
            reason: "spam",
            reviewId: review!.id,
          }),
        );
        expect(sent).toMatchObject({ success: false });
        expect(await reports()).toEqual([]);
      });
    });
  });

  describe("backend/tests/series-reviews.db", async () => {
    await isolate("backend", []);
    const { and, eq } = await import("drizzle-orm");
    const {
      getMovieReviews,
      getReplyThread,
      getReviewReplies,
      getSeriesReviews,
    } = await import("#features/reviews");
    const { accountSeriesReviewLikes, accountSeriesReviews, reviewReplies } =
      await import("#lib/schema");
    const { asViewer, film, newAccount, series, sql } = await dbSetup();
    const name = (id: string) => `u${id.replaceAll("-", "").slice(0, 12)}`;

    async function member(): Promise<string> {
      const id = await newAccount();
      await sql("update accounts set username = $2 where id = $1", [
        id,
        name(id),
      ]);
      return id;
    }

    const title = series();

    async function review(
      accountId: string,
      content = "Winter came",
      show = title,
    ): Promise<string> {
      const [row] = await sql<{ id: string }>(
        `insert into account_series_reviews (account_id, tmdb_id, title, content, rating)
     values ($1, $2, $3, $4, 4) returning id`,
        [accountId, show.tmdbId, show.title, content],
      );
      return row!.id;
    }

    const reply = (
      accountId: string,
      seriesReviewId: string,
      content: string,
    ) =>
      asViewer(accountId)
        .db.insert(reviewReplies)
        .values({ accountId, content, seriesReviewId })
        .returning({ id: reviewReplies.id })
        .then(([row]) => row!.id);

    const alerts = (userId: string) =>
      sql(
        `select type, payload->>'subjectHref' as href, series_review_id
     from notifications where user_id = $1 order by created_at, type`,
        [userId],
      );

    const feed = (accountId: string) =>
      sql<{ payload: Record<string, unknown>; type: string }>(
        "select type, payload from account_activity where account_id = $1 order by created_at",
        [accountId],
      );

    let author: string;
    let reader: string;
    let third: string;
    let id: string;

    beforeAll(async () => {
      [author, reader, third] = [
        await member(),
        await member(),
        await member(),
      ];
      id = await review(author);
    });

    describe("replies to a series review", () => {
      test("reach its author and whoever they name, and count on the review", async () => {
        const replyId = await reply(reader, id, `Agreed, @${name(third)}`);
        const link = `/series/${title.tmdbId}?review=${name(author)}&reply=${replyId}`;
        expect(await alerts(author)).toEqual([
          { href: link, series_review_id: id, type: "REVIEW_REPLY" },
        ]);
        expect(await alerts(third)).toEqual([
          { href: link, series_review_id: id, type: "MENTION" },
        ]);

        const session = asViewer(reader);
        const { reviews } = await getSeriesReviews({
          limit: 5,
          session,
          sort: "newest",
          tmdbId: title.tmdbId,
          username: name(author),
          viewerId: reader,
        });
        expect(reviews).toMatchObject([{ id, repliesCount: 1 }]);
        expect(
          await getReplyThread({
            focus: { from: null, replyId },
            reviewId: id,
            session,
            viewerId: reader,
          }),
        ).toMatchObject({
          focus: { id: replyId },
          mine: { id: replyId },
          total: 1,
        });

        await sql("delete from review_replies where id = $1", [replyId]);
        expect(await alerts(author)).toEqual([]);
        expect(await alerts(third)).toEqual([]);
      });

      test("can't be written by its author, or read across a block", async () => {
        await expect(reply(author, id, "Me again")).rejects.toThrow();
        const replyId = await reply(reader, id, "Hello");
        const blocked = await member();
        await sql(
          "insert into account_blocks (blocker_id, blocked_id) values ($1, $2)",
          [author, blocked],
        );
        const page = (viewerId: string) =>
          getReviewReplies({
            after: null,
            reviewId: id,
            session: asViewer(viewerId),
            viewerId,
          });
        expect((await page(third)).total).toBe(1);
        expect((await page(blocked)).total).toBe(0);
        await expect(reply(blocked, id, "Let me in")).rejects.toThrow();
        await asViewer(author)
          .db.delete(reviewReplies)
          .where(eq(reviewReplies.id, replyId));
        expect((await page(third)).total).toBe(0);
      });

      test("point at exactly one review", async () => {
        await expect(
          sql(
            "insert into review_replies (account_id, content) values ($1, 'x')",
            [reader],
          ),
        ).rejects.toThrow("review_replies_one_review_check");
      });

      test("still work on film reviews", async () => {
        const movie = film();
        const [row] = await sql<{ id: string }>(
          `insert into reviews (account_id, tmdb_id, title, content)
       values ($1, $2, $3, 'Lovely') returning id`,
          [author, movie.tmdbId, movie.title],
        );
        await asViewer(reader)
          .db.insert(reviewReplies)
          .values({ accountId: reader, content: "Yes", reviewId: row!.id });
        const { reviews } = await getMovieReviews({
          limit: 1,
          session: asViewer(reader),
          sort: "newest",
          tmdbId: movie.tmdbId,
          viewerId: reader,
        });
        expect(reviews[0]?.repliesCount).toBe(1);
        const last = (await alerts(author)).at(-1);
        expect(last?.href).toMatch(
          new RegExp(`^/movie/${movie.tmdbId}\\?review=`),
        );
      });
    });

    test("a mention in a series review and its deletion", async () => {
      const [writer, named] = [await member(), await member()];
      const made = await review(writer, `For @${name(named)}`);
      expect(await alerts(named)).toMatchObject([
        { series_review_id: made, type: "MENTION" },
      ]);
      await sql("delete from account_series_reviews where id = $1", [made]);
      expect(await alerts(named)).toEqual([]);
    });

    test("a like tells the author and shows in the feed until it is taken back", async () => {
      const [writer, fan] = [await member(), await member()];
      await review(writer);
      const likes = accountSeriesReviewLikes;
      const { db } = asViewer(fan);
      await db
        .insert(likes)
        .values({ accountId: fan, authorId: writer, tmdbId: title.tmdbId });
      expect(await alerts(writer)).toMatchObject([{ type: "REVIEW_LIKE" }]);
      const [liked] = await sql(
        "select likes_count, updated_at = created_at as untouched from account_series_reviews where account_id = $1",
        [writer],
      );
      expect(liked).toEqual({ likes_count: 1, untouched: true });
      expect(await feed(fan)).toMatchObject([
        {
          payload: { series_id: title.tmdbId, title: title.title },
          type: "SERIES_REVIEW_LIKED",
        },
      ]);
      await db
        .delete(likes)
        .where(and(eq(likes.accountId, fan), eq(likes.authorId, writer)));
      expect(await alerts(writer)).toEqual([]);
      expect(await feed(fan)).toEqual([]);
    });

    test("a review enters the feed once, and only an edit marks it edited", async () => {
      const writer = await member();
      const made = await review(writer, "");
      const { db } = asViewer(writer);
      const change = (set: { content?: string; rating?: number }) =>
        db
          .update(accountSeriesReviews)
          .set(set)
          .where(eq(accountSeriesReviews.id, made));
      expect((await feed(writer))[0]?.type).toBe("SERIES_RATING_LOGGED");
      await change({ content: "", rating: 4 });
      expect((await feed(writer))[0]?.payload.edited).toBeUndefined();
      await change({ content: "Now in words" });
      expect(await feed(writer)).toMatchObject([
        { payload: { rating: 4 }, type: "SERIES_REVIEW_PUBLISHED" },
      ]);
      await change({ rating: 5 });
      expect(await feed(writer)).toMatchObject([
        { payload: { edited: true, rating: 5 } },
      ]);
      await db
        .delete(accountSeriesReviews)
        .where(eq(accountSeriesReviews.id, made));
      expect(await feed(writer)).toEqual([]);
    });

    test("progress, the diary, likes and season ratings enter the feed", async () => {
      const [watcher, show] = [await member(), series()];
      const row = [watcher, show.tmdbId, show.title];
      await sql(
        `insert into account_series (account_id, tmdb_id, title, cursor_season, cursor_episode, watched_count, aired_total, completed_at)
     values ($1, $2, $3, 1, 10, 10, 10, now())`,
        row,
      );
      await sql(
        `insert into account_series_diary (account_id, tmdb_id, title, season_number, episode_number)
     values ($1, $2, $3, 1, 10)`,
        row,
      );
      await sql(
        "insert into account_series_likes (account_id, tmdb_id, title) values ($1, $2, $3)",
        row,
      );
      await sql(
        "insert into account_series_ratings (account_id, tmdb_id, season_number, rating) values ($1, $2, 1, 4)",
        [watcher, show.tmdbId],
      );
      expect((await feed(watcher)).map((item) => item.type)).toEqual([
        "SERIES_COMPLETED",
        "SERIES_DIARY_LOGGED",
        "SERIES_LIKED_ADDED",
        "SERIES_SEASON_RATED",
      ]);
      const set = (change: string) =>
        sql(
          `update account_series set ${change} where account_id = $1 and tmdb_id = $2`,
          [watcher, show.tmdbId],
        );
      await set("completed_at = null, aired_total = 12");
      expect(await feed(watcher)).toHaveLength(4);
      await set("completed_at = now(), watched_count = 12");
      await set("completed_at = null, watched_count = 11");
      expect((await feed(watcher)).map((item) => item.type)).not.toContain(
        "SERIES_COMPLETED",
      );
    });

    test("undoing a quick rating leaves the feed as it was", async () => {
      const [writer, show] = [await member(), series()];
      await review(writer, "Good", show);
      const before = await feed(writer);
      const receipt = crypto.randomUUID();
      const session = asViewer(writer);
      await session.call("save_series_parts", {
        p_change: { liked: true, rating: 2 },
        p_id: receipt,
        p_series: show,
      });
      expect(await feed(writer)).toHaveLength(2);
      await session.call("undo_quick_save", { p_id: receipt });
      expect(await feed(writer)).toEqual(before);
    });

    test("people you follow and search both see a series review", async () => {
      await sql(
        "insert into account_follows (follower_id, following_id, status) values ($1, $2, 'accepted')",
        [reader, author],
      );
      const session = asViewer(reader);
      const proof = await session.call("get_series_social_proof", {
        p_tmdb_id: title.tmdbId,
      });
      expect(proof).toMatchObject([{ account_id: author, reviewed: true }]);
      const found = await session.call("search_reviews", {
        p_query: "winter came",
      });
      expect(found).toContainEqual(
        expect.objectContaining({ id, media: "series", tmdb_id: title.tmdbId }),
      );
    });
  });

  describe("backend/tests/spotlight-film.db", async () => {
    await isolate("backend", []);
    const { asViewer, film, filmRows, newAccount, sql, uuid } = await dbSetup();
    type Film = ReturnType<typeof film>;

    const save = (account: string, title: Film, change: object, id = uuid()) =>
      asViewer(account)
        .call("save_film_parts", { p_change: change, p_film: title, p_id: id })
        .then((answer) => ({ id, ...answer }));

    const undo = (account: string, id: string) =>
      asViewer(account).call("undo_quick_save", { p_id: id });

    const messageOf = (work: Promise<unknown>) =>
      work.then(
        () => null,
        (error: { cause?: { message: string }; message: string }) =>
          error.cause?.message ?? error.message,
      );

    const today = () => new Date().toISOString().slice(0, 10);

    const review = (
      account: string,
      title: Film,
      content: string,
      rating = 4,
    ) =>
      sql(
        `insert into reviews (account_id, tmdb_id, title, content, rating, created_at, updated_at)
     values ($1, $2, $3, $4, $5, '2024-01-01', '2024-01-02')`,
        [account, title.tmdbId, title.title, content, rating],
      );

    const diary = (account: string, title: Film, day: string) =>
      sql(
        `insert into account_diary (account_id, tmdb_id, title, watched_on, watched_at)
     values ($1, $2, $3, $4, $4::date)`,
        [account, title.tmdbId, title.title, day],
      );

    describe("save_film_parts", () => {
      test("a like takes a film off the watchlist, and undo brings it back unwatched", async () => {
        const [account, title] = [await newAccount(), film()];
        await sql(
          `insert into account_watchlist (account_id, tmdb_id, title, created_at)
       values ($1, $2, $3, '2024-05-05')`,
          [account, title.tmdbId, title.title],
        );
        const before = await filmRows(account, title.tmdbId);
        const saved = await save(account, title, { liked: true });
        expect(saved.changed).toEqual(["watched", "like", "watchlist"]);
        const after = await filmRows(account, title.tmdbId);
        expect(after.account_likes).toHaveLength(1);
        expect(after.account_watchlist).toEqual([]);
        expect(await undo(account, saved.id)).toBe("undone");
        expect(await filmRows(account, title.tmdbId)).toEqual(before);
      });

      test("marking a reviewed film touches neither review, rating nor like", async () => {
        const [account, title] = [await newAccount(), film()];
        await diary(account, title, "2024-02-02");
        await review(account, title, "Lovely");
        const before = await filmRows(account, title.tmdbId);
        const saved = await save(account, title, {
          watched: true,
          watchedOn: today(),
        });
        expect(saved.changed).toEqual(["diary"]);
        const after = await filmRows(account, title.tmdbId);
        expect(after.reviews).toEqual(before.reviews);
        expect(after.account_likes).toEqual([]);
        expect(after.account_diary).toHaveLength(2);
        expect(await undo(account, saved.id)).toBe("undone");
        expect(await filmRows(account, title.tmdbId)).toEqual(before);
      });

      test("a new rating keeps the review's text, and undo its rating and date", async () => {
        const [account, title] = [await newAccount(), film()];
        await review(account, title, "Lovely");
        const before = await filmRows(account, title.tmdbId);
        const saved = await save(account, title, { rating: 2.5 });
        expect(saved.changed).toEqual(["rating"]);
        const after = await filmRows(account, title.tmdbId);
        expect(after.reviews).toMatchObject([
          { content: "Lovely", rating: 2.5 },
        ]);
        expect(await undo(account, saved.id)).toBe("undone");
        expect(await filmRows(account, title.tmdbId)).toEqual(before);
      });

      test("a rating on an unseen film marks it watched, and undo leaves nothing", async () => {
        const [account, title] = [await newAccount(), film()];
        const saved = await save(account, title, { rating: 5 });
        expect(saved.changed).toEqual(["watched", "rating"]);
        expect(await undo(account, saved.id)).toBe("undone");
        const after = await filmRows(account, title.tmdbId);
        expect(after.account_watched).toEqual([]);
        expect(after.reviews).toEqual([]);
        expect(after.account_activity).toEqual([]);
      });

      test("everything at once is undone at once", async () => {
        const [account, title] = [await newAccount(), film()];
        const saved = await save(account, title, {
          liked: true,
          rating: 4.5,
          watched: true,
          watchedOn: today(),
        });
        expect(saved.changed).toEqual(["watched", "diary", "rating", "like"]);
        const after = await filmRows(account, title.tmdbId);
        expect(after.account_watched).toMatchObject([
          { payload: title.payload },
        ]);
        expect(after.account_diary).toMatchObject([{ is_rewatch: false }]);
        expect(await undo(account, saved.id)).toBe("undone");
        const left = await filmRows(account, title.tmdbId);
        expect(left.account_diary).toEqual([]);
        expect(left.account_likes).toEqual([]);
        expect(left.account_activity).toEqual([]);
      });

      test("a film already seen changes nothing without a date", async () => {
        const [account, title] = [await newAccount(), film()];
        await save(account, title, { watched: true });
        const before = await filmRows(account, title.tmdbId);
        const again = await save(account, title, { watched: true });
        expect(again.changed).toEqual([]);
        expect(await filmRows(account, title.tmdbId)).toEqual(before);
      });

      test("the watchlist can be joined and left again, but not with a seen film", async () => {
        const [account, title] = [await newAccount(), film()];
        const saved = await save(account, title, { watchlist: true });
        expect(saved.changed).toEqual(["watchlist"]);
        expect(await undo(account, saved.id)).toBe("undone");
        expect(
          (await filmRows(account, title.tmdbId)).account_activity,
        ).toEqual([]);
        await save(account, title, { watched: true });
        expect(await messageOf(save(account, title, { watchlist: true }))).toBe(
          "ALREADY_WATCHED",
        );
      });

      test("a refused date saves no part of the sentence", async () => {
        const [account, title] = [await newAccount(), film()];
        await diary(account, title, "2025-06-06");
        const before = await filmRows(account, title.tmdbId);
        const change = { liked: true, watched: true, watchedOn: "2025-01-01" };
        expect(await messageOf(save(account, title, change))).toBe(
          "DIARY_DATE_BEFORE_LATEST_ENTRY",
        );
        expect(await filmRows(account, title.tmdbId)).toEqual(before);
      });

      test("the same id saves once, also when both arrive together", async () => {
        const [account, title, id] = [await newAccount(), film(), uuid()];
        const change = { watched: true, watchedOn: today() };
        const [first, second] = await Promise.all([
          save(account, title, change, id),
          save(account, title, change, id),
        ]);
        expect(first).toEqual(second);
        expect(
          (await filmRows(account, title.tmdbId)).account_diary,
        ).toHaveLength(1);
        expect(await undo(account, id)).toBe("undone");
        expect(await undo(account, id)).toBe("undone");
      });
    });

    describe("undo_quick_save", () => {
      test("a rating is not undone under a later like, but both are in order", async () => {
        const [account, title] = [await newAccount(), film()];
        const rating = await save(account, title, { rating: 3 });
        const like = await save(account, title, { liked: true });
        const before = await filmRows(account, title.tmdbId);
        expect(await undo(account, rating.id)).toBe("changed");
        expect(await filmRows(account, title.tmdbId)).toEqual(before);
        expect(await undo(account, like.id)).toBe("undone");
        expect(await undo(account, rating.id)).toBe("undone");
        expect((await filmRows(account, title.tmdbId)).account_watched).toEqual(
          [],
        );
      });

      test("text written since is never lost", async () => {
        const [account, title] = [await newAccount(), film()];
        const saved = await save(account, title, { rating: 3 });
        await sql("update reviews set content = 'Mine' where account_id = $1", [
          account,
        ]);
        expect(await undo(account, saved.id)).toBe("changed");
        expect((await filmRows(account, title.tmdbId)).reviews).toMatchObject([
          { content: "Mine" },
        ]);
      });

      test("text added to an older review stays when its rating is undone", async () => {
        const [account, title] = [await newAccount(), film()];
        await review(account, title, "");
        const saved = await save(account, title, { rating: 1 });
        await sql("update reviews set content = 'Mine' where account_id = $1", [
          account,
        ]);
        expect(await undo(account, saved.id)).toBe("undone");
        const after = await filmRows(account, title.tmdbId);
        expect(after.reviews).toMatchObject([{ content: "Mine", rating: 4 }]);
        expect(after.account_activity).toMatchObject([
          { payload: { rating: 4 }, type: "REVIEW_PUBLISHED" },
        ]);
      });

      test("belongs to the account that saved", async () => {
        const [account, other, title] = [
          await newAccount(),
          await newAccount(),
          film(),
        ];
        const saved = await save(account, title, { liked: true });
        expect(await undo(other, saved.id)).toBe("gone");
        expect(await undo(account, uuid())).toBe("gone");
        expect(
          await messageOf(save(other, title, { liked: true }, saved.id)),
        ).not.toBeNull();
        const guest = asViewer(null).call("undo_quick_save", {
          p_id: saved.id,
        });
        expect(await messageOf(guest)).toMatch(/permission denied/);
        const peek = sql(
          "set role authenticated; select * from private.quick_receipts",
        );
        expect(await messageOf(peek)).toMatch(/permission denied/);
        expect(await undo(account, saved.id)).toBe("undone");
      });
    });
  });

  describe("backend/tests/spotlight-list.db", async () => {
    await isolate("backend", []);
    const { asViewer, film, newAccount, sql, uuid } = await dbSetup();
    const undo = (account: string, id: string) =>
      asViewer(account).call("undo_quick_save", { p_id: id });

    const create = (
      account: string,
      items = [film(), film()],
      over: object = {},
      id = uuid(),
    ) =>
      asViewer(account)
        .call("create_quick_list", {
          p_id: id,
          p_items: items,
          p_list: { isPrivate: false, kind: "movie", title: "Night", ...over },
        })
        .then((answer) => ({ receipt: id, ...answer }));

    const add = (
      account: string,
      list: string,
      item: ReturnType<typeof film>,
      id = uuid(),
    ) =>
      asViewer(account)
        .call("add_list_title", { p_id: id, p_item: item, p_list_id: list })
        .then((answer) => ({ id, ...answer }));

    async function rowsOf(list: string) {
      return {
        activity: await sql(
          "select * from account_activity where list_id = $1",
          [list],
        ),
        items: await sql(
          "select * from list_items where list_id = $1 order by position",
          [list],
        ),
        lists: await sql("select * from lists where id = $1", [list]),
      };
    }

    describe("create_quick_list", () => {
      test("makes one list of 50 in order, once, and undo takes it away", async () => {
        const account = await newAccount();
        const items = Array.from({ length: 50 }, () => film());
        const made = await create(account, items, { isPrivate: true });
        const again = await create(account, items, {}, made.receipt);
        expect(again).toEqual(made);
        const rows = await rowsOf(made.id);
        expect(rows.lists).toMatchObject([
          {
            is_private: true,
            items_count: 50,
            slug: made.slug,
            title: "Night",
          },
        ]);
        expect(rows.items.map((item) => item.tmdb_id)).toEqual(
          items.map((item) => item.tmdbId),
        );
        expect(await undo(account, made.receipt)).toBe("undone");
        expect(await rowsOf(made.id)).toEqual({
          activity: [],
          items: [],
          lists: [],
        });
      });

      test.each([
        ["renamed", "update lists set title = 'Mine' where id = $1"],
        [
          "shortened",
          "delete from list_items where list_id = $1 and position = 1",
        ],
        [
          "reordered",
          "update list_items set position = 9 where list_id = $1 and position = 1",
        ],
        [
          "liked",
          "insert into list_likes (list_id, account_id) select $1, id from accounts where id not in (select account_id from lists where id = $1) limit 1",
        ],
      ])("stays once it was %s", async (_name, change) => {
        const account = await newAccount();
        await newAccount();
        const made = await create(account);
        await sql(change, [made.id]);
        expect(await undo(account, made.receipt)).toBe("changed");
        expect((await rowsOf(made.id)).lists).toHaveLength(1);
      });

      test("a list deleted by hand has nothing left to undo", async () => {
        const account = await newAccount();
        const made = await create(account);
        await sql("delete from lists where id = $1", [made.id]);
        expect(await undo(account, made.receipt)).toBe("changed");
      });
    });

    describe("add_list_title", () => {
      test("adds at the end, and undo restores the list and its date", async () => {
        const [account, title] = [await newAccount(), film()];
        const { id: list } = await create(account);
        await sql("update lists set updated_at = '2024-01-01' where id = $1", [
          list,
        ]);
        const before = await rowsOf(list);
        const saved = await add(account, list, title);
        expect(saved).toMatchObject({ added: true, title: "Night" });
        expect((await rowsOf(list)).items.at(-1)).toMatchObject({
          position: 3,
          tmdb_id: title.tmdbId,
        });
        expect(await undo(account, saved.id)).toBe("undone");
        expect(await rowsOf(list)).toEqual(before);
      });

      test("a title already there is left alone, by undo too", async () => {
        const [account, title] = [await newAccount(), film()];
        const { id: list } = await create(account, [title]);
        const before = await rowsOf(list);
        const saved = await add(account, list, title);
        expect(saved.added).toBe(false);
        expect(await undo(account, saved.id)).toBe("undone");
        expect(await rowsOf(list)).toEqual(before);
      });

      test("a title taken out and put back since is not undone", async () => {
        const [account, title] = [await newAccount(), film()];
        const { id: list } = await create(account);
        const saved = await add(account, list, title);
        await sql(
          "delete from list_items where list_id = $1 and tmdb_id = $2",
          [list, title.tmdbId],
        );
        await add(account, list, title);
        expect(await undo(account, saved.id)).toBe("changed");
      });

      test("another account's list is out of reach", async () => {
        const [account, other] = [await newAccount(), await newAccount()];
        const { id: list } = await create(account);
        await expect(add(other, list, film())).rejects.toThrow();
        expect((await rowsOf(list)).items).toHaveLength(2);
      });
    });
  });

  describe("backend/tests/spotlight-series.db", async () => {
    await isolate("backend", []);
    const { asViewer, newAccount, series, seriesRows, sql, uuid } =
      await dbSetup();
    type Series = ReturnType<typeof series>;

    const save = (
      account: string,
      title: Series,
      change: object,
      id = uuid(),
    ) =>
      asViewer(account)
        .call("save_series_parts", {
          p_change: change,
          p_id: id,
          p_series: title,
        })
        .then((answer) => ({ id, ...answer }));

    const undo = (account: string, id: string) =>
      asViewer(account).call("undo_quick_save", { p_id: id });

    const through = (
      season: number,
      watchedCount: number,
      completed = false,
    ) => ({
      airedTotal: 73,
      completed,
      episode: 10,
      season,
      watchedCount,
    });

    const today = () => new Date().toISOString().slice(0, 10);

    const started = (account: string, title: Series, season = 1) =>
      sql(
        `insert into account_series (account_id, tmdb_id, title, cursor_season, cursor_episode,
       watched_count, aired_total, started_at, last_watched_at, created_at, updated_at)
     values ($1, $2, $3, $4, 10, 10, 73, '2024-01-01', '2024-02-01', '2024-01-01', '2024-02-02')`,
        [account, title.tmdbId, title.title, season],
      );

    const rowsOf = (account: string, title: Series) =>
      seriesRows(account, title.tmdbId);

    describe("save_series_parts", () => {
      test("a season moves progress, rates that season, and is undone exactly", async () => {
        const [account, title] = [await newAccount(), series()];
        await started(account, title);
        await sql(
          `insert into account_series_ratings (account_id, tmdb_id, season_number, rating)
       values ($1, $2, 1, 4)`,
          [account, title.tmdbId],
        );
        const before = await rowsOf(account, title);
        const saved = await save(account, title, {
          progress: through(3, 30),
          seasonRating: { rating: 5, season: 3 },
          watchedOn: today(),
        });
        expect(saved.changed).toEqual(["watched", "diary", "rating"]);
        const after = await rowsOf(account, title);
        expect(after.account_series).toMatchObject([
          { cursor_episode: 10, cursor_season: 3, watched_count: 30 },
        ]);
        expect(after.account_series).toMatchObject([
          { started_at: "2024-01-01T00:00:00+00:00" },
        ]);
        expect(after.account_series_ratings).toMatchObject([
          { rating: 4, season_number: 1 },
          { rating: 5, season_number: 3 },
        ]);
        expect(after.account_series_diary).toMatchObject([
          { episode_number: 10, is_rewatch: false, season_number: 3 },
        ]);
        expect(await undo(account, saved.id)).toBe("undone");
        expect(await rowsOf(account, title)).toEqual(before);
      });

      test("a series from the watchlist goes back to it, unstarted", async () => {
        const [account, title] = [await newAccount(), series()];
        await sql(
          `insert into account_series_watchlist (account_id, tmdb_id, title, created_at)
       values ($1, $2, $3, '2024-05-05')`,
          [account, title.tmdbId, title.title],
        );
        const before = await rowsOf(account, title);
        const saved = await save(account, title, {
          liked: true,
          progress: through(8, 73, true),
        });
        expect(saved.changed).toEqual(["watched", "like", "watchlist"]);
        const [row] = (await rowsOf(account, title)).account_series as {
          completed_at: string | null;
        }[];
        expect(row?.completed_at).not.toBeNull();
        expect(await undo(account, saved.id)).toBe("undone");
        expect(await rowsOf(account, title)).toEqual(before);
      });

      test("a passed season keeps progress and the diary, but takes the rating", async () => {
        const [account, title] = [await newAccount(), series()];
        await started(account, title, 5);
        const before = await rowsOf(account, title);
        const saved = await save(account, title, {
          progress: through(3, 30),
          seasonRating: { rating: 2, season: 3 },
          watchedOn: today(),
        });
        expect(saved.changed).toEqual(["rating"]);
        const after = await rowsOf(account, title);
        expect(after.account_series).toEqual(before.account_series);
        expect(after.account_series_diary).toEqual([]);
        expect(await undo(account, saved.id)).toBe("undone");
        expect(await rowsOf(account, title)).toEqual(before);
      });

      test("a series rating keeps the review and progress", async () => {
        const [account, title] = [await newAccount(), series()];
        await sql(
          `insert into account_series_reviews (account_id, tmdb_id, title, content, rating, updated_at)
       values ($1, $2, $3, 'Winter', 3, '2024-01-01')`,
          [account, title.tmdbId, title.title],
        );
        const before = await rowsOf(account, title);
        const saved = await save(account, title, { rating: 4.5 });
        expect(saved.changed).toEqual(["rating"]);
        const after = await rowsOf(account, title);
        expect(after.account_series).toEqual([]);
        expect(after.account_series_reviews).toMatchObject([
          { content: "Winter", rating: 4.5 },
        ]);
        expect(await undo(account, saved.id)).toBe("undone");
        expect(await rowsOf(account, title)).toEqual(before);
      });

      test("the watchlist refuses a started series", async () => {
        const [account, title] = [await newAccount(), series()];
        const saved = await save(account, title, { watchlist: true });
        expect(saved.changed).toEqual(["watchlist"]);
        expect(await undo(account, saved.id)).toBe("undone");
        await started(account, title);
        await expect(
          save(account, title, { watchlist: true }),
        ).rejects.toThrow();
      });

      test("the same id saves once", async () => {
        const [account, title, id] = [await newAccount(), series(), uuid()];
        const change = { progress: through(1, 10), watchedOn: today() };
        await save(account, title, change, id);
        await save(account, title, change, id);
        expect(
          (await rowsOf(account, title)).account_series_diary,
        ).toHaveLength(1);
      });

      test("a wrong rating saves nothing", async () => {
        const [account, title] = [await newAccount(), series()];
        const change = { progress: through(1, 10), rating: 5.5 };
        await expect(save(account, title, change)).rejects.toThrow();
        expect((await rowsOf(account, title)).account_series).toEqual([]);
      });
    });

    describe("undoing a series", () => {
      test("does nothing once an episode or an episode rating followed", async () => {
        const [account, title] = [await newAccount(), series()];
        const first = await save(account, title, { progress: through(1, 10) });
        const second = await save(account, title, { progress: through(2, 20) });
        const before = await rowsOf(account, title);
        expect(await undo(account, first.id)).toBe("changed");
        expect(await rowsOf(account, title)).toEqual(before);
        expect(await undo(account, second.id)).toBe("undone");
        await sql(
          `insert into account_series_ratings (account_id, tmdb_id, season_number, episode_number, rating)
       values ($1, $2, 1, 3, 4)`,
          [account, title.tmdbId],
        );
        expect(await undo(account, first.id)).toBe("changed");
      });

      test("survives the new episodes a page read counts in between", async () => {
        const [account, title] = [await newAccount(), series()];
        const saved = await save(account, title, { progress: through(1, 10) });
        await sql(
          "update account_series set aired_total = 74 where account_id = $1",
          [account],
        );
        expect(await undo(account, saved.id)).toBe("undone");
        expect((await rowsOf(account, title)).account_series).toEqual([]);
      });

      test("never loses text written since", async () => {
        const [account, title] = [await newAccount(), series()];
        const saved = await save(account, title, { rating: 4 });
        await sql(
          "update account_series_reviews set content = 'Mine' where account_id = $1",
          [account],
        );
        expect(await undo(account, saved.id)).toBe("changed");
        expect(
          (await rowsOf(account, title)).account_series_reviews,
        ).toMatchObject([{ content: "Mine" }]);
      });
    });
  });
  describe("backend/follows.db", async () => {
    const signedIn = now(() => ({ id: null as string | null }));
    await isolate("backend", [
      [
        "#lib/auth",
        async (original) => ({
          ...(await original<object>()),
          getOptionalUser: async () =>
            signedIn.id ? { id: signedIn.id } : null,
          requireUser: async () => ({ id: signedIn.id }),
          getViewerSession: async () => asViewer(signedIn.id),
        }),
      ],
    ]);
    const { actions } = await import("#features/follows");
    const { asViewer, newAccount, sql } = await dbSetup();

    const member = async (isPrivate = false) => {
      const id = await newAccount();
      const name = `m${id.slice(0, 8)}`;
      await sql(
        "update accounts set username = $2, display_name = $2, is_private = $3 where id = $1",
        [id, name, isPrivate],
      );
      return id;
    };
    const between = async (from: string, to: string) =>
      (
        await sql<{ status: string }>(
          "select status from account_follows where follower_id = $1 and following_id = $2",
          [from, to],
        )
      )[0]?.status ?? null;

    test("an open account is followed at once, and can be left", async () => {
      const [ada, bob] = [await member(), await member()];
      signedIn.id = ada;
      expect(await actions.followUserAction(bob)).toMatchObject({
        success: true,
        status: "accepted",
      });
      expect(await between(ada, bob)).toBe("accepted");
      expect(await between(bob, ada)).toBeNull();
      expect(await actions.followUserAction(bob)).toMatchObject({
        success: true,
      });
      expect(await actions.unfollowUserAction(bob)).toMatchObject({
        success: true,
        status: null,
      });
      expect(await between(ada, bob)).toBeNull();
    });

    test("a locked account has to say yes first", async () => {
      const [ada, locked] = [await member(), await member(true)];
      signedIn.id = ada;
      expect(await actions.followUserAction(locked)).toMatchObject({
        success: true,
        status: "pending",
      });
      expect(await between(ada, locked)).toBe("pending");
    });

    test("nobody follows themselves, or someone who is not there", async () => {
      const ada = await member();
      signedIn.id = ada;
      expect((await actions.followUserAction(ada)).success).toBe(false);
      expect(
        (await actions.followUserAction("0b6f7a4e-2c1d-4e5f-8a9b-0c1d2e3f4a5b"))
          .success,
      ).toBe(false);
      expect((await actions.followUserAction("not-an-id")).success).toBe(false);
    });
  });
}

describe("reordering a list by dragging", () => {
  const rows = [0, 50, 100, 150].map((top) => ({ height: 50, top }));

  it("keeps the row's place until it passes the middle of another", async () => {
    const { slotFor } = await import("@/motion/reorder/model");
    expect(slotFor(rows, 1, 0)).toBe(1);
    expect(slotFor(rows, 1, 49)).toBe(1);
    expect(slotFor(rows, 1, 51)).toBe(2);
    expect(slotFor(rows, 1, -51)).toBe(0);
    expect(slotFor(rows, 0, 999)).toBe(3);
    expect(slotFor(rows, 3, -999)).toBe(0);
  });

  it("scrolls only near an edge, faster the closer the pointer is", async () => {
    const { edgeScroll } = await import("@/motion/reorder/model");
    expect(edgeScroll(200, 100, 400)).toBe(0);
    expect(edgeScroll(120, 100, 400)).toBe(-6);
    expect(edgeScroll(100, 100, 400)).toBe(-12);
    expect(edgeScroll(50, 100, 400)).toBe(-12);
    expect(edgeScroll(380, 100, 400)).toBe(6);
    expect(edgeScroll(500, 100, 400)).toBe(12);
  });
});
