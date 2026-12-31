import { type JSX, useState } from "react";
import { cn, RADIUS } from "@/design/tokens";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { defineQuery, useQuery } from "@omerdlw/core/data";
import { Segmented, Select } from "@omerdlw/ui-sdk";
import { regionName } from "@guffin/shared/lib/format";
import {
  getSeriesWatchProvidersAction,
  getWatchProvidersAction,
} from "./actions";
import { useWatchRegion } from "./region";
import type {
  ProviderEntry,
  RegionProviders,
} from "@guffin/shared/features/movie/model";
import { defineSurface } from "@/design/dock/define";
import { MediaCard } from "@/design/primitives/media-card";
import {
  GROUP_HIGHLIGHT,
  SURFACE_SCROLL,
  SURFACE_STACK,
  SurfaceLoading,
  SurfacePart,
  SurfaceStage,
  SurfaceSwap,
  SurfaceMessage,
} from "@/design/dock/surface";
import { SurfaceHeader, SurfaceHeaderPane } from "@/design/dock/header";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import { ExternalLink } from "@/design/primitives/link";
import { segment } from "@/design/primitives/segment";

interface WatchProvidersData {
  kind?: "movie" | "series";
  movieId: number;
  title: string;
}

type ProviderCategory = "stream" | "rent" | "buy" | "free";

const PROVIDER_CATEGORIES: readonly {
  key: ProviderCategory;
  label: string;
}[] = [
  { key: "stream", label: "Stream" },
  { key: "rent", label: "Rent" },
  { key: "buy", label: "Buy" },
  { key: "free", label: "Free" },
];

const PROVIDER_SEARCH_URLS: readonly [RegExp, (q: string) => string][] = [
  [/netflix/i, (q) => `https://www.netflix.com/search?q=${q}`],
  [/prime|amazon/i, (q) => `https://www.primevideo.com/search?phrase=${q}`],
  [/apple|itunes/i, (q) => `https://tv.apple.com/search?term=${q}`],
  [
    /google play/i,
    (q) => `https://play.google.com/store/search?q=${q}&c=movies`,
  ],
  [
    /youtube/i,
    (q) => `https://www.youtube.com/results?search_query=${q}+full+movie`,
  ],
  [/disney/i, (q) => `https://www.disneyplus.com/search?q=${q}`],
  [/\bmax\b|hbo/i, (q) => `https://play.max.com/search?q=${q}`],
  [/paramount/i, (q) => `https://www.paramountplus.com/search/?query=${q}`],
  [/peacock/i, (q) => `https://www.peacocktv.com/search?q=${q}`],
  [/hulu/i, (q) => `https://www.hulu.com/search?q=${q}`],
  [/mubi/i, (q) => `https://mubi.com/search?query=${q}`],
  [/tubi/i, (q) => `https://tubitv.com/search/${q}`],
  [/pluto/i, (q) => `https://pluto.tv/search/details?q=${q}`],
  [/crunchyroll/i, (q) => `https://www.crunchyroll.com/search?q=${q}`],
];

const PROVIDER_TILE =
  "group/tile relative flex w-full flex-col items-center gap-2 rounded-ui-md px-1 py-3 text-center";

const PROVIDER_LOGO_WIDTHS = ["w92", "w154", "w185", "w300"] as const;

const PROVIDER_LOGO = "size-14";

function providerHref(
  provider: ProviderEntry,
  title: string,
  region: RegionProviders,
  kind: "movie" | "series" = "movie",
): string | null {
  const q = encodeURIComponent(title.trim());
  const match = PROVIDER_SEARCH_URLS.find(([pattern]) =>
    pattern.test(provider.name),
  );
  if (match && q) {
    const url = match[1](q);
    return kind === "series"
      ? url.replace("+full+movie", "+full+series").replace("&c=movies", "&c=tv")
      : url;
  }
  return region.link;
}

function RegionSelect({
  codes,
  onChange,
  value,
  width,
}: {
  codes: readonly string[];
  onChange: (code: string) => void;
  value: string;
  width: "auto" | "full";
}): JSX.Element {
  const options = codes.map((code) => ({
    label: `${flagOf(code)} ${regionName(code)}`,
    value: code,
  }));
  return (
    <Select
      aria-label="Region"
      className={width === "auto" ? "w-44 shrink-0 max-sm:w-32" : undefined}
      disabled={codes.length === 0}
      onChange={onChange}
      items={options}
      placeholder="Region"
      searchable
      value={value || null}
      width={width}
    />
  );
}

export const watchProvidersSurface = defineSurface<{
  data: WatchProvidersData;
}>({
  component: WatchProvidersSurface,
  description: "Where this title can be watched",
  icon: "solar:tv-bold",
  title: "Where to Watch",
});

function ProviderTile({
  href,
  provider,
}: {
  href: string | null;
  provider: ProviderEntry;
}): JSX.Element {
  const highlight = useHighlight(String(provider.id), GROUP_HIGHLIGHT);
  const className = cn(PROVIDER_TILE, href && "cursor-pointer");
  const content = (
    <>
      <MediaCard
        aspect="free"
        className="shrink-0 shadow-xl"
        fallbackIcon="solar:tv-bold"
        fallbackIconSize={20}
        frameClassName={cn(PROVIDER_LOGO, "ring-1 ring-ui-border ring-inset")}
        framed={false}
        image={{
          sizes: "56px",
          src: tmdbImageUrl("logo", provider.logoPath, "w300"),
          srcSet:
            tmdbImageSrcSet("logo", provider.logoPath, PROVIDER_LOGO_WIDTHS) ??
            undefined,
        }}
        radius={RADIUS.tile}
      />
      <span className="line-clamp-2 text-ui-sm font-medium text-balance text-ui-foreground">
        {provider.name}
      </span>
    </>
  );

  if (!href) {
    return (
      <div {...highlight.props} className={className}>
        {content}
      </div>
    );
  }

  return (
    <ExternalLink
      {...highlight.props}
      aria-label={`Open in ${provider.name}`}
      className={className}
      href={href}
    >
      {content}
    </ExternalLink>
  );
}

