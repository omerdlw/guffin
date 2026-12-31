import type { JSX } from "react";
import { accountHref } from "@guffin/shared/lib/site";
import { ListsToolbar } from "./toolbar";
import {
  emptyShelfMessage,
  LIBRARY_COPY,
  LIBRARY_SORTS,
  titleFields,
  WATCHED_SORTS,
} from "@guffin/shared/features/library/model";
import type { LibraryPage } from "./load";
import { LibraryShelf } from "./shelf";

export function LibraryView({
  account,
  facets,
  filters,
  isOwner,
  kind,
  page,
}: LibraryPage): JSX.Element {
  const copy = LIBRARY_COPY[kind];

  return (
    <section className="flex flex-col gap-8" data-section={kind}>
      {facets ? (
        <ListsToolbar
          base={`${accountHref(account.username)}/${kind === "watched" ? "movies" : kind}`}
          fields={titleFields({
            facets,
            fallback: "added_desc",
            filters,
            sort: filters.sort,
            sorts: kind === "watched" ? WATCHED_SORTS : LIBRARY_SORTS,
          })}
          label="Search films"
          placeholder="Search films"
          query={filters.query}
        />
      ) : null}
      <LibraryShelf
        empty={emptyShelfMessage(
          filters,
          "films",
          isOwner ? copy.own : copy.empty,
        )}
        isOwner={isOwner}
        kind={kind}
        page={page}
      />
    </section>
  );
}
