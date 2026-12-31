# Architecture

Guffin in two halves that run on their own: a frontend that draws and a backend
that knows. How it is drawn, with `@omerdlw/ui-sdk`, is in
`frontend/docs/design.md`.

## 1. The picture

```text
browser ──► frontend :3000 ──► backend :4000 ──► Postgres
            React Router       Hono on Node       TMDB, MDBList, Resend
            on Vite
```

```text
Guffin/
├── frontend/   pages, components, design, motion
├── backend/    database, sign-in, TMDB, mail, uploads, scheduled jobs
├── shared/     types, limits and pure helpers both sides use
├── deploy/     systemd, Caddy, Postgres and backups for a server
├── docs/       this file and `deploy.md`
└── scripts/    starts both sides together
```

- **Frontend:** Vite 8, React Router 8 drawing pages on the server, React 19
  with the React Compiler, Tailwind CSS 4, Motion 15 behind `src/motion`, and
  `@omerdlw/ui-sdk` for components and ambient colour, and
  `@omerdlw/core` 7 for the page kernel, dock, context menu,
  palettes and navigation. Dialogs and toasts are `@omerdlw/ui-sdk`'s. It holds no database address and
  no key of another service.
- **Backend:** Hono on Node, Postgres with row-level security through Drizzle
  and one shared `pg` pool, Better Auth, Resend. It listens on
  `127.0.0.1`, runs its own schedule (`src/cron.ts`), writes uploads to
  `.media/` and keeps answers of other services in `.cache/`.
- **Shared:** plain TypeScript. No React, Node or database.

The first three are npm workspaces: `@guffin/frontend`, `@guffin/backend` and
`@guffin/shared`.

### 1.1 Four ways to the backend

| Who asks               | Address                         | Guarded by                        |
| :--------------------- | :------------------------------ | :-------------------------------- |
| A page, in its loader  | `POST /internal/<group>/<read>` | `BACKEND_SECRET`                  |
| A click in the browser | `POST /api/actions/<feature>/…` | same origin, session, rate limits |
| The browser, for data  | `/api/…`                        | same origin, session, rate limits |
| The schedule           | `POST /api/cron/<job>`          | `CRON_SECRET`                     |

The browser only knows the frontend's address. `/api`, `/auth/callback` and
`/media` are passed on to the backend, so cookies stay first-party: by Vite while
you develop, by `frontend/src/main.ts` in production. The list is
`FROM_BACKEND` in `frontend/src/server/edge.ts`, beside the security headers.
`/internal` is not in it, so it is out of the browser's reach.

A proxy in front of the frontend has to set `x-forwarded-for` and
`x-forwarded-proto`; rate limits of signed-out visitors count by that address.

### 1.2 Adding a read or an action

A read for a page: write the query in `backend/src/features/<name>.ts`, list it
in that file's `reads`, and name it in
`frontend/src/features/<name>/queries.ts`. `forViewer` and `withSession`
(`backend/src/lib/action.ts`) add the database session of whoever is signed in,
so the frontend never sends who is asking.

An action: write it in `backend/src/features/<name>.ts`, list it in that file's
`actions`, and name it in `frontend/src/features/<name>/actions.ts`. Its address
follows from its name: `saveListAction` of `lists` answers at
`/api/actions/lists/save-list`.

Only what `reads`, `actions` and `routes` list can be reached from outside.
`backend/src/app.ts` mounts those three.

The frontend takes the types of both straight from the backend with
`import type`. Everything that crosses is JSON: no `Date`, `Map` or `Set`.

`markStale(path)` in an action tells the browser to fetch the page again.

### 1.3 How a page loads

Every address stands in `frontend/src/app/routes.ts` and has one file in
`frontend/src/app/routes`: its loader, its loading frame, its error and its view.

```tsx
export function loader({ params }: Route.LoaderArgs) {
  return { page: loadMovie(present(parseMovieId(params.id))) };
}

export const ErrorBoundary = pageError("Movie");

export default function MovieRoute({
  loaderData,
  params,
}: Route.ComponentProps) {
  return (
    <Page
      data={loaderData.page}
      key={params.id}
      loading={<MovieSkeleton />}
      view={MovieView}
    />
  );
}
```

