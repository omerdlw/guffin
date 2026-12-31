import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { Button } from "@omerdlw/ui-sdk";
import { cn } from "@/design/tokens";
import { SURFACE_SCROLL } from "@/design/dock/surface";
import { SeriesPosterLink } from "@/features/title/series/poster";
import {
  SEARCH_PER_PAGE,
  type SearchEntry,
  type SearchScope,
} from "@guffin/shared/features/search/model";
import type { tabsOf } from "./arrange";
import { SCOPES } from "./scopes";
import { SearchPart } from "./theme";
import {
  LEAD_HEIGHT,
  LeadResult,
  ListResultRow,
  PersonResultRow,
  ResultSheet,
  ReviewResultRow,
  TitleResultRow,
  UserResultRow,
} from "./results";
import { Icon } from "@/design/primitives/icon";
import { SkeletonBlock } from "@/design/primitives/skeleton";
import {
  MoviePosterLink,
  MoviePosterPlaceholder,
} from "@/design/primitives/media-card";
import { tipProps } from "@/design/primitives/tip";

const RESULT_POSTER_GRID = "grid grid-cols-4 gap-2.5";

const ROW_LIST = "flex flex-col gap-2.5";

const ROWS_HEIGHT = "max-h-55";

const ROWS_SHOWN = 3;

interface Choosing {
  active: number;
  onNavigated: () => void;
  onPoint: (index: number) => void;
  onTake: (index: number) => void;
  optionId: (index: number) => string;
  query: string;
}

function Option({
  choosing: { active, onPoint, onTake, optionId },
  children,
  index,
  tile = false,
}: {
  choosing: Choosing;
  children: ReactNode;
  index: number;
  tile?: boolean;
}) {
  const kind = tile ? "tile" : "row";
  return (
    <li
      aria-selected={index === active}
      className="relative isolate min-w-0"
      data-active={index === active ? "" : undefined}
      data-kind={kind}
      id={optionId(index)}
      onClick={(event) => {
        if (
          !event.currentTarget.contains((event.target as Element).closest("a"))
        )
          onTake(index);
      }}
      onPointerMove={() => onPoint(index)}
      role="option"
    >
      <SearchPart
        className="relative z-10 block min-w-0"
        index={index}
        name={kind}
      >
        {children}
      </SearchPart>
    </li>
  );
}

function Spacers({ count, posters }: { count: number; posters: boolean }) {
  if (count <= 0) return null;
  return Array.from({ length: count }, (_, index) =>
    posters ? (
      <li aria-hidden="true" className="invisible min-w-0" inert key={index}>
        <MoviePosterPlaceholder />
      </li>
    ) : (
      <li aria-hidden="true" className="h-16" key={index} />
    ),
  );
}

function Row({
  entry: { hit, kind },
  mixed,
  ...shared
}: {
  entry: SearchEntry;
  mixed: boolean;
  onNavigated: () => void;
  query: string;
}) {
  switch (kind) {
    case "movies":
    case "series":
      return <TitleResultRow {...shared} kind={kind} title={hit} />;
    case "people":
      return <PersonResultRow {...shared} person={hit} />;
    case "users":
      return <UserResultRow {...shared} mixed={mixed} user={hit} />;
    case "lists":
      return <ListResultRow {...shared} list={hit} />;
    case "reviews":
      return <ReviewResultRow {...shared} mixed={mixed} review={hit} />;
  }
}

function Poster({
  entry: { hit, kind },
  onNavigated,
}: {
  entry: SearchEntry;
  onNavigated: () => void;
}) {
  if (kind === "movies")
    return (
      <MoviePosterLink
        detail={hit.originalTitle}
        hold={null}
        movie={hit}
        onNavigated={onNavigated}
        sizes="110px"
      />
    );
  if (kind === "series")
    return (
      <SeriesPosterLink
        detail={hit.originalTitle}
        hold={null}
        onNavigated={onNavigated}
        seasons={hit.seasons}
        series={hit}
        sizes="110px"
      />
    );
  return null;
}

const isPosters = (scope: SearchScope) =>
  scope === "movies" || scope === "series";

export function Lead({
  choosing,
  entry: { hit, kind },
  id,
}: {
  choosing: Choosing;
  entry: SearchEntry;
  id: string;
}) {
  if (kind !== "movies" && kind !== "series") return null;
  return (
    <ul
      aria-label="Best match"
      className="relative isolate"
      id={id}
      onPointerLeave={() => choosing.onPoint(-1)}
      role="listbox"
    >
      <ResultSheet />
      <Option choosing={choosing} index={0} tile>
        <LeadResult
          kind={kind}
          onNavigated={choosing.onNavigated}
          title={hit}
        />
      </Option>
    </ul>
  );
}

