import type { JSX } from "react";
import { useSurfaceState } from "@omerdlw/core/dock";
import { Button } from "@omerdlw/ui-sdk";
import {
  POST_COUNTER_FROM,
  POST_MAX_LENGTH,
  POST_MEDIA_MAX,
  postLength,
} from "@guffin/shared/features/posts/model";
import { defineSurface } from "@/design/dock/define";
import { SideButton, TextBox } from "@/design/dock/form";
import {
  SURFACE_STACK,
  SurfacePart,
  SurfaceStage,
} from "@/design/dock/surface";
import { useSurfaceDraft } from "@/features/surfaces/draft";
import { Attachment, TagChips } from "@/features/posts/attachment";
import { emptyDraft, type SurfaceData } from "./model";
import {
  PicturePicker,
  PictureTray,
  SuggestionList,
  useComposer,
} from "./parts";

const WIDTH = 560;

const ICON = "solar:pen-new-square-bold";

const TITLES = { edit: "Edit post", new: "New post" } as const;

const SEND = { edit: "Save", new: "Post" } as const;

function subjectOf(data: SurfaceData): string {
  if (data.kind === "edit") return "your post";
  return data.attachment?.title ?? "New post";
}

function PostSurface({
  close,
  data,
}: {
  close: () => void;
  data: SurfaceData;
}): JSX.Element {
  const isEdit = data.kind === "edit";
  const { changed, draft, setDraft } = useSurfaceDraft({
    close,
    icon: ICON,
    initial: () => emptyDraft(data),
    title: subjectOf(data),
  });
  const [caret, setCaret] = useSurfaceState("caret", draft.content.length);
  const composer = useComposer({
    caret,
    changed,
    data,
    draft,
    onSent: close,
    setCaret,
    setDraft,
  });
  const { beginTag, picker, pictures, ready, saving } = composer;

  return (
    <SurfaceStage>
      <form className={SURFACE_STACK} {...composer.formProps}>
        {composer.showing ? <SuggestionList {...composer.listProps} /> : null}
        <SurfacePart className="w-full" name="item">
          <TextBox
            counterFrom={POST_COUNTER_FROM}
            disabled={saving}
            field={{ ...composer.fieldProps, autoFocus: true }}
            fieldRef={composer.field}
            label="Your post"
            lengthOf={postLength}
            maxLength={POST_MAX_LENGTH}
            mayExceed
            onChange={composer.write}
            placeholder="What's on your mind?"
            value={draft.content}
          />
        </SurfacePart>
        {isEdit ? null : (
          <>
            {draft.pictures.length ? (
              <PictureTray
                disabled={saving}
                draft={draft}
                pictures={pictures}
                setDraft={setDraft}
              />
            ) : null}
            {draft.tags.length ? (
              <TagChips
                disabled={saving}
                onRemove={composer.removeTag}
                tags={draft.tags}
              />
            ) : null}
            {draft.attachment ? (
              <Attachment attachment={draft.attachment} />
            ) : null}
          </>
        )}
        <SurfacePart className="flex w-full items-center gap-2.5" name="item">
          {isEdit ? null : (
            <>
              <PicturePicker composer={composer} />
              <SideButton
                disabled={saving || draft.pictures.length >= POST_MEDIA_MAX}
                icon="solar:gallery-add-linear"
                label="Add pictures"
                onClick={() => picker.current?.click()}
              />
              <SideButton
                disabled={saving}
                icon="solar:mention-circle-linear"
                label="Tag a film, series or person"
                onClick={beginTag}
              />
              <SideButton
                disabled={saving}
                icon="solar:eye-closed-linear"
                iconOn="solar:eye-closed-bold"
                label="Contains spoilers"
                onClick={composer.toggleSpoiler}
                pressed={draft.isSpoiler}
              />
            </>
          )}
          <Button
            className="min-w-0 flex-1"
            disabled={!ready}
            intent="primary"
            loading={saving}
            type="submit"
          >
            {SEND[data.kind]}
          </Button>
        </SurfacePart>
      </form>
    </SurfaceStage>
  );
}

function residentOf(data: SurfaceData): { key: string; label: string } {
  if (data.kind === "edit")
    return { key: `post:edit:${data.post.id}`, label: "Continue your changes" };
  return {
    key: `post:new:${data.attachment?.id ?? ""}`,
    label: "Continue your post",
  };
}

export const postSurface = defineSurface<{ data: SurfaceData }>({
  component: PostSurface,
  description: () => "",
  icon: ICON,
  id: "post",
  resident: ({ data }) => residentOf(data),
  title: ({ data }) => TITLES[data.kind],
  width: WIDTH,
});
