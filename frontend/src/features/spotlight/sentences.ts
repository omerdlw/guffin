import type { ReactNode } from "react";
import { globalEvents } from "@omerdlw/core/events";
import type {
  Sentence,
  SentenceBlank,
  SentenceOutcome,
  SentenceUndone,
  SentenceValue,
  SentenceValues,
} from "@omerdlw/core/spotlight";
import {
  SERIES_LOG_CHANGE,
  type SeriesLogChange,
} from "@/features/log/series/state";
import type { SeriesLog } from "@guffin/shared/features/log/series/model";
import { getAiredSeasonsAction } from "@/features/log/series/actions";
import { getTitleListsAction } from "@/features/lists/actions";
import {
  countTitles,
  LIST_TITLE_MAX,
} from "@guffin/shared/features/lists/model";
import { REVIEW_EVENTS } from "@guffin/shared/features/reviews/model";
import { listHref, titleHref } from "@guffin/shared/lib/site";
import { isUuid } from "@guffin/shared/lib/params";
import {
  addToListAction,
  createSpotlightListAction,
  getSpotlightCastAction,
  saveTitleAction,
  undoSpotlightAction,
} from "./actions";
import {
  findAnything,
  findForList,
  findTitles,
  readFilms,
  readTarget,
} from "./lookups";
import {
  SPOTLIGHT_TITLES_MAX,
  type SpotlightChange,
  type SpotlightKind,
  type SpotlightLog,
  type SpotlightResult,
  type SpotlightTarget,
} from "@guffin/shared/features/spotlight/model";
import { placeHref } from "./places";

const CHANGED_SINCE = "This has changed since, so it stays as it is";
const GONE = "It's too late to undo this";

const BOTH: readonly SpotlightKind[] = ["movie", "series"];

const DAY: SentenceBlank = {
  initial: () => [{ key: "today", label: "Today" }],
  label: "Day",
  none: "No date",
  past: true,
  placeholder: "a day",
  type: "date",
};

const FINISHED_DAY: SentenceBlank = {
  ...DAY,
  initial: () => [{ key: "none", label: "No date" }],
};

const STARS = { label: "Rating", type: "stars" } as const;

const EXTRAS = {
  like: { label: "Like", optional: true, placeholder: "like", type: "switch" },
  rating: { ...STARS, optional: true, placeholder: "rating" },
} as const satisfies Record<string, SentenceBlank>;

const PRIVACY: readonly SentenceValue[] = [
  { icon: "solar:lock-linear", key: "private", label: "private" },
  { icon: "solar:global-linear", key: "public", label: "public" },
];

const titleBlank = (kinds: readonly SpotlightKind[]): SentenceBlank => ({
  find: (query, { signal }) => findTitles(query, signal, kinds),
  label: kinds.length > 1 ? "Title" : kinds[0] === "movie" ? "Film" : "Series",
  placeholder:
    kinds.length > 1 ? "a title" : kinds[0] === "movie" ? "a film" : "a series",
  type: "search",
});

const SEASON: SentenceBlank = {
  after: "title",
  label: "Season",
  options: async ({ values }) => {
    const target = readTarget(values.title?.[0]);
    if (!target) return [];
    const result = await getAiredSeasonsAction(target.tmdbId);
    if (!result.success) throw new Error(result.error);
    return result.seasons
      .filter(({ season }) => season > 0)
      .map(({ name, season }) => {
        const label = `Season ${season}`;
        return {
          key: String(season),
          label,
          ...(name && name !== label ? { detail: name } : {}),
        };
      });
  },
  placeholder: "a season",
  type: "choice",
};

const listBlank = (username: string | null): SentenceBlank => ({
  after: "title",
  label: "List",
  options: async ({ values }) => {
    const target = readTarget(values.title?.[0]);
    if (!target) return [];
    if (!username)
      return [
        {
          icon: "solar:list-linear",
          key: "later",
          label: "one of your lists",
        },
      ];
    const result = await getTitleListsAction(target.kind, target.tmdbId);
    if (!result.success) throw new Error(result.error);
    const held = new Set(result.memberships);
    return result.lists.map((list) => ({
      detail: held.has(list.id)
        ? "Already in it"
        : countTitles(list.itemsCount, target.kind),
      icon: list.isPrivate ? "solar:lock-linear" : "solar:list-linear",
      key: list.id,
      label: list.title,
    }));
  },
  placeholder: "a list",
  type: "choice",
});