1. The loader runs on the server only. It hands back a promise instead of
   waiting for it, so the loading frame is on screen at once.
2. `load.ts` of the feature asks the backend for everything the page needs. What
   may come later (awards, ratings, neighbours) stays a promise inside the
   answer, and the part that shows it reads it with `use` under a `Suspense`.
3. The answer is the view's props. Its `head` is the title, the description and
   the share tags (`frontend/src/lib/head.tsx`).
4. Search engines and link previews get the finished page in one piece, with its
   real status.

A loader that has to redirect waits for its answer first (`account/edit.tsx`).
`/` is the feed, for guests too: they read For you and find an invitation where
members write. Films and series stand at `/discover`, where an old `/?m=` link
leads.
Pages the reader has seen are kept, so going back draws them without asking
again (`frontend/src/app/history.tsx`); a stale page empties that memory.

### 1.4 How the framework gets the router

`@omerdlw/core` has no router of its own. `AppRouter` in
`frontend/src/app/providers.tsx` hands it React Router's path,
`frontend/src/lib/router.ts` and `frontend/src/lib/link.tsx` through
`RouterProvider`.

## 2. Layers

Imports only point down.

```text
frontend/src   app → features → design → motion → lib
                         server ─────────────────→ lib
backend/src    main → app, cron → features → lib
shared/src     features → lib
```

| Folder                 | What it holds                                                 |
| :--------------------- | :------------------------------------------------------------ |
| `frontend/src/app`     | The document, the addresses, one file per address             |
| `…/src/features`       | What the product does, one folder per feature                 |
| `…/src/design`         | Tokens, styles, themes, dock and what `@omerdlw/ui-sdk` lacks |
| `…/src/motion`         | Core, choreography, cursor, effects, webgl                    |
| `…/src/server`         | The way to the backend in a loader, headers, reports          |
| `…/src/lib`            | Router, links, head, actions, requests                        |
| `backend/src/features` | One file per feature: queries, reads, actions, routes         |
| `backend/src/lib`      | Database, sign-in, TMDB, mail, uploads, request handling      |
| `shared/src`           | `features/<name>/model.ts` and `lib`                          |

A feature has the same name on every side: `person` is
`frontend/src/features/person`, `backend/src/features/person.ts` and
`shared/src/features/person`. Films and series are the one
exception on the frontend: their pages are near twins, so both stand in
`features/title`, with `movie` and `series` for what is only theirs and `shared`
for what both use. `features/detail` keeps what a person's page and the home
page use as well.

Frontend features stand in tiers, and a feature imports its own tier or a lower
one. The tiers are written once, in `frontend/scripts/checks/layers.mjs`.
`features/surfaces` stands beside them: `handles.ts` lists every surface that
opens from the dock, each loaded when it is first opened.

Each side's `eslint.config.mjs` enforces its arrows. The frontend may import
only types from `@guffin/backend`; `shared` imports neither side.

There is no `@/design` barrel. Every other file inside `@/design` is blocked
for pages; only `src/app` may import `@/design/provider`. `@omerdlw/motion`
is blocked everywhere outside `src/motion`.

## 3. File structure

The same rules hold in every folder, on every side:

1. **Side, layer, feature, file.** The name is the word the product uses:
   `movie`, `diary`, `lists`.
2. **A backend feature is one file.** It ends with what it offers the outside:
   `actions`, `reads` and `routes`.
3. **In the frontend and shared, the file name is the role.** When a feature
   needs a second file with the same role, the topic goes in front:
   `series.queries.ts`, `page.model.ts`.
4. **A file earns its place.** One file does one job, however long that takes;
   there is no limit on lines. A few lines that only one neighbour uses live in
   that neighbour.
5. **Three files that share a prefix are a folder.**
6. **No barrel files.** An import names the file that declares the symbol.
   Inside a feature imports are relative; across folders the frontend uses
   `@/`, the backend `#`, and both reach `@guffin/shared/`.
7. **One test file.** Every web test is in `tests/all.test.ts`; `npm test` runs it, and
   `npm run test:db` adds the ones that need Postgres in Docker.

