import { parseCompanyId } from "@guffin/shared/features/company/model";
import { pageError } from "@/app/page";
import { loadNetwork } from "@/features/company/load";
import { CompanySkeleton } from "@/features/company/skeleton";
import { CompanyView } from "@/features/company/view";
import { orMissing, present } from "@/lib/errors";
import { detailPage } from "@/app/detail-page";
import type { Route } from "./+types/network";

export function loader({ params }: Route.LoaderArgs) {
  return { page: orMissing(loadNetwork(present(parseCompanyId(params.id)))) };
}

export const ErrorBoundary = pageError("Network");

export default detailPage(CompanyView, CompanySkeleton);