const about = (kinds: readonly SpotlightKind[]) => ({ blank: "title", kinds });

const failed = (reason: string): SentenceOutcome => ({
  reason,
  status: "failed",
});

const done = (result: SpotlightResult, undo?: UndoData): SentenceOutcome => ({
  result,
  status: "done",
  ...(undo ? { undo } : {}),
});

type UndoData = { id: string; target: SpotlightTarget | null };

function announce({ kind, tmdbId }: SpotlightTarget, log: SpotlightLog): void {
  if (kind === "movie")
    globalEvents.emit(REVIEW_EVENTS.CHANGE, { log, reason: "save", tmdbId });
  else
    globalEvents.emit(SERIES_LOG_CHANGE, {
      log: log as SeriesLog,
      seriesId: tmdbId,
    } satisfies SeriesLogChange);
}

function readChange(values: SentenceValues): SpotlightChange {
  const { day, like, rating, season, stars } = values;
  const score = (rating ?? stars)?.[0]?.key;
  const picked = season?.[0]?.key;
  const on = day?.[0]?.key;
  return {
    ...(on ? { day: on === "none" ? null : on } : {}),
    ...(picked ? { season: Number(picked) } : {}),
    ...(score ? { rating: Number(score) } : {}),
    ...(like?.length ? { liked: true as const } : {}),
  };
}

