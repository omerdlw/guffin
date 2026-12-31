import type { JSX } from "react";
import { Page, pageError, PageLoading } from "@/app/page";
import { loadPost } from "@/features/posts/load";
import { PostsPageSkeleton } from "@/features/posts/skeleton";
import { PostView } from "@/features/posts/thread";
import { orMissing } from "@/lib/errors";
import type { Route } from "./+types/post";

export function loader({ params }: Route.LoaderArgs) {
  return { page: orMissing(loadPost(params.id)) };
}

export const ErrorBoundary = pageError("Post");

export default function PostRoute({
  loaderData,
}: Route.ComponentProps): JSX.Element {
  return (
    <Page
      data={loaderData.page}
      loading={
        <PageLoading>
          <PostsPageSkeleton />
        </PageLoading>
      }
      view={PostView}
    />
  );
}