const PROVIDERS_FALLBACK = "Couldn't load where to watch. Please try again";

const PROVIDERS_STALE_MS = 10 * 60_000;

const watchProvidersQuery = defineQuery({
  name: "watch-providers",
  load: ({ id, kind }: { id: number; kind: "movie" | "series" }) =>
    (kind === "series"
      ? getSeriesWatchProvidersAction
      : getWatchProvidersAction)(id),
  staleMs: PROVIDERS_STALE_MS,
});

function useWatchProviders(movieId: number, kind: "movie" | "series") {
  const { data, error, status } = useQuery(
    watchProvidersQuery,
    { id: movieId, kind },
    { keepPrevious: true },
  );
  if (status === "error") {
    return {
      error: typeof error === "string" ? error : PROVIDERS_FALLBACK,
      status,
    } as const;
  }
  return data?.success
    ? ({ data, status: "ready" } as const)
    : ({ status: "loading" } as const);
}

function countProviders(region: RegionProviders | null) {
  const counts = {
    buy: region?.buy.length ?? 0,
    free: region?.free.length ?? 0,
    rent: region?.rent.length ?? 0,
    stream: region?.stream.length ?? 0,
  };
  return { ...counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}

function WatchProvidersSurface({
  data,
}: {
  data: WatchProvidersData;
}): JSX.Element {
  const kind = data.kind ?? "movie";
  const source = useWatchProviders(data.movieId, kind);
  const regions = source.status === "ready" ? source.data.regions : null;
  const [chosenCategory, setChosenCategory] = useState<ProviderCategory | null>(
    null,
  );

  const codes = Object.keys(regions ?? {}).sort((a, b) =>
    regionName(a).localeCompare(regionName(b)),
  );
  const [selectedRegion, saveWatchRegion] = useWatchRegion(codes);
  const region = regions?.[selectedRegion] ?? null;
  const counts = countProviders(region);
  const visibleCategories = PROVIDER_CATEGORIES.filter(
    (category) => counts[category.key] > 0,
  );
  const activeCategory =
    visibleCategories.find((category) => category.key === chosenCategory)
      ?.key ??
    visibleCategories.at(0)?.key ??
    "stream";
  const activeProviders = region?.[activeCategory] ?? [];

  const status =
    source.status === "ready" && (!region || counts.total === 0)
      ? "empty"
      : source.status;

  return (
    <SurfaceStage>
      <SurfaceHeader>
        {visibleCategories.length > 0 ? (
          <SurfaceHeaderPane>
            <Segmented
              aria-label="Kind of availability"
              className="max-sm:[&_.tabular-nums]:hidden"
              items={visibleCategories
                .map((category) => ({
                  count: counts[category.key],
                  key: category.key,
                  label: category.label,
                }))
                .map(segment)}
              onChange={setChosenCategory}
              value={activeCategory}
              width="full"
            />
          </SurfaceHeaderPane>
        ) : null}
        <SurfaceHeaderPane fit={visibleCategories.length > 0}>
          <RegionSelect
            codes={codes}
            onChange={saveWatchRegion}
            value={selectedRegion}
            width={visibleCategories.length > 0 ? "auto" : "full"}
          />
        </SurfaceHeaderPane>
      </SurfaceHeader>

      <SurfaceSwap className={SURFACE_STACK} cue="items" id={status}>
        {source.status === "error" ? (
          <SurfaceMessage
            description={source.error}
            icon="solar:danger-bold"
            title="Couldn't load where to watch"
          />
        ) : source.status === "loading" ? (
          <SurfaceLoading />
        ) : !region || status === "empty" ? (
          <SurfaceMessage
            description={`No service lists this ${kind === "series" ? "series" : "movie"} right now`}
            icon="solar:tv-bold"
            title="Not available"
          />
        ) : (
          <SurfacePart name="item">
            <div className={`${SURFACE_SCROLL} flex max-h-scroll-sm flex-col`}>
              <HighlightGroup>
                <SurfaceSwap
                  className="flex flex-wrap justify-center"
                  cue="rows"
                  id={`${selectedRegion}-${activeCategory}`}
                >
                  {activeProviders.map((provider, index) => (
                    <SurfacePart
                      className="w-1/4 min-w-0 rounded-ui-md"
                      index={index}
                      key={provider.id}
                      name="tile"
                    >
                      <ProviderTile
                        href={providerHref(provider, data.title, region, kind)}
                        provider={provider}
                      />
                    </SurfacePart>
                  ))}
                </SurfaceSwap>
              </HighlightGroup>
            </div>
          </SurfacePart>
        )}
      </SurfaceSwap>
    </SurfaceStage>
  );
}

const flagOf = (code: string): string =>
  String.fromCodePoint(
    ...code.split("").map((char) => 127397 + char.charCodeAt(0)),
  );