export function createSpotlightSentences({
  navigate,
  refresh,
  render,
  username,
}: {
  navigate: (href: string) => unknown;
  refresh: () => void;
  render: (result: SpotlightResult) => ReactNode;
  username: string | null;
}): Sentence[] {
  const save = async (
    id: string,
    [title]: readonly SentenceValue[],
    change: SpotlightChange,
  ): Promise<SentenceOutcome> => {
    const target = readTarget(title);
    if (!target || !title) return failed("Pick a title first");
    const result = await saveTitleAction(
      id,
      target.kind,
      target.tmdbId,
      change,
    );
    if (!result.success) return failed(result.error);
    announce(target, result.log);
    const { canUndo, changed, implied } = result;
    return done(
      { change, changed, implied, target, title, type: "saved" },
      canUndo ? { id, target } : undefined,
    );
  };

  const undo = async (data: unknown): Promise<SentenceUndone> => {
    const { id, target } = data as UndoData;
    const result = await undoSpotlightAction(id, target);
    if (!result.success) return { reason: result.error, status: "failed" };
    if (target && result.log) announce(target, result.log);
    if (!target) refresh();
    if (result.outcome === "undone") return { status: "undone" };
    return {
      reason: result.outcome === "gone" ? GONE : CHANGED_SINCE,
      status: "changed",
    };
  };

  const saving = {
    needsAccount: true,
    render: (result: unknown) => render(result as SpotlightResult),
    undo,
  };

  const saves = ({
    blanks,
    change = readChange,
    kinds = BOTH,
    ...sentence
  }: Pick<Sentence, "icon" | "id" | "short" | "text" | "words"> & {
    blanks?: Sentence["blanks"];
    change?: (values: SentenceValues) => SpotlightChange;
    kinds?: readonly SpotlightKind[];
  }): Sentence => ({
    ...saving,
    ...sentence,
    blanks: { ...blanks, title: titleBlank(kinds) },
    run: ({ id, values }) => save(id, values.title, change(values)),
    subject: about(kinds),
  });

  const watch = (
    kind: SpotlightKind,
    text: string,
    blanks?: Sentence["blanks"],
  ): Sentence =>
    saves({
      blanks: { day: DAY, ...blanks, ...EXTRAS },
      icon: "solar:eye-linear",
      id: `watch-${kind}`,
      kinds: [kind],
      short: "Watched",
      text,
      words: ["mark", "watched", "watch", "log", "seen"],
    });

  return [
    watch("movie", "Mark {title} watched on {day} {rating} {like}"),
    watch(
      "series",
      "Mark {title} watched through {season} on {day} {rating} {like}",
      { day: FINISHED_DAY, season: SEASON },
    ),
    saves({
      blanks: { stars: { ...STARS, placeholder: "stars" } },
      icon: "solar:star-linear",
      id: "rate",
      short: "Rate",
      text: "Rate {title} {stars}",
      words: ["rate", "stars", "rating"],
    }),
    saves({
      change: () => ({ liked: true }),
      icon: "solar:heart-linear",
      id: "like",
      short: "Like",
      text: "Like {title}",
      words: ["like", "love"],
    }),
    saves({
      change: () => ({ watchlist: true }),
      icon: "solar:bookmark-linear",
      id: "watchlist",
      short: "Watchlist",
      text: "Add {title} to your watchlist",
      words: ["add", "watchlist", "save"],
    }),
    {
      ...saving,
      blanks: {
        list: listBlank(username),
        title: titleBlank(BOTH),
      },
      check: ({ list }) =>
        username && !isUuid(list[0].key) ? "Choose one of your lists" : null,
      icon: "solar:list-linear",
      id: "add-to-list",
      short: "List",
      run: async ({ id, values }) => {
        const [title] = values.title;
        const target = readTarget(title);
        if (!target) return failed("Pick a title first");
        const result = await addToListAction(
          id,
          target.kind,
          target.tmdbId,
          values.list[0].key,
        );
        if (!result.success) return failed(result.error);
        refresh();
        return done(
          {
            added: result.added,
            href: username ? listHref(username, result.slug) : null,
            name: result.title,
            title,
            type: "listed",
          },
          result.added ? { id, target: null } : undefined,
        );
      },
      subject: about(BOTH),
      text: "Add {title} to {list}",
      words: ["add", "list", "put"],
    },
    {
      ...saving,
      blanks: {
        name: {
          label: "Name",
          maxLength: LIST_TITLE_MAX,
          placeholder: "a name",
          type: "text",
        },
        privacy: {
          label: "Who can see it",
          options: () => PRIVACY,
          placeholder: "private or public",
          type: "choice",
        },
        titles: {
          find: (query, { signal, values }) =>
            findForList(query, signal, values.titles?.[0]),
          label: "Titles",
          many: true,
          placeholder: "films or series",
          type: "search",
        },
      },
      check: ({ titles }) => {
        const kinds = new Set(
          titles.map((title) => readTarget(title)?.kind ?? "movie"),
        );
        if (kinds.size > 1) return "A list takes films or series, not both";
        const { size } = new Set(titles.flatMap(readFilms));
        return size > SPOTLIGHT_TITLES_MAX
          ? `A new list takes up to ${SPOTLIGHT_TITLES_MAX} titles. These are ${size}`
          : null;
      },
      icon: "solar:list-plus-linear",
      id: "new-list",
      run: async ({ id, values }) => {
        const kind = readTarget(values.titles[0])?.kind ?? "movie";
        const name = values.name[0].label;
        const result = await createSpotlightListAction(
          id,
          { isPrivate: values.privacy[0].key === "private", kind, title: name },
          [...new Set(values.titles.flatMap(readFilms))],
        );
        if (!result.success) return failed(result.error);
        refresh();
        return done(
          {
            count: result.count,
            href: username ? listHref(username, result.slug) : null,
            kind,
            name,
            pictures: values.titles.flatMap(({ picture }) => picture ?? []),
            type: "made",
          },
          { id, target: null },
        );
      },
      text: "Make a {privacy} list called {name} with {titles}",
      words: [
        "make",
        "make a",
        "make a list",
        "create",
        "create a",
        "create a list",
        "new list",
      ],
    },
    {
      blanks: { title: titleBlank(BOTH) },
      icon: "solar:users-group-rounded-linear",
      id: "cast",
      short: "Cast",
      render: saving.render,
      run: async ({ values }) => {
        const target = readTarget(values.title[0]);
        if (!target) return failed("Pick a title first");
        const result = await getSpotlightCastAction(target.kind, target.tmdbId);
        return result.success
          ? done({ cast: result.cast, type: "cast" })
          : failed(result.error);
      },
      subject: about(BOTH),
      text: "Show the cast of {title}",
      words: ["cast", "show", "show the cast of", "actors", "who is in"],
    },
    {
      blanks: {
        place: {
          find: (query, { signal }) => findAnything(query, signal, username),
          label: "Place",
          placeholder: "a page or title",
          type: "search",
        },
      },
      icon: "solar:arrow-right-linear",
      id: "go",
      short: "Open",
      run: async ({ values }) => {
        const [place] = values.place;
        const target = readTarget(place);
        const href = target
          ? titleHref(target.kind, target.tmdbId)
          : placeHref(place.key.replace(/^place:/, ""), username);
        if (!href) return failed("Sign in to open your own pages");
        await navigate(href);
        return { status: "left" };
      },
      subject: { blank: "place", kinds: ["place", ...BOTH] },
      text: "Go to {place}",
      words: ["go", "go to", "open"],
    },
  ];
}
