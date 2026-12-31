import { useTask } from "@/lib/feedback";
import type { FormEvent, JSX } from "react";
import { useRouter } from "@/lib/router";
import { globalEvents } from "@omerdlw/core/events";
import { Button, toast } from "@omerdlw/ui-sdk";
import { SurfaceDiscard } from "@/design/dock/header";
import { SurfaceSubject, useSurfaceDraft } from "@/features/surfaces/draft";
import { saveListCommentAction } from "./actions";
import {
  getReviewValidationError,
  REVIEW_EVENTS,
  REVIEW_ICON,
  REVIEW_MAX_LENGTH,
} from "@guffin/shared/features/reviews/model";
import { defineSurface } from "@/design/dock/define";
import { TextBox } from "@/design/dock/form";
import {
  SURFACE_STACK,
  SurfaceActions,
  SurfacePart,
  SurfaceStage,
} from "@/design/dock/surface";

export interface CommentEditorData {
  href: string;
  kind: "list";
  listId: string;
  review: { content: string } | null;
  title: string;
}

const COMMENT_EDITOR_SURFACE_WIDTH = 560;

export const reviewEditorSurface = defineSurface<{ data: CommentEditorData }>({
  component: CommentEditorSurface,
  description: ({ data }) => data.title,
  icon: REVIEW_ICON,
  id: "list-comment",
  resident: ({ data }) => ({
    key: `list-comment:${data.listId}`,
    label: `Continue your comment on ${data.title}`,
  }),
  title: ({ data }) => `${data.review !== null ? "Edit" : "Add"} Comment`,
  width: COMMENT_EDITOR_SURFACE_WIDTH,
});

function CommentEditorSurface({
  close,
  data,
}: {
  close: () => void;
  data: CommentEditorData;
}): JSX.Element {
  const router = useRouter();
  const editing = data.review !== null;
  const {
    changed,
    draft: content,
    setDraft: setContent,
  } = useSurfaceDraft({
    close,
    icon: REVIEW_ICON,
    initial: () => data.review?.content ?? "",
    title: data.title,
  });
  const task = useTask({
    fallback: "Couldn't save your comment. Please try again",
    name: "CommentEditorSurface save",
  });
  const saving = task.pending;

  const text = content.trim();
  const problem = getReviewValidationError({
    allowRating: false,
    content,
    rating: null,
    requireText: true,
    textLabel: "comment",
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (problem) {
      toast(problem);
      return;
    }

    const result = await task.run(() =>
      saveListCommentAction(data.listId, text),
    );
    if (!result) return;
    router.refresh();
    globalEvents.emit(REVIEW_EVENTS.CHANGE, {
      rating: null,
      reason: "save",
      tmdbId: null,
    });
    close();
  }

  return (
    <SurfaceStage>
      <SurfaceSubject href={data.href} icon={REVIEW_ICON} title={data.title}>
        {changed ? (
          <SurfaceDiscard disabled={saving} onClick={() => close()} />
        ) : null}
      </SurfaceSubject>
      <form onSubmit={submit}>
        <div className={SURFACE_STACK}>
          <SurfacePart className="w-full" name="item">
            <TextBox
              disabled={saving}
              label="Comment"
              maxLength={REVIEW_MAX_LENGTH}
              onChange={setContent}
              placeholder="Write a comment…"
              value={content}
            />
          </SurfacePart>

          <SurfaceActions>
            <Button
              disabled={Boolean(problem)}
              intent="primary"
              loading={saving}
              type="submit"
            >
              {editing ? "Save" : "Publish"}
            </Button>
          </SurfaceActions>
        </div>
      </form>
    </SurfaceStage>
  );
}
