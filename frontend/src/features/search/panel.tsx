import {
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useDockActions } from "@omerdlw/core/dock";
import { Button, Input } from "@omerdlw/ui-sdk";
import { SearchPart, SearchStage, SearchSwap, useSearchPart } from "./theme";
import {
  SEARCH_MAX_QUERY_LENGTH,
  type SearchFailure,
  type SearchScope,
} from "@guffin/shared/features/search/model";
import { arrange, hrefOf, type SearchView, tabsOf } from "./arrange";
import { nounOf, SCOPES } from "./scopes";
import { Lead, PagerButton, Results, ResultsSkeleton, Tabs } from "./sections";
import { useSearch } from "./use-search";

export { SearchStyle } from "./theme";

function SearchField({
  activeId,
  busy,
  inputRef,
  listId,
  onChange,
  onKeyDown,
  onSubmit,
  value,
}: {
  activeId: string | undefined;
  busy: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  listId: string | undefined;
  onChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onSubmit: (event: FormEvent) => void;
  value: string;
}) {
  return (
    <form
      className="relative isolate w-full"
      data-busy={busy ? "" : undefined}
      onSubmit={onSubmit}
      role="search"
    >
      <Input
        aria-activedescendant={activeId}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={listId !== undefined}
        aria-label="Search movies, series, people, users, lists and reviews"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        enterKeyHint="search"
        maxLength={SEARCH_MAX_QUERY_LENGTH}
        name="search"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Search movies, series, people, users, lists…"
        ref={inputRef}
        role="combobox"
        spellCheck={false}
        type="search"
        value={value}
        width="full"
      />
    </form>
  );
}

function FailureNote({
  failure,
  onRetry,
}: {
  failure: SearchFailure;
  onRetry: () => void;
}) {
  return (
    <SearchPart className="flex flex-col items-center gap-2.5" name="note">
      <p className="px-1 py-2 text-center text-ui-md text-ui-foreground-muted">
        {failure.message}
      </p>
      {failure.code !== "invalid_query" ? (
        <Button onClick={onRetry}>Try again</Button>
      ) : null}
    </SearchPart>
  );
}

function EmptyNote({ query, scope }: { query: string; scope: SearchScope }) {
  return (
    <SearchPart
      className="flex flex-col items-center gap-1 px-1 py-3 text-center"
      name="note"
    >
      <p className="text-ui-md text-ui-foreground-muted">
        No {nounOf(scope)} for “{query}”
      </p>
      <p className="text-ui-sm text-ui-foreground-muted">
        {SCOPES[scope].hint}
      </p>
    </SearchPart>
  );
}

function Pager({
  index,
  onPage,
  view,
}: {
  index: number;
  onPage: (page: number) => void;
  view: SearchView;
}) {
  const from = view.page * view.perPage + 1;
  const to = Math.min(from + view.perPage - 1, view.total);

  return (
    <SearchPart
      className="flex items-center justify-between"
      index={index}
      name="footer"
    >
      <PagerButton
        direction="previous"
        disabled={view.page === 0}
        onClick={() => onPage(view.page - 1)}
      />
      <span className="flex flex-col items-center text-ui-sm text-ui-foreground-muted tabular-nums">
        <span className="font-semibold text-ui-foreground">{`${from}–${to}`}</span>
        <span>of {view.total}</span>
      </span>
      <PagerButton
        direction="next"
        disabled={view.page >= view.pages - 1}
        onClick={() => onPage(view.page + 1)}
      />
    </SearchPart>
  );
}

