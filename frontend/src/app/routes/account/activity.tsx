import { loadActivity } from "@/features/account/load";
import { ActivitySkeleton } from "@/features/account/skeleton";
import { ActivityView } from "@/features/account/activity";
import { orMissing } from "@/lib/errors";
import { queryOf } from "@/server/request";
import { accountPage } from "@/app/account-page";
import type { Route } from "./+types/activity";

export function loader({ params, request }: Route.LoaderArgs) {
  return { page: orMissing(loadActivity(params.username, queryOf(request))) };
}

export default accountPage("Activity", ActivityView, ActivitySkeleton);
