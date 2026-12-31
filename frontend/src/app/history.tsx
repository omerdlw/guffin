import { type JSX, useEffect } from "react";
import {
  type DataStrategyResult,
  type MiddlewareFunction,
  PrefetchPageLinks,
  useLocation,
  useMatches,
  useRevalidator,
} from "react-router";
import { useStore } from "@omerdlw/core/hooks";
import { prefetches } from "@/lib/router";
import { setRefresh } from "@/lib/stale";
import {
  comingMember,
  forgetMember,
  guessMember,
  memberIn,
} from "@/features/account/ahead";
import { memberOf } from "@/motion/choreography/veil";
import {
  awaitsHead,
  darken,
  pressedFace,
  reelsTo,
} from "@/motion/choreography/hand-off";
import { haltPage, returnTo } from "@/motion/core/scroll";

type Results = Record<string, DataStrategyResult>;

const PAGES_KEPT = 30;

const kept = new Map<string, Results>();

let shown = "";
let shownPath = "";
let shownAt = 0;
const left = new Map<string, number>();

const HEAD_MS = 900;

const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function meet(results: Results, ms: number, url: URL): Promise<void> {
  const heads = Object.values(results).map(
    ({ result }) => (result as { page?: unknown } | null | undefined)?.page,
  );
  const read = await Promise.race([
    Promise.all(heads).catch(() => []),
    pause(ms).then(() => []),
  ]);
  const member = memberIn(read, url);
  if (member) comingMember.publish(member);
}

const FILM_MS = 6000;

async function wholeFilm(results: Results): Promise<void> {
  const read = Object.values(results).map(async ({ result }) => {
    const page = await (
      result as { page?: Promise<{ collection?: unknown }> } | null | undefined
    )?.page;
    await page?.collection;
  });
  await Promise.race([Promise.allSettled(read), pause(FILM_MS)]);
}

const entryKey = (): string => window.history.state?.key ?? "default";
const entryAt = (): number => window.history.state?.idx ?? 0;

export const recallPage: MiddlewareFunction<Results> = async () => {
  const key = entryKey();
  return key === shown ? undefined : kept.get(key);
};

export const enterDark: MiddlewareFunction<Results> = async (
  { request },
  next,
) => {
  const url = new URL(request.url);
  const to = url.pathname;
  const here = window.location.pathname;
  const recalled = here === to;
  if (to !== shownPath) haltPage();
  left.set(shown, window.scrollY);
  const member = memberOf(to);
  const meets =
    member !== null && member !== memberOf(recalled ? shownPath : here);
  if (meets) {
    const guess = guessMember(url, pressedFace(to));
    comingMember.publish(guess);
    request.signal.addEventListener(
      "abort",
      () => forgetMember(guess.username),
      { once: true },
    );
  }
  const dark = darken(
    recalled ? shownPath || to : here,
    to,
    request.signal,
    recalled ? (entryAt() > shownAt ? "forth" : "back") : "press",
    left.get(entryKey()),
  );
  const results = await next();
  const met = meets && meet(results, awaitsHead(to) ? HEAD_MS : 0, url);
  await Promise.all([dark, met]);
  const along = reelsTo(to);
  if (along) await wholeFilm(results);
  if (along && recalled) left.set(entryKey(), 0);
  return results;
};

export function PageHistory(): JSX.Element[] {
  const { key, pathname } = useLocation();
  const matches = useMatches();
  const { revalidate } = useRevalidator();
  const hrefs = useStore(prefetches);

  useEffect(() => {
    shown = key;
    shownPath = pathname;
    shownAt = entryAt();
    kept.delete(key);
    const pages = matches.slice(1);
    if (pages.some((match) => match.loaderData === undefined)) return;
    kept.set(
      key,
      Object.fromEntries(
        pages.map(({ id, loaderData }) => [
          id,
          { result: loaderData, type: "data" as const },
        ]),
      ),
    );
    for (const oldest of kept.keys()) {
      if (kept.size <= PAGES_KEPT) break;
      kept.delete(oldest);
      left.delete(oldest);
    }
  }, [key, matches, pathname]);

  useEffect(() => {
    const top = left.get(key);
    return top && !window.location.hash ? returnTo(top) : undefined;
  }, [key]);

  useEffect(
    () =>
      setRefresh(async () => {
        kept.clear();
        await revalidate();
      }),
    [revalidate],
  );

  return hrefs.map((href) => <PrefetchPageLinks key={href} page={href} />);
}