export function SearchAction({ onClose }: { onClose?: () => void } = {}) {
  const { navigate } = useDockActions();
  const resultsPart = useSearchPart("results");
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const tabChosenRef = useRef(false);
  const openerRef = useRef<HTMLElement | null>(null);
  const [scope, setScope] = useState<SearchScope>("all");
  const [page, setPage] = useState(0);
  const [cursor, setCursor] = useState<{
    key: string;
    index: number;
  } | null>(null);
  const {
    answered,
    clear,
    counts,
    failure,
    input,
    isLoading,
    query,
    results,
    retry,
    setInput,
  } = useSearch(scope);

  const view = arrange(scope, results, page);
  const shownEntries = view.lead ? [view.lead, ...view.entries] : view.entries;
  const hrefs = shownEntries.map(hrefOf);
  const hitCount = hrefs.length;
  const viewKey = `${scope}:${answered}:${view.page}`;
  const active = cursor?.key === viewKey ? cursor.index : -1;

  useEffect(() => {
    const opener = document.activeElement;
    if (opener instanceof HTMLElement && opener !== document.body) {
      openerRef.current = opener;
    }
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const optionId = (index: number) => `${listId}-${viewKey}-${index}`;
  const point = (index: number) =>
    setCursor(index < 0 ? null : { index, key: viewKey });

  const showSkeleton = isLoading && hitCount === 0;
  const showEmpty = !isLoading && !failure && query !== "" && hitCount === 0;

  const handleInput = (value: string) => {
    tabChosenRef.current = false;
    setInput(value);
    setPage(0);
  };

  const handleScope = (next: SearchScope) => {
    tabChosenRef.current = true;
    setScope(next);
    setPage(0);
  };

  const handleClear = () => {
    clear();
    setPage(0);
  };

  const open = (index: number) => {
    const href = hrefs[Math.max(index, 0)];
    if (!href || (isLoading && index < 0)) return;
    void navigate(href).then((committed) => {
      if (committed) handleClear();
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    open(active);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (hitCount === 0) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next =
        active < 0 && step < 0
          ? hitCount - 1
          : (active + step + hitCount) % hitCount;
      point(next);
      document
        .getElementById(optionId(next))
        ?.scrollIntoView({ block: "nearest" });
      return;
    }

    if (event.key !== "Escape") return;
    event.preventDefault();
    if (input) {
      event.stopPropagation();
      handleClear();
    } else if (onClose) {
      event.stopPropagation();
      openerRef.current?.focus({ preventScroll: true });
      onClose();
    }
  };

  const hasPager = scope !== "all" && view.pages > 1;

  const choosing = {
    active,
    onNavigated: handleClear,
    onPoint: point,
    onTake: open,
    optionId,
    query: answered,
  };
  const leadId = `${listId}-lead`;
  const lists = [
    view.lead ? leadId : null,
    view.entries.length > 0 ? listId : null,
  ].filter(Boolean);
  const tabs = (
    <Tabs
      chosenRef={tabChosenRef}
      onScope={handleScope}
      scope={scope}
      tabs={tabsOf(scope, counts)}
    />
  );

  const shown = `${scope}:${view.page}:${hrefs.join("|")}`;
  const swapId = failure
    ? "failure"
    : hitCount > 0
      ? shown
      : showSkeleton
        ? `loading:${scope}`
        : showEmpty
          ? `empty:${scope}:${query}`
          : "idle";

  return (
    <SearchStage className="flex flex-col">
      <SearchField
        activeId={active < 0 ? undefined : optionId(active)}
        busy={isLoading}
        inputRef={inputRef}
        listId={lists.length > 0 ? lists.join(" ") : undefined}
        onChange={handleInput}
        onKeyDown={handleKeyDown}
        onSubmit={handleSubmit}
        value={input}
      />

      {query && scope !== "all" ? <div className="pt-2.5">{tabs}</div> : null}

      <div aria-live="polite">
        <SearchSwap
          className="flex flex-col gap-2.5 pt-2.5 empty:hidden"
          cue="rows"
          id={swapId}
        >
          {failure ? (
            <FailureNote failure={failure} onRetry={retry} />
          ) : hitCount > 0 ? (
            <>
              <div
                key={viewKey}
                {...resultsPart}
                aria-busy={isLoading || undefined}
                className="flex flex-col gap-2.5 aria-busy:opacity-60"
              >
                {view.lead ? (
                  <Lead choosing={choosing} entry={view.lead} id={leadId} />
                ) : null}
                {scope === "all" ? tabs : null}
                {view.entries.length > 0 ? (
                  <Results
                    choosing={choosing}
                    entries={view.entries}
                    id={listId}
                    scope={scope}
                    spacers={hasPager ? view.perPage - view.entries.length : 0}
                    start={view.lead ? 1 : 0}
                  />
                ) : null}
              </div>

              {hasPager ? (
                <Pager index={hitCount + 1} onPage={setPage} view={view} />
              ) : null}
            </>
          ) : showSkeleton ? (
            <SearchPart name="note">
              <ResultsSkeleton scope={scope} />
            </SearchPart>
          ) : showEmpty ? (
            <EmptyNote query={query} scope={scope} />
          ) : null}
        </SearchSwap>
      </div>
    </SearchStage>
  );
}
