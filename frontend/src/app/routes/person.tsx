import { parsePersonId } from "@guffin/shared/features/person/model";
import { pageError } from "@/app/page";
import { loadPerson } from "@/features/person/load";
import { PersonSkeleton } from "@/features/person/skeleton";
import { PersonView } from "@/features/person/view";
import { orMissing, present } from "@/lib/errors";
import { detailPage } from "@/app/detail-page";
import type { Route } from "./+types/person";

export function loader({ params }: Route.LoaderArgs) {
  return { page: orMissing(loadPerson(present(parsePersonId(params.id)))) };
}

export const ErrorBoundary = pageError("Person");

export default detailPage(PersonView, PersonSkeleton);
