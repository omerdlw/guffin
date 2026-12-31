import type { AwardRecipient, Awards } from "@guffin/shared/lib/tmdb";

interface Craft {
  key: string;
  label: string;
}

type Rule = readonly [
  key: string,
  label: string,
  test: (text: string) => boolean,
];

const has = (pattern: RegExp) => (text: string) => pattern.test(text);

const FEMALE = /actress|female|\bwomen\b/;
const MALE = /\bactor\b|\bmale\b/;
const SUPPORT = /support/;

const CATEGORY_RULES: readonly Rule[] = [
  ["ensemble", "Ensemble", has(/ensemble|\bcast\b/)],
  [
    "supporting-actress",
    "Supporting Actress",
    (text) => SUPPORT.test(text) && FEMALE.test(text),
  ],
  [
    "supporting-actor",
    "Supporting Actor",
    (text) => SUPPORT.test(text) && MALE.test(text),
  ],
  ["supporting", "Supporting Role", has(SUPPORT)],
  ["lead-actress", "Lead Actress", has(FEMALE)],
  ["lead-actor", "Lead Actor", has(MALE)],
  ["performance", "Performance", has(/performance/)],
  ["director", "Director", has(/direct/)],
  ["adapted-screenplay", "Adapted Screenplay", has(/adapted/)],
  ["original-screenplay", "Original Screenplay", has(/original screenplay/)],
  ["screenplay", "Screenplay", has(/screenplay|writing|written|\bwriter/)],
  ["song", "Song", has(/\bsong/)],
  ["score", "Score", has(/score|music|composer/)],
  ["sound", "Sound", has(/sound/)],
  ["editing", "Editing", has(/edit/)],
  ["cinematography", "Cinematography", has(/cinematograph|photography/)],
  [
    "production-design",
    "Production Design",
    has(/production design|d[ée]cor|art direction|set decoration/),
  ],
  ["costume", "Costume Design", has(/costume/)],
  ["makeup", "Makeup & Hair", has(/make ?-?up|hair/)],
  ["effects", "Visual Effects", has(/visual effects|\bvfx\b/)],
  ["casting", "Casting", has(/casting/)],
  ["animated", "Animated", has(/animat/)],
  ["documentary", "Documentary", has(/documentar|nonfiction/)],
  ["international", "International", has(/foreign|international|non-english/)],
  ["debut", "Debut", has(/first feature|debut|breakthrough|newcomer/)],
];

const ORGANIZATION_RULES: readonly (readonly [string, RegExp])[] = [
  ["production-design", /art director|\badg\b|set decorat|\bsdsa\b/],
  ["costume", /costume/],
  ["casting", /casting|artios/],
  ["editing", /editor|eddie|\bbfe\b|\bace\b/],
  ["score", /\bscl\b|composer|music/],
  ["cinematography", /cinematograph|\basc\b|camerimage/],
  ["screenplay", /writers|\bwga\b/],
  ["director", /directors guild|\bdga\b/],
  ["sound", /sound|\bmpse\b|\bcas\b/],
  ["effects", /visual effects|\bves\b/],
  ["makeup", /make-?up|hair/],
];

const WORK =
  /picture|\bfilm|feature|series|program|movies? of the year|top (?:films|ten)|producer/;

const LABELS = new Map(CATEGORY_RULES.map(([key, label]) => [key, label]));

const OTHER: Craft = { key: "other", label: "Other honors" };

function craftOf(category: string, organization: string): Craft {
  const text = category.toLowerCase();
  for (const [key, label, test] of CATEGORY_RULES)
    if (test(text)) return { key, label };
  const guild = organization.toLowerCase();
  for (const [key, pattern] of ORGANIZATION_RULES)
    if (pattern.test(guild)) return { key, label: LABELS.get(key)! };
  if (WORK.test(text))
    return {
      key: "work",
      label: /series|program/.test(text) ? "Series" : "Picture",
    };
  return OTHER;
}

const CRAFT_ORDER = [
  "work",
  "director",
  "lead-actor",
  "lead-actress",
  "supporting-actor",
  "supporting-actress",
  "supporting",
  "ensemble",
  "performance",
  "original-screenplay",
  "adapted-screenplay",
  "screenplay",
  "cinematography",
  "editing",
  "score",
  "song",
  "sound",
  "production-design",
  "costume",
  "makeup",
  "effects",
  "casting",
  "international",
  "animated",
  "documentary",
  "debut",
  "other",
];

const PRESTIGE = [
  /academy awards|\boscars?\b/,
  /bafta/,
  /golden globe/,
  /emmy/,
  /actor awards|screen actors|\bsag\b/,
  /critics choice(?! super)/,
  /cannes/,
  /venice/,
  /berlin/,
  /directors guild|\bdga\b/,
  /producers guild/,
  /writers guild/,
  /independent spirit/,
  /gotham/,
];

function prestigeOf(organization: string): number {
  const name = organization.toLowerCase();
  const at = PRESTIGE.findIndex((pattern) => pattern.test(name));
  return at < 0 ? PRESTIGE.length : at;
}

