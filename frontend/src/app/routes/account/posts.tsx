import { accountPage } from "@/app/account-page";
import { AccountPostsView } from "@/features/posts/account";
import { loadAccountPosts } from "@/features/posts/load";
import { PostsSkeleton } from "@/features/posts/skeleton";
import { orMissing } from "@/lib/errors";
import type { Route } from "./+types/posts";

export function loader({ params }: Route.LoaderArgs) {
  return { page: orMissing(loadAccountPosts(params.username)) };
}

export default accountPage("Posts", AccountPostsView, PostsSkeleton);
