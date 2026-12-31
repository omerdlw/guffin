import { err, ok, type Result } from "@omerdlw/core/result";
import {
  type Award,
  type AwardOrganization,
  type AwardRecipient,
  type Awards,
  isTmdbImagePath,
  TMDB_AWARDS_TIMEOUT_MS,
  TMDB_DEFAULT_LANGUAGE,
  TMDB_REVALIDATE,
  TMDB_WEBSITE_URL,
} from "@guffin/shared/lib/tmdb";
import { cachedFetch } from "#lib/cache";
import { perRequest } from "#lib/request";
import {
  causeMessage,
  checkId,
  checkLanguage,
  reportTmdbError,
  type TmdbError,
  tmdbErrors,
  transportOptions,
} from "#lib/tmdb.transport";

const EMPTY_AWARDS: Awards = Object.freeze({
  nominations: 0,
  organizations: [],
  wins: 0,
});

const ENTITIES: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&nbsp;": " ",
};

function decode(text: string): string {
  return text.replace(
    /&(?:amp|lt|gt|quot|nbsp|#39|#x27);/g,
    (m) => ENTITIES[m],
  );
}

function cleanText(html: string | undefined): string {
  return decode(
    (html ?? "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

function imagePathOf(src: string | undefined | null): string | null {
  const path =
    /\/t\/p\/[^/]+(\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp))(?:[?#].*)?$/i.exec(
      src ?? "",
    )?.[1];
  return path && isTmdbImagePath(path) ? path : null;
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const LOGO_PATTERNS = [
  /<img[^>]+class="[^"]*logo[^"]*"[^>]+(?:src|data-src)="([^"]+)"/gi,
  /<img[^>]+(?:src|data-src)="([^"]+)"[^>]+class="[^"]*logo[^"]*"/gi,
];

const ANCHOR = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;

const IMAGE_SOURCE = /<img[^>]+(?:src|data-src)="([^"]+)"/i;

const RECIPIENT_HREF = /^\/person\/(\d+)(?:[-/?#][^"]*)?$/;

const ORGANIZATION_HREF = /^\/award\/(\d+)(?:-[^/?#]*)?(?:[?#].*)?$/;

const CEREMONY_HREF = /\/ceremony\/\d+/;

function attributeOf(attributes: string, name: string): string | undefined {
  return new RegExp(`\\b${name}="([^"]*)"`, "i").exec(attributes)?.[1];
}

function linksOf(html: string) {
  return [...html.matchAll(ANCHOR)].map((match) => {
    const [, attributes, inner] = match;
    return {
      attributes,
      href: attributeOf(attributes, "href") ?? "",
      index: match.index,
      inner,
    };
  });
}

const sourceImagePath = (html: string) =>
  imagePathOf(IMAGE_SOURCE.exec(html)?.[1]);

function parseTitles(html: string): { index: number; title: string }[] {
  const seen = new Set<string>();
  const titles: { index: number; title: string }[] = [];
  for (const { href, index, inner } of linksOf(html)) {
    const organization = ORGANIZATION_HREF.exec(href)?.[1];
    if (!organization || seen.has(organization) || /<img\b/i.test(inner)) {
      continue;
    }
    const title = cleanText(inner);
    if (!title) continue;
    seen.add(organization);
    titles.push({ index, title });
  }
  return titles;
}

function parseRecipients(row: string): AwardRecipient[] {
  const people = new Map<number, AwardRecipient>();
  for (const { attributes, href, inner } of linksOf(row)) {
    const id = Number(RECIPIENT_HREF.exec(href)?.[1]);
    if (!Number.isSafeInteger(id)) continue;
    const name =
      cleanText(attributeOf(attributes, "title")) || cleanText(inner);
    const profilePath = sourceImagePath(inner);
    const known = people.get(id);
    if (known) {
      known.name ||= name;
      known.profilePath ??= profilePath;
    } else {
      people.set(id, { id, name, profilePath });
    }
  }
  return [...people.values()].filter((person) => person.name);
}

function yearOf(row: string, ceremony: string): string | null {
  const heading = /<p class="[^"]*font-bold[^"]*"[^>]*>([\s\S]*?)<\/p>/.exec(
    row,
  )?.[1];
  return (
    /\((\d{4})\)/.exec(ceremony)?.[1] ??
    /^\d{4}$/.exec(cleanText(heading))?.[0] ??
    null
  );
}

function wonBy(row: string): boolean {
  const badge =
    /<span[^>]*class="[^"]*round(?:ed-md)?\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(
      row,
    );
  return /win|kazand/i.test(cleanText(badge?.[1]));
}

function parseProject(
  row: string,
): Pick<Award, "posterPath" | "project" | "projectId"> {
  const link =
    /<a[^>]*href="\/(movie|tv)\/(\d+)(?:[-/?#][^"]*)?"[^>]*>([\s\S]*?)<\/a>/.exec(
      row,
    );
  const inner = link?.[3] ?? "";
  const project =
    /<img[^>]+alt="([^"]+)"/i.exec(inner)?.[1] ??
    /title="([^"]+)"/i.exec(link?.[0] ?? "")?.[1];
  const projectId = link?.[1] === "movie" ? Number(link[2]) : null;
  return {
    posterPath: sourceImagePath(inner),
    project: project ? decode(project).trim() || null : null,
    projectId: Number.isSafeInteger(projectId) ? projectId : null,
  };
}

