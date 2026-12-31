import { report } from "@omerdlw/core/utils";
import {
  accountHref,
  DISCOVER_HREF,
  listHref,
  movieHref,
  seriesHref,
  SITE,
} from "@guffin/shared/lib/site";
import { getSitemapSources, type SitemapSources } from "@/server/services";

type Entry = [
  path: string,
  frequency: "daily" | "weekly" | "yearly",
  priority: number,
  updatedAt: string | null,
];

const EMPTY: SitemapSources = {
  lists: [],
  movies: [],
  profiles: [],
  series: [],
};

function toXml([path, frequency, priority, updatedAt]: Entry): string {
  return [
    "<url>",
    `<loc>${SITE.url}${path}</loc>`,
    ...(updatedAt
      ? [`<lastmod>${new Date(updatedAt).toISOString()}</lastmod>`]
      : []),
    `<changefreq>${frequency}</changefreq>`,
    `<priority>${priority}</priority>`,
    "</url>",
  ].join("\n");
}

export async function loader() {
  const sources = await getSitemapSources().catch((error: unknown) => {
    report("Sitemap", error, "warn");
    return EMPTY;
  });
  const now = new Date().toISOString();
  const entries: Entry[] = [
    ["", "daily", 1, now],
    [DISCOVER_HREF, "daily", 0.8, now],
    ["/account", "weekly", 0.6, now],
    ["/privacy", "yearly", 0.3, now],
    ["/terms", "yearly", 0.3, now],
    ...sources.movies.map((row): Entry => [
      movieHref(row.id),
      "weekly",
      0.7,
      row.updatedAt,
    ]),
    ...sources.series.map((row): Entry => [
      seriesHref(row.id),
      "weekly",
      0.7,
      row.updatedAt,
    ]),
    ...sources.profiles.map((row): Entry => [
      accountHref(row.username),
      "weekly",
      0.5,
      row.updatedAt,
    ]),
    ...sources.lists.map((row): Entry => [
      listHref(row.username, row.slug),
      "weekly",
      0.4,
      row.updatedAt,
    ]),
  ];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(toXml),
    "</urlset>",
    "",
  ].join("\n");
  return new Response(xml, { headers: { "content-type": "application/xml" } });
}
