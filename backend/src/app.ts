import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { endpointOf, STALE_HEADER } from "@guffin/shared/lib/endpoint";
import { MEDIA_UPLOAD_URL } from "@guffin/shared/features/settings/media";
import { POST_MEDIA_URL } from "@guffin/shared/features/posts/model";
import * as cron from "./cron";
import * as account from "#features/account";
import * as auth from "#features/auth";
import * as company from "#features/company";
import * as diary from "#features/diary";
import * as follows from "#features/follows";
import * as hold from "#features/hold";
import * as home from "#features/home";
import * as letterboxd from "#features/letterboxd";
import * as library from "#features/library";
import * as lists from "#features/lists";
import * as log from "#features/log";
import * as movie from "#features/movie";
import * as moderation from "#features/moderation";
import * as notifications from "#features/notifications";
import * as overview from "#features/overview";
import * as person from "#features/person";
import * as posts from "#features/posts";
import * as postMedia from "#features/posts.media";
import * as reviews from "#features/reviews";
import * as safety from "#features/safety";
import * as search from "#features/search";
import * as series from "#features/series";
import * as spotlight from "#features/spotlight";
import { inRequest, sentCookies, stalePages } from "#lib/request";
import { route } from "#lib/route";
import { getOutsideRatings } from "#lib/mdblist";
import { getSitemapSources } from "#lib/sitemap";
import {
  getAmbientPalette,
  getBackdropFocus,
  getCoverPalette,
  getFilmLogos,
  getLogoInk,
  getMovieAwards,
  getMovieDetails,
  getMovieImages,
  getPersonAwards,
  getSeasonCounts,
  getSeasonDetails,
  getSeriesAwards,
  getSeriesDetails,
  getTitleLogo,
} from "#lib/tmdb";

export const services = {
  getAmbientPalette,
  getBackdropFocus,
  getCoverPalette,
  getFilmLogos,
  getLogoInk,
  getMovieAwards,
  getMovieDetails,
  getMovieImages,
  getOutsideRatings,
  getPersonAwards,
  getSeasonCounts,
  getSeasonDetails,
  getSeriesAwards,
  getSeriesDetails,
  getSitemapSources,
  getTitleLogo,
};

type Handler = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

type Routes = Record<
  string,
  Partial<Record<(typeof METHODS)[number], Handler>>
>;

type Call = (...args: unknown[]) => unknown;

const METHODS = ["GET", "POST", "PATCH", "DELETE"] as const;

const ACTION_BYTES = 1024 * 1024;

const ARGS = z.object({ args: z.array(z.unknown()) });

const ROUTES: Routes[] = [
  account.routes,
  auth.routes,
  cron.routes,
  follows.routes,
  log.routes,
  notifications.routes,
  person.routes,
  postMedia.routes,
  search.routes,
  spotlight.routes,
];

const ACTIONS = {
  account: account.actions,
  company: company.actions,
  follows: follows.actions,
  hold: hold.actions,
  letterboxd: letterboxd.actions,
  library: library.actions,
  lists: lists.actions,
  "log/movie": log.movieActions,
  "log/series": log.seriesActions,
  movie: movie.actions,
  moderation: moderation.actions,
  posts: posts.actions,
  reviews: reviews.actions,
  safety: safety.actions,
  spotlight: spotlight.actions,
};

const READS = {
  account: account.reads,
  "account/overview": overview.reads,
  company: company.reads,
  diary: diary.reads,
  home: home.reads,
  library: library.reads,
  lists: lists.reads,
  movie: movie.reads,
  person: person.reads,
  moderation: moderation.reads,
  posts: posts.reads,
  reviews: reviews.reads,
  series: series.reads,
  services,
};

export const app = new Hono();

app.use((context, next) =>
  inRequest(context.req.raw.headers, async () => {
    await next();
    for (const cookie of sentCookies())
      context.header("set-cookie", cookie, { append: true });
    if (stalePages().length > 0)
      context.header(STALE_HEADER, JSON.stringify(stalePages()));
  }),
);

app.use("/api/actions/*", bodyLimit({ maxSize: ACTION_BYTES }));
app.use(MEDIA_UPLOAD_URL, account.limitUploads);
app.use(POST_MEDIA_URL, postMedia.limitUploads);

function mount(path: string, method: string, handler: Handler): void {
  app.on(method, path, (context) =>
    handler(context.req.raw, { params: Promise.resolve(context.req.param()) }),
  );
}

function mountCalls(
  prefix: string,
  groups: Record<string, object>,
  name: string,
  caller?: "frontend",
): void {
  for (const [group, calls] of Object.entries(groups))
    for (const [key, call] of Object.entries(calls as Record<string, Call>))
      mount(
        `${prefix}/${group}/${endpointOf(key)}`,
        "POST",
        route({ body: ARGS, caller, name }, async ({ body: { args } }) => ({
          value: await call(...args),
        })),
      );
}

for (const routes of ROUTES)
  for (const [path, handlers] of Object.entries(routes))
    for (const method of METHODS) {
      const handler = handlers[method];
      if (handler) mount(path, method, handler);
    }

mountCalls("/api/actions", ACTIONS, "Action");
mountCalls("/internal", READS, "Page read", "frontend");

app.get("/health", (context) => context.json({ ok: true }));