function parseRow(row: string): Award | null {
  const links = linksOf(row);
  const category = links.find((link) =>
    /\/category\/|#category/.test(link.href),
  );
  const ceremony = links.find(
    (link) => link !== category && CEREMONY_HREF.test(link.href),
  );
  if (!ceremony || !category) return null;

  const ceremonyText = cleanText(ceremony.inner);
  const { posterPath, project, projectId } = parseProject(row);
  return {
    category: cleanText(category.inner),
    ceremony: ceremonyText,
    posterPath,
    project,
    projectId,
    recipients: parseRecipients(row),
    won: wonBy(row),
    year: yearOf(row, ceremonyText),
  };
}

function logoBefore(html: string): string | null {
  const logos = LOGO_PATTERNS.flatMap((pattern) =>
    [...html.matchAll(pattern)].map((m) => ({ at: m.index, src: m[1] })),
  ).sort((a, b) => a.at - b.at);
  return imagePathOf(logos.at(-1)?.src);
}

function parseTable(chunk: string): Award[] {
  const table = chunk.indexOf("divide-y");
  if (table === -1) return [];
  return chunk
    .slice(table)
    .split(/<div [^>]*class="[^"]*flex flex-row[^"]*"/)
    .slice(1)
    .flatMap((row) => parseRow(row) ?? [])
    .sort((a, b) => (b.year ?? "").localeCompare(a.year ?? ""));
}

function parseAwardsHtml(html: string): Awards {
  const start = html.indexOf("space-y-12");
  if (start === -1) return EMPTY_AWARDS;
  const main = html.slice(start);
  const titles = parseTitles(main);

  const organizations = titles.flatMap(
    ({ index, title }, i): AwardOrganization[] => {
      const awards = parseTable(main.slice(index, titles[i + 1]?.index));
      if (awards.length === 0) return [];
      const logoPath = logoBefore(main.slice(titles[i - 1]?.index ?? 0, index));
      const id = slug(title) || `organization-${i}`;
      return [{ awards, id, logoPath, title }];
    },
  );

  const all = organizations.flatMap((organization) => organization.awards);
  const wins = all.filter((award) => award.won).length;
  return { nominations: all.length - wins, organizations, wins };
}

const NOUNS = { movie: "Movie", person: "Person", tv: "Series" } as const;

async function loadAwards(
  kind: keyof typeof NOUNS,
  id: number,
): Promise<Result<Awards, TmdbError>> {
  const language = TMDB_DEFAULT_LANGUAGE;
  const invalid = checkId(id, NOUNS[kind]) ?? checkLanguage(language);
  if (invalid) return err(invalid);

  const path = `/${kind}/${id}/awards`;
  const failed = (error: TmdbError): Result<never, TmdbError> => {
    reportTmdbError(error, path, transportOptions.onError);
    return err(error);
  };
  const timeoutSignal = AbortSignal.timeout(TMDB_AWARDS_TIMEOUT_MS);
  const interrupted = (otherwise: TmdbError) =>
    failed(
      timeoutSignal.aborted
        ? tmdbErrors.timeout(TMDB_AWARDS_TIMEOUT_MS)
        : otherwise,
    );

  let response: Response;
  try {
    response = await cachedFetch(
      `${TMDB_WEBSITE_URL}${path}?${new URLSearchParams({ language })}`,
      {
        method: "GET",
        headers: {
          accept: "text/html,application/xhtml+xml",
          "accept-language": `${language},en;q=0.9`,
        },
        signal: timeoutSignal,
      },
      TMDB_REVALIDATE.awards,
    );
  } catch (cause) {
    return interrupted(tmdbErrors.network(causeMessage(cause)));
  }

  if (response.status === 404) return err(tmdbErrors.notFound());
  if (response.status === 429) return failed(tmdbErrors.rateLimited(null));
  if (!response.ok) return failed(tmdbErrors.upstream(response.status));

  let html: string;
  try {
    html = await response.text();
  } catch {
    return interrupted(
      tmdbErrors.invalidResponse(path, ["body could not be read"]),
    );
  }

  const awards = parseAwardsHtml(html);
  if (awards.organizations.length === 0 && CEREMONY_HREF.test(html)) {
    return failed(
      tmdbErrors.invalidResponse(path, [
        "page lists ceremonies but none could be parsed",
      ]),
    );
  }
  return ok(awards);
}

export const getMovieAwards = perRequest((id: number) =>
  loadAwards("movie", id),
);

export const getPersonAwards = perRequest((id: number) =>
  loadAwards("person", id),
);

export const getSeriesAwards = perRequest((id: number) => loadAwards("tv", id));
