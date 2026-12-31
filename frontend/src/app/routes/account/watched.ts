import { redirect } from "react-router";
import { accountHref } from "@guffin/shared/lib/site";
import type { Route } from "./+types/watched";

export function loader({ params }: Route.LoaderArgs) {
  return redirect(`${accountHref(params.username)}/movies`, 308);
}