| File                    | Side     | Role                                                |
| :---------------------- | :------- | :-------------------------------------------------- |
| `model.ts`              | shared   | Types, limits, pure helpers                         |
| `queries.ts`            | frontend | The reads this feature asks the backend for         |
| `load.ts`               | frontend | Everything a page needs, asked for in its loader    |
| `actions.ts`            | frontend | The actions this feature sends to the backend       |
| `<topic>.model.ts`      | frontend | Types and constants only the browser needs          |
| `view.tsx`              | frontend | The page itself, what its route renders             |
| `skeleton.tsx`          | frontend | The page's loading frame                            |
| `theme.tsx`             | frontend | The page's choreography (`defineStage`)             |
| `chrome.tsx`            | frontend | The page's dock card and ambient colour (`usePage`) |
| `classes.ts`            | frontend | Class sets the view and the skeleton share          |
| `api.ts`                | frontend | Browser fetchers for `/api` routes                  |
| `provider.tsx`          | frontend | A context the whole app reads, and its hooks        |
| `state.tsx`, `hooks.ts` | frontend | Client state and hooks other files of the app use   |
| `<name>.surface.tsx`    | frontend | A dock surface                                      |
| `<name>.dialog.tsx`     | frontend | A dialog over the page                              |
| any other `<name>.tsx`  | frontend | A named part of the page (`hero.tsx`, `people.tsx`) |

## 4. Factories

A pattern that repeats is written once, and every use goes through it:

| Pattern                            | Factory                                          | File                                 |
| :--------------------------------- | :----------------------------------------------- | :----------------------------------- |
| Action                             | `action`, `readAction`, `writeAction`            | `backend/src/lib/action.ts`          |
| Paged loader of an account shelf   | `pageLoader` (`OFFSET`, `oneOf`)                 | `backend/src/lib/action.ts`          |
| `/api` route handler               | `route({ caller, limit, query, body, params })`  | `backend/src/lib/route.ts`           |
| Page with its loading frame        | `Page`, `pageError`                              | `frontend/src/app/page.tsx`          |
| Title and share tags of a page     | `shareHead`, `Head`                              | `frontend/src/lib/head.tsx`          |
| Subscribable state (UI and motion) | `createStore`, read with `useStore`              | `@omerdlw/core`                      |
| Counted "someone holds this" flag  | `createHold`                                     | `@omerdlw/core/hooks`                |
| A click that runs async work       | `useTask` (pending, toast, report)               | `frontend/src/lib/feedback.ts`       |
| Cached read shared across mounts   | `defineQuery`, `useQuery`                        | `/data`                              |
| Data read when a component mounts  | `useLoad(key, load, { fallback, name })`         | `/hooks`                             |
| A list that pages                  | `usePages`                                       | `frontend/src/lib/feedback.ts`       |
| Dock surface                       | `defineSurface` (and `lazySurface` from `/dock`) | `frontend/src/design/dock/define.ts` |
| Page choreography                  | `defineStage`                                    | `@/motion/choreography/stage`        |
| Dialog                             | `ItemDialog`, `Lightbox`                         | `design/primitives/dialog.tsx`       |

