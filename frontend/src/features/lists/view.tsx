import type { JSX } from "react";
import {
  emptyShelfMessage,
  sortField,
  titleFields,
} from "@guffin/shared/features/library/model";
import {
  ENTRY_SORTS,
  LIST_KINDS,
  LIST_SORTS,
  LISTS_PAGE_SIZE,
} from "@guffin/shared/features/lists/model";
import { accountHref, listHref } from "@guffin/shared/lib/site";
import { ListsToolbar } from "@/features/library/toolbar";
import { ListComments, ListDock, ListEntries, ListHeader } from "./detail";
import type { ListPage, ListsPage } from "./load";
import { ListsShelf } from "./shelf";
import { Pager } from "@/design/primitives/pager";
import { EmptyLine } from "@/design/primitives/empty-line";

export function ListsView({
  account,
  isOwner,
  kind,
  page,
  query,
  sort,
}: ListsPage): JSX.Element {
  if (page.items.length === 0 && !query && !isOwner) {
    return (
      <section className="flex flex-col gap-8" data-section="lists">
        <EmptyLine>No {kind === "series" ? "series " : ""}lists yet</EmptyLine>
        <Pager size={LISTS_PAGE_SIZE} total={page.total} />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-8" data-section="lists">
      {page.items.length > 0 || query ? (
        <ListsToolbar
          base={`${accountHref(account.username)}/lists`}
          fields={[sortField(LIST_SORTS, sort, "updated")]}
          keep={kind === "series" ? { media: "series" } : undefined}
          label="Search lists"
          placeholder="Search lists"
          query={query}
        />
      ) : null}
      <ListsShelf
        empty={
          query
            ? `No lists match “${query}”`
            : kind === "series"
              ? "Start a list here, or from any series page"
              : "Start a list here, or from any film page"
        }
        isOwner={isOwner}
        key={kind}
        kind={kind}
        page={page}
        query={query}

        username={account.username}
      />
    </section>
  );
}

export function ListView({
  account,
  comments,
  entries,
  facets,
  filters,
  isOwner,
  list,
  own,
  viewerId,
}: ListPage): JSX.Element {
  const text = filters.query;

  const noun = LIST_KINDS[list.kind].nouns;

  return (
    <section className="flex flex-col gap-14" data-section="list">
      <ListDock
        comment={own}
        isOwner={isOwner}
        list={list}
        owner={{ displayName: account.displayName, id: account.id }}
        signedIn={viewerId !== null}
        username={account.username}
      />
      <ListHeader list={list} username={account.username} />
      <div className="flex flex-col gap-8">
        {list.itemsCount > 0 ? (
          <ListsToolbar
            base={listHref(account.username, list.slug)}
            fields={titleFields({
              facets,
              fallback: "position",
              filters,
              sort: filters.sort,
              sorts: ENTRY_SORTS,
            })}
            label={`Search ${list.title}`}
            placeholder="Search this list"
            query={text}
          />
        ) : null}
        <ListEntries
          empty={emptyShelfMessage(
            filters,
            noun,
            isOwner ? LIST_KINDS[list.kind].emptyHint : "This list is empty",
          )}
          list={list}
          page={entries}
        />
      </div>
      <ListComments
        comments={comments}
        list={list}
        total={Math.max(list.reviewsCount, comments.length)}
        username={account.username}
        viewerId={viewerId}
      />
    </section>
  );
}
