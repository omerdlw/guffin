import type { ComponentType, JSX } from "react";
import type { Missing } from "@/lib/errors";
import { type Loaded, Page, PageLoading } from "./page";

export function detailPage<P extends object>(
  View: ComponentType<P>,
  Skeleton: ComponentType,
) {
  return function DetailRoute({
    loaderData,
    params,
  }: {
    loaderData: { page: Promise<Loaded<P> | Missing> };
    params: Readonly<Record<string, string | undefined>>;
  }): JSX.Element {
    return (
      <Page
        data={loaderData.page}
        key={Object.values(params).join("-")}
        loading={
          <PageLoading>
            <Skeleton />
          </PageLoading>
        }
        view={View}
      />
    );
  };
}
