import { index, route, type RouteConfig } from "@react-router/dev/routes";

const PROFILE = "account/:username";

export default [
  index("routes/home.tsx"),
  route("discover", "routes/discover.tsx"),

  route("movie/:id", "routes/movie.tsx"),
  route("movie/:id/reviews", "routes/movie.reviews.tsx"),
  route("series/:id", "routes/series.tsx"),
  route("series/:id/reviews", "routes/series.reviews.tsx"),
  route("series/:id/season/:number", "routes/series.season.tsx"),
  route("person/:id", "routes/person.tsx"),
  route("company/:id", "routes/company.tsx"),
  route("network/:id", "routes/network.tsx"),

  route("post/:id", "routes/post.tsx"),
  route("moderation", "routes/moderation.tsx"),

  route("account", "routes/account/entry.tsx"),
  route(`${PROFILE}/watched`, "routes/account/watched.ts"),
  route(PROFILE, "routes/account/layout.tsx", [
    index("routes/account/overview.tsx"),
    route("activity", "routes/account/activity.tsx"),
    route("posts", "routes/account/posts.tsx"),
    route("movies", "routes/account/movies.tsx"),
    route("series", "routes/account/series.tsx"),
    route("diary", "routes/account/diary.tsx"),
    route("reviews", "routes/account/reviews.tsx"),
    route("watchlist", "routes/account/watchlist.tsx"),
    route("lists", "routes/account/lists.tsx"),
    route("lists/:slug", "routes/account/list.tsx"),
    route("likes", "routes/account/likes.tsx"),
    route("edit", "routes/account/edit.tsx"),
  ]),

  route("privacy", "routes/privacy.tsx"),
  route("terms", "routes/terms.tsx"),

  ...["movie", "series"].flatMap((kind) =>
    ["opengraph-image", "twitter-image"].map((name) =>
      route(`${kind}/:id/${name}`, `routes/files/${kind}-image.ts`, {
        id: `${kind}-${name}`,
      }),
    ),
  ),
  route("manifest.webmanifest", "routes/files/manifest.ts"),
  route("robots.txt", "routes/files/robots.ts"),
  route("sitemap.xml", "routes/files/sitemap.ts"),
] satisfies RouteConfig;