export const hasAwards = (awards: Awards | null): awards is Awards =>
  awards !== null && awards.organizations.length > 0;

export interface AwardItem {
  category: string;
  ceremony: string;
  key: string;
  organizationId: string;
  organizationTitle: string;
  prestige: number;
  posterPath: string | null;
  project: string | null;
  projectId: number | null;
  recipients: AwardRecipient[];
  won: boolean;
  year: string | null;
}

export interface AwardGroup {
  items: AwardItem[];
  key: string;
  nominations: number;
  poster: { id: number | null; path: string | null } | null;
  title: string;
  wins: number;
}

export function flattenAwards(awards: Awards): AwardItem[] {
  return awards.organizations.flatMap((organization) =>
    organization.awards.map((award, index) => ({
      category: award.category,
      ceremony: award.ceremony,
      key: `${organization.id}-${index}`,
      organizationId: organization.id,
      organizationTitle: organization.title,
      prestige: prestigeOf(organization.title),
      posterPath: award.posterPath,
      project: award.project,
      projectId: award.projectId,
      recipients: award.recipients,
      won: award.won,
      year: award.year,
    })),
  );
}

export function filterAwards(
  items: readonly AwardItem[],
  { winsOnly }: { winsOnly: boolean },
): AwardItem[] {
  return items.filter((item) => !winsOnly || item.won);
}

const byYearDesc = (a: AwardItem, b: AwardItem) =>
  (b.year ?? "").localeCompare(a.year ?? "") ||
  Number(b.won) - Number(a.won) ||
  a.category.localeCompare(b.category);

const winsOf = (items: readonly AwardItem[]) =>
  items.filter((item) => item.won).length;

function groupAwardItems(
  key: string,
  title: string,
  items: AwardItem[],
): AwardGroup {
  return {
    items: [...items].sort(byYearDesc),
    key,
    nominations: items.length - winsOf(items),
    poster: null,
    title,
    wins: winsOf(items),
  };
}

export function groupAwards(
  items: readonly AwardItem[],
  grouping: "organizations" | "timeline",
): AwardGroup[] {
  const buckets = new Map<string, AwardItem[]>();
  const keyOf = (item: AwardItem) =>
    grouping === "organizations" ? item.organizationId : (item.year ?? "");
  for (const item of items) {
    const key = keyOf(item);
    buckets.set(key, [...(buckets.get(key) ?? []), item]);
  }

  const groups = [...buckets.entries()].map(([key, bucket]) => {
    const first = bucket[0];
    return groupAwardItems(
      key,
      grouping === "organizations"
        ? first.organizationTitle
        : (first.year ?? "Undated"),
      bucket,
    );
  });

  return groups.sort((a, b) =>
    grouping === "timeline"
      ? (b.items[0].year ?? "").localeCompare(a.items[0].year ?? "")
      : a.items[0].prestige - b.items[0].prestige ||
        b.wins - a.wins ||
        b.items.length - a.items.length,
  );
}

const byStanding = (a: AwardItem, b: AwardItem) =>
  a.prestige - b.prestige ||
  a.organizationTitle.localeCompare(b.organizationTitle) ||
  Number(b.won) - Number(a.won) ||
  (b.year ?? "").localeCompare(a.year ?? "");

function placeOf(item: AwardItem, byTitle: boolean) {
  if (byTitle)
    return {
      key: item.projectId
        ? `movie-${item.projectId}`
        : (item.project ?? "honors"),
      order: 0,
      poster: { id: item.projectId, path: item.posterPath },
      title: item.project ?? "Career and honorary",
    };
  const craft = craftOf(item.category, item.organizationTitle);
  return {
    key: craft.key,
    order: CRAFT_ORDER.indexOf(craft.key),
    poster: null,
    title: craft.label,
  };
}

export function titleGroups(
  items: readonly AwardItem[],
  byTitle: boolean,
): AwardGroup[] {
  const groups = new Map<
    string,
    ReturnType<typeof placeOf> & { items: AwardItem[] }
  >();
  for (const item of items) {
    const place = placeOf(item, byTitle);
    const group = groups.get(place.key) ?? { ...place, items: [] };
    group.items.push(item);
    if (group.poster && !group.poster.path) group.poster.path = item.posterPath;
    groups.set(group.key, group);
  }

  return [...groups.values()]
    .sort(
      (a, b) =>
        winsOf(b.items) - winsOf(a.items) ||
        b.items.length - a.items.length ||
        a.order - b.order ||
        a.title.localeCompare(b.title),
    )
    .map(({ items: held, key, poster, title }) => ({
      items: held.sort(byStanding),
      key,
      nominations: held.length - winsOf(held),
      poster,
      title,
      wins: winsOf(held),
    }));
}

export function countAwardTitles(items: readonly AwardItem[]): number {
  return new Set(
    items.map((item) => item.projectId ?? item.project).filter(Boolean),
  ).size;
}
