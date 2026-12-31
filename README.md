# Guffin

A film and series diary: log what you watch, rate and review it, build lists and follow friends.

[![CI](https://github.com/omerdlw/guffin/actions/workflows/ci.yml/badge.svg)](https://github.com/omerdlw/guffin/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Documentation](#documentation) · [Changelog](CHANGELOG.md)

## Features

- A diary of films, series, seasons and episodes, with ratings and reviews
- Watchlists, likes and shareable lists
- Following, a feed of posts, replies and notifications
- Blocking, muting, reporting and moderation tools
- Sign-in by e-mail code, passkey, Google or GitHub
- Import from Letterboxd

## Installation

Requirements: Node 24+, Postgres 18 and a TMDB read access token.

```bash
npm install
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
npm run db:migrate -w backend
npm run dev
```

`BACKEND_SECRET` must hold the same long random value in both `.env` files; it is
how the backend knows its frontend. `openssl rand -hex 32` makes one.

## Usage

| Script                                | What it does                    |
| ------------------------------------- | ------------------------------- |
| `npm run dev`                         | Both sides, with the schedule   |
| `npm run build` / `npm start`         | Production build and both sides |
| `npm run verify`                      | Every check, as CI runs them    |
| `npm run typecheck`                   | TypeScript on every side        |
| `npm run lint`                        | ESLint on every side            |
| `npm test`                            | Tests                           |
| `npm run test:db`                     | Tests with Postgres in Docker   |
| `npm run dev -w backend`              | One side alone                  |
| `npm run lint:css -w frontend`        | Stylelint                       |
| `npm run icons -w frontend`           | Regenerate `public/icons.json`  |
| `npm run db:migrate -w backend`       | Apply SQL migrations            |
| `npm run db:new -w backend -- <name>` | Create an empty migration       |
| `npm run sim -w backend -- --yes`     | Load a simulated community      |

## Documentation

| Document                             | Covers                                    |
| ------------------------------------ | ----------------------------------------- |
| [Architecture](docs/architecture.md) | How the halves talk and where a file goes |
| [Design](frontend/docs/design.md)    | The design system                         |
| [Deployment](docs/deploy.md)         | Running it on a server                    |

### Layout

Two halves that run on their own, in one repository.

```text
├── frontend/   Vite 8, React Router 8, React 19, Tailwind CSS 4
├── backend/    Hono on Node, Postgres, Drizzle, Better Auth, TMDB
├── shared/     types, limits and pure helpers both sides use
├── deploy/     what a server needs to run it
├── docs/       how it fits together
└── scripts/    starts both sides together
```

The interface is built on [`@omerdlw/core`](https://github.com/omerdlw/core) and
[`@omerdlw/ui-sdk`](https://github.com/omerdlw/ui-sdk).

## Development

```bash
npm run verify
npm run test:db   # tests with Postgres, needs Docker
```

[CONTRIBUTING.md](CONTRIBUTING.md) covers the workflow and releases.

## Data and attribution

Film and series data and images come from [TMDB](https://www.themoviedb.org/).
This product uses the TMDB API but is not endorsed or certified by TMDB.

## Ecosystem

These projects are developed together and share their tools and release process.

| Project                                                | Role                                                   |
| ------------------------------------------------------ | ------------------------------------------------------ |
| [`@omerdlw/core`](https://github.com/omerdlw/core)     | Microkernel and declarative UI modules for React apps  |
| [`@omerdlw/ui-sdk`](https://github.com/omerdlw/ui-sdk) | React components with an open look and motion          |
| [`@omerdlw/glass`](https://github.com/omerdlw/glass)   | Liquid glass refraction for the DOM                    |
| [`@omerdlw/motion`](https://github.com/omerdlw/motion) | Animation library for the web                          |
| [Guffin](https://github.com/omerdlw/guffin)            | Film and series diary, built on the packages           |
| [EQuakes](https://github.com/omerdlw/equakes)          | Live earthquake map and archive, built on the packages |

## License

[MIT](LICENSE) © Ömer Deliavcı. The licence covers the source code, not the data and images of third parties.