Classes are used only for long-lived imperative objects outside React (the
cursor's springs) and for error types caught with
`instanceof`. State that something subscribes to is a `createStore`.

Both factories run on the steps of `@omerdlw/core/server`
(`backend/src/lib/route.ts`). `route` checks the origin of every request that isn't
`GET`, `HEAD` or `OPTIONS` (cron excepted), reads the caller, applies `limit` keyed by `scope:userId` (or the
address when signed out), parses `query`, `body` and `params` with zod (a
failure is a 400) and turns a thrown error into a JSON error response.

`useTask` and `useLoad` treat a `{ success: false }` result as the error it
carries. `useTask` runs one job per `key` at a time and returns `null` when it
fails.

## 5. Rules

### 5.1 Backend code

- A view never queries the database. Queries live in the backend's `features`,
  and a route there only parses the request and calls them.
- Actions are built by `action`, `readAction` or `writeAction` and return
  `ActionResult<T>` from `@guffin/shared/lib/result` (`ok()` or `fail()`). They
  never throw to the caller.
- TMDB adapters return the framework's `Result<T, E>` from
  `@omerdlw/core/result`.
- `perRequest(work)` remembers an answer for one request, `cached(name, work)`
  and `cachedFetch` remember it across requests: a stale answer is served while
  the next one is fetched.
- `afterResponse(work)` runs work the caller should not wait for.

### 5.2 Actions

| Builder       | Caller                  | Adds                                                         |
| :------------ | :---------------------- | :----------------------------------------------------------- |
| `action`      | anyone, no session read | input check, error reporting                                 |
| `readAction`  | anyone                  | + the viewer (`userId` is `null` when signed out)            |
| `writeAction` | a signed-in user        | + `scope:userId` rate limit (`perMinute: null` turns it off) |

`input` is a tuple of zod schemas, one per argument (`TMDB_ID`, `ID` and the
rest). Arguments are parsed before the session is read. A failure returns
`BAD_REQUEST`, or `invalid` when given, or the message of a `refine` issue. A
thrown `UserError` reaches the user, `message` maps a known error (such as a
database code) to its text, and anything else becomes `fallback`.

```tsx
import { z } from "zod";
import { ID, writeAction } from "#lib/action";
import { ok, type ActionResult } from "@guffin/shared/lib/result";

export const renameListAction = writeAction(
  {
    fallback: "Couldn't rename the list",
    input: [ID, z.string().trim().min(1).max(120)],
    name: "Rename list",
  },
  async (
    [listId, title],
    { userId },
  ): Promise<ActionResult<{ title: string }>> => {
    return ok({ title });
  },
);
```

A paged loader returns its page, `{ items, next }`, not an `ActionResult`.
`pageLoader(input, work)` takes a zod object: a field with a fallback
(`OFFSET`, `oneOf(SORTS, "newest")`, `.catch()`) takes the fallback when its
value is bad, and a field without one (`ID`) turns a bad value into an empty
page.

### 5.3 Results in the UI

Callers branch on `result.success` and show `result.error`, as a toast
(`toast`) or through `report()` for background loads. They don't wrap
actions in `try` / `catch`. Most clicks go through `useTask`, which does this
for you.

```tsx
const result = await renameListAction(id, title);
if (!result.success) return toast(result.error);
setTitle(result.title);
```

### 5.4 Page chrome

A page never builds its own top bar, sticky header or floating button. Its
title, dock card and loading state are declared with `usePage` from
`@omerdlw/core/kernel`, usually in the feature's `chrome.tsx`:

```tsx
usePage({
  title: movie.title,
  dock: {
    action,
    description,
    icon: poster ?? MOVIE_FALLBACK_ICON,
    name: `movie-${movie.id}`,
  },
});
```

### 5.5 Surfaces, dialogs and toasts

No hand-made `fixed` dialogs. A sheet that opens from the dock is a surface,
defined with `defineSurface` and opened through its lazy handle:
`watchProvidersSurface.open(openSurface, props)`, where `openSurface` comes
from `useDockActions()`. A dialog is `@omerdlw/ui-sdk`'s `Dialog`, held open by
the page's own state through `ItemDialog` or `Lightbox`
(`design/primitives/dialog.tsx`). A toast is `toast()` from `@omerdlw/ui-sdk`;
`DesignProvider` mounts the one `Toaster`.

## 6. Providers

`frontend/src/app/providers.tsx` composes, from the outside in: `AuthProvider`,
`AccountProvider`, `DesignProvider` (the framework's `ThemeProvider` with the
themes in `frontend/src/design/themes/framework.ts`, and `UIProvider` of
`@omerdlw/ui-sdk`) and `CoreProvider`. `CoreProvider`
gets the dock's fixed entries (home, account) and eight framework
modules:

| Module             | Subpath                    |
| :----------------- | :------------------------- |
| `ambientModule`    | `@omerdlw/core/ambient`    |
| `actionModule`     | `@omerdlw/core/action`     |
| `dataModule`       | `@omerdlw/core/data`       |
| `sceneModule`      | `@omerdlw/core/scene`      |
| `navigationModule` | `@omerdlw/core/navigation` |
| `dockModule`       | `@omerdlw/core/dock`       |
| `controlsModule`   | `@omerdlw/core/controls`   |
| `spotlightModule`  | `@omerdlw/core/spotlight`  |

Beside the page it mounts the app-wide pieces: the keyboard handler, auth and
account sync, the search command, the cursor, the tooltip host and the scroll reset. It
wraps the page in `BackdropMenu` (`frontend/src/features/detail/artwork.tsx`), the kit's
`ContextMenu` that makes a picture the page's background. Ambient analysis and navigation
intent are configured once at the top of the file.

## 7. Posts

A post, a reply and a deleted post that was answered are all rows of `posts`.
`create_post` writes one with its pictures, tags and attachment in one go; the
browser chooses its id, so the same post sent twice is written once. Who may see
one is decided by row-level security: a reply needs its author and the author of
the post that began the talk to be visible.

A picture is uploaded first (`POST /api/posts/media`), redrawn as WebP and kept
without a post for a day; the nightly job deletes what was never posted.

Whatever changes a post says so once, with `tellPosts`
(`frontend/src/features/posts/events.ts`), and every list on the page follows.
The feed never shifts by itself: new posts of others wait behind a button.

A post is read and answered on its own page, `/post/:id`: the place to write stands
under it, then the replies, each with the first answers under it (`below`), two deep
and three to a post. What goes further is on the page of the reply it answers.

For you is ranked when it is read. `posts.taste.ts` gathers the newest posts, those
of the accounts followed and the most talked about, with what the reader did with
their films and series and whom they like and answer; `posts.rank.ts` scores them
and has all the weights. The ranked ids still to come travel in the cursor, so the
order holds while the reader scrolls and nothing is stored; each page checks again
who may see them. After the ranked posts come the older ones by time. Following is
by time alone.

Reviews, friends' titles and topics are read beside the posts
(`feed.extras.ts`). `frontend/src/features/feed/weave.ts` says after which post
each of them stands.

Reports are decided at `/moderation`. Only a row in `moderators` opens it, and
the database checks that again for every decision. A suspended account can read,
but triggers refuse its posts, likes, edits and pictures.

## 8. Framework imports

Import from the exact subpath. These are the ones Guffin uses:

| Subpath           | What Guffin takes from it                                                                   |
| :---------------- | :------------------------------------------------------------------------------------------ |
| `/kernel`         | `usePage`, `Compose`, `AppRegistryEntry`                                                    |
| `/provider`       | `CoreProvider`                                                                              |
| `/result`         | `ok`, `err`, `Result`                                                                       |
| `/utils`          | `report`, `UserError`, `createStore`, `USER_MESSAGES`, `defineMotion`, `gpuTransform`       |
| `/events`         | `globalEvents`, `EVENT_TYPES`                                                               |
| `/hooks`          | `useGlobalEvent`, `useStore`, `createHold`, `useLoad`, `useOverlay`, `useTask`, `usePages`  |
| `/recipes`        | `createCn`, `compileRecipe`, `splitVariants`                                                |
| `/theme`          | `ThemeProvider`, `defineTheme`                                                              |
| `/dock`           | `useDockActions`, `useDockRegistration`, `useSurfaceAction`, `defineSurface`, `lazySurface` |
| `/navigation`     | `configureNavigation`, `useArrival`, `useDeparture`, `useNavigationPayload`                 |
| `/scene`          | `useScene` (the entrance lifecycle of a stage)                                              |
| `/data`           | `defineQuery`, `useQuery`                                                                   |
| `/server`         | `createServer`, `defineStep`, `provide`, `rateLimit`, `sameOrigin`, `requireSecret`         |
| `/action`         | `useAction`, `useActions`, `actionTheme`                                                    |
| `/persist`        | `definePreferences`, `createPreferencesStore`, `readPreferences`                            |
| `/preferences`    | `usePreferences`                                                                            |
| `/ambient`        | `useAmbientTheme`, `configureAmbient`, `extractPaletteFromImage`                            |
| `/ambient/server` | `extractAmbientPalette`, `sharpDecoder`                                                     |

Pages reach most of these through Guffin's own wrappers: `cn` and recipes
through `@/design/tokens`, surfaces through `frontend/src/design/dock/define.ts`,
stores through `/utils`.
