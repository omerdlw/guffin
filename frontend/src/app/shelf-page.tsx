import type { ComponentProps, JSX } from "react";
import { AccountTitle } from "@/features/account/title";
import { SeriesShelfView } from "@/features/library/series";
import { LibrarySkeleton } from "@/features/library/skeleton";
import { LibraryView } from "@/features/library/view";
import type { Missing } from "@/lib/errors";
import { type Loaded, Page } from "./page";

type Data<P> = Promise<Loaded<P> | Missing>;

export function shelfPage(section: string) {
  return function ShelfRoute({
    loaderData,
  }: {
    loaderData:
      | { films: null; series: Data<ComponentProps<typeof SeriesShelfView>> }
      | { films: Data<ComponentProps<typeof LibraryView>>; series: null };
  }): JSX.Element {
    const head = <AccountTitle section={section} />;
    const loading = <LibrarySkeleton />;

    return loaderData.series ? (
      <Page
        data={loaderData.series}
        head={head}
        loading={loading}
        view={SeriesShelfView}
      />
    ) : (
      <Page
        data={loaderData.films}
        head={head}
        loading={loading}
        view={LibraryView}
      />
    );
  };
}