export function Results({
  choosing,
  entries,
  id,
  scope,
  spacers,
  start,
}: {
  choosing: Choosing;
  entries: readonly SearchEntry[];
  id: string;
  scope: SearchScope;
  spacers: number;
  start: number;
}) {
  const posters = isPosters(scope);
  return (
    <div
      className={cn(
        SURFACE_SCROLL,
        "relative isolate -m-1 scroll-p-1 p-1",
        posters ? "max-h-scroll-lg" : ROWS_HEIGHT,
      )}
    >
      <ResultSheet />
      <ul
        aria-label={scope === "all" ? "Search results" : SCOPES[scope].label}
        className={posters ? RESULT_POSTER_GRID : ROW_LIST}
        id={id}
        onPointerLeave={() => choosing.onPoint(-1)}
        role="listbox"
      >
        {entries.map((entry, offset) => (
          <Option
            choosing={choosing}
            index={start + offset}
            key={`${entry.kind}:${entry.hit.id}`}
            tile={posters}
          >
            {posters ? (
              <Poster entry={entry} onNavigated={choosing.onNavigated} />
            ) : (
              <Row
                entry={entry}
                mixed={scope === "all"}
                onNavigated={choosing.onNavigated}
                query={choosing.query}
              />
            )}
          </Option>
        ))}
        <Spacers count={spacers} posters={posters} />
      </ul>
    </div>
  );
}

export function Tabs({
  chosenRef,
  onScope,
  scope,
  tabs,
}: {
  chosenRef: RefObject<boolean>;
  onScope: (scope: SearchScope) => void;
  scope: SearchScope;
  tabs: ReturnType<typeof tabsOf>;
}) {
  const open = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!chosenRef.current) return;
    chosenRef.current = false;
    open.current?.focus({ preventScroll: true });
    open.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [chosenRef, scope]);

  return (
    <SearchPart name="tabs">
      <div
        aria-label="Search for"
        className="scrollbar-none flex items-center gap-1 overflow-x-auto"
        role="group"
      >
        {tabs.map(({ count, scope: each }) => (
          <button
            aria-pressed={each === scope}
            className="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-ui-sm px-3 text-ui-md font-medium text-ui-foreground-muted hover:text-ui-foreground aria-pressed:bg-ui-control aria-pressed:text-ui-foreground"
            key={each}
            onClick={() => onScope(each)}
            ref={each === scope ? open : undefined}
            type="button"
          >
            {SCOPES[each].label}
            {count ? (
              <span className="text-ui-xs tabular-nums opacity-65">
                {count}
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </SearchPart>
  );
}

function SkeletonRows({ count }: { count: number }) {
  return (
    <div className={ROW_LIST}>
      {Array.from({ length: count }, (_, index) => (
        <div className="flex h-16 items-center gap-3 p-2 pr-4" key={index}>
          <SkeletonBlock className="h-12 w-8 shrink-0 rounded-tile" />
          <div className="flex flex-1 flex-col gap-2">
            <SkeletonBlock className="h-3 w-1/2 rounded-full" />
            <SkeletonBlock className="h-2.5 w-3/4 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function SkeletonPosters({ count }: { count: number }) {
  return (
    <div className={RESULT_POSTER_GRID}>
      {Array.from({ length: count }, (_, index) => (
        <SkeletonBlock
          className="aspect-2/3 w-full rounded-ui-md"
          key={index}
        />
      ))}
    </div>
  );
}

export function ResultsSkeleton({ scope }: { scope: SearchScope }) {
  return (
    <div
      aria-hidden="true"
      className={cn(scope === "all" && "flex flex-col gap-2.5")}
    >
      {scope === "all" ? (
        <>
          <SkeletonBlock className={cn(LEAD_HEIGHT, "w-full rounded-ui-md")} />
          <SkeletonBlock className="h-8 w-2/3 rounded-ui-sm" />
          <SkeletonRows count={ROWS_SHOWN} />
        </>
      ) : isPosters(scope) ? (
        <SkeletonPosters count={SEARCH_PER_PAGE[scope]} />
      ) : (
        <SkeletonRows count={SEARCH_PER_PAGE[scope]} />
      )}
    </div>
  );
}

export function PagerButton({
  direction,
  disabled,
  onClick,
}: {
  direction: "next" | "previous";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      {...tipProps(direction === "next" ? "Next page" : "Previous page", {
        kind: "control",
      })}
      aria-label={direction === "next" ? "Next page" : "Previous page"}
      disabled={disabled}
      icon
      onClick={onClick}
      size="sm"
    >
      <Icon
        icon={
          direction === "next"
            ? "solar:alt-arrow-right-linear"
            : "solar:alt-arrow-left-linear"
        }
        size={16}
      />
    </Button>
  );
}
