import { loadReviews } from "@/features/reviews/load";
import { AccountReviewsSkeleton } from "@/features/reviews/skeleton";
import { ReviewsView } from "@/features/reviews/view";
import { orMissing } from "@/lib/errors";
import { queryOf } from "@/server/request";
import { accountPage } from "@/app/account-page";
import type { Route } from "./+types/reviews";

export function loader({ params, request }: Route.LoaderArgs) {
  return { page: orMissing(loadReviews(params.username, queryOf(request))) };
}

export default accountPage("Reviews", ReviewsView, AccountReviewsSkeleton);
