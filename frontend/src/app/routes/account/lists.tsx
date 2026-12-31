import { loadLists } from "@/features/lists/load";
import { AccountListsSkeleton } from "@/features/lists/skeleton";
import { ListsView } from "@/features/lists/view";
import { orMissing } from "@/lib/errors";
import { queryOf } from "@/server/request";
import { accountPage } from "@/app/account-page";
import type { Route } from "./+types/lists";

export function loader({ params, request }: Route.LoaderArgs) {
  return { page: orMissing(loadLists(params.username, queryOf(request))) };
}

export default accountPage("Lists", ListsView, AccountListsSkeleton);
