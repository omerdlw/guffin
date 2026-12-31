import type { ComponentType, JSX } from "react";
import { AccountTitle } from "@/features/account/title";
import type { Missing } from "@/lib/errors";
import { type Loaded, Page } from "./page";

export function accountPage<P extends object>(
  section: string,
  View: ComponentType<P>,
  Skeleton: ComponentType,
) {
  return function AccountRoute({
    loaderData,
  }: {
    loaderData: { page: Promise<Loaded<P> | Missing> };
  }): JSX.Element {
    return (
      <Page
        data={loaderData.page}
        head={<AccountTitle section={section} />}
        loading={<Skeleton />}
        view={View}
      />
    );
  };
}
