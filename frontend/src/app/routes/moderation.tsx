import type { JSX } from "react";
import { Page, pageError, PageLoading } from "@/app/page";
import { loadModeration } from "@/features/moderation/load";
import { ModerationView } from "@/features/moderation/view";
import { PostsPageSkeleton } from "@/features/posts/skeleton";
import { orMissing } from "@/lib/errors";
import type { Route } from "./+types/moderation";

export function loader() {
  return { page: orMissing(loadModeration()) };
}

export const ErrorBoundary = pageError("Moderation");

export default function ModerationRoute({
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
      view={ModerationView}
    />
  );
}
