import { useTask } from "@/lib/feedback";
import type { FormEvent, JSX } from "react";
import { useRouter } from "@/lib/router";
import { useDockActions, useDockHold } from "@omerdlw/core/dock";
import { useConfirm } from "@/design/dock/confirm";
import { useSurfaceDraft } from "@/features/surfaces/draft";
import { accountHref, listHref } from "@guffin/shared/lib/site";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import {
  createListWithTitlesAction,
  deleteListAction,
  saveListAction,
} from "./actions";
import {
  LIST_DESCRIPTION_MAX,
  LIST_KINDS,
  LIST_TITLE_MAX,
  countTitles,
  type ListDraft,
  type ListFormData,
  listFormKey,
  type ListKind,
  saveThenRelease,
} from "@guffin/shared/features/lists/model";
import { LIST_COVER } from "./classes";
import { listOrderSurface } from "@/features/surfaces/handles";
import { defineSurface } from "@/design/dock/define";
import { SideButton, SurfaceEnds, TextBox } from "@/design/dock/form";
import { useSurfacePreload } from "@omerdlw/core/dock";
import { Button, Image, Input, Segmented } from "@omerdlw/ui-sdk";
import { holdKey } from "@/design/primitives/hold";
import { Icon } from "@/design/primitives/icon";
import { cn } from "@/design/tokens";
import {
  SURFACE_META,
  SURFACE_STACK,
  SurfacePart,
  SurfaceStage,
} from "@/design/dock/surface";
import {
  SurfaceDiscard,
  SurfaceHeaderAction,
  SurfaceHeaderActions,
} from "@/design/dock/header";

const iconOf = ({ list }: ListFormData) =>
  list ? "solar:pen-bold" : "solar:add-bold";

export const listFormSurface = defineSurface<{ data: ListFormData }>({
  component: ListFormSurface,
  description: ({ data }) =>
    data.list ? "Change this list" : "Name it and make it yours",
  icon: ({ data }) => iconOf(data),
  id: "list-form",
  resident: ({ data }) => ({
    key: listFormKey(data),
    label: data.list
      ? `Continue changing ${data.list.title}`
      : "Continue your new list",
  }),
  title: ({ data }) => (data.list ? "Edit List" : "New List"),
});

function KindChoice({
  disabled,
  kind,
  onChange,
}: {
  disabled: boolean;
  kind: ListKind;
  onChange: (kind: ListKind) => void;
}): JSX.Element {
  return (
    <Segmented
      aria-label="What the list holds"
      disabled={disabled}
      items={[
        { value: "movie" as const, label: LIST_KINDS.movie.label },
        { value: "series" as const, label: LIST_KINDS.series.label },
      ]}
      onChange={onChange}
      value={kind}
      width="full"
    />
  );
}

const LEAVES = [
  { at: 1, look: LIST_COVER.left },
  { at: 2, look: LIST_COVER.right },
  { at: 0, look: LIST_COVER.front },
] as const;

function ListCover({
  kind,
  posters,
}: {
  kind: ListKind;
  posters: readonly (string | null)[];
}): JSX.Element {
  return (
    <div aria-hidden className={LIST_COVER.fan}>
      {LEAVES.map(({ at, look }) => {
        const src = tmdbImageUrl("poster", posters[at] ?? null, "w185");
        return (
          <span
            className={cn(LIST_COVER.leaf, look, !src && LIST_COVER.empty)}
            key={at}
          >
            {src ? (
              <Image
                alt=""
                className="size-full"
                look={{ picture: "size-full object-cover" }}
                radius="none"
                src={src}
              />
            ) : at === 0 ? (
              <Icon icon={LIST_KINDS[kind].fallbackIcon} size={24} />
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

function ListFormSurface({
  close,
  data,
}: {
  close: (result?: unknown) => void;
  data: ListFormData;
}): JSX.Element {
  const router = useRouter();
  const { navigate, openSurface } = useDockActions();
  useSurfacePreload(listOrderSurface);
  const { release } = useDockHold();
  const { list, returnsToOpener = false, titles } = data;

  const { changed, draft, setDraft } = useSurfaceDraft<ListDraft>({
    close,
    icon: iconOf(data),
    initial: () => ({
      description: list?.description ?? "",
      isPrivate: list?.isPrivate ?? false,
      isRanked: list?.isRanked ?? false,
      kind: list?.kind ?? data.kind ?? "movie",
      title: list?.title ?? "",
    }),
    title: list?.title ?? "New list",
  });
  const task = useTask({
    fallback: "Couldn't save your list. Please try again",
    name: "ListFormSurface save",
  });
  const confirm = useConfirm();

  const updateDraft = (patch: Partial<ListDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim() || task.pending) return;
    const result = await saveThenRelease(
      () =>
        task.run(
          () =>
            titles
              ? createListWithTitlesAction(
                  draft,
                  titles.map(({ id }) => id),
                )
              : saveListAction(list?.id ?? null, draft),
          { key: "save" },
        ),
      () => {
        if (titles && !returnsToOpener) {
          release(titles.map(({ id }) => holdKey(draft.kind, id)));
        }
      },
    );
    if (!result) return;
    close(result);
    if (returnsToOpener) return;
    if (list) router.refresh();
    else void navigate(listHref(data.username, result.slug));
  }

  async function remove() {
    if (!list || task.pending) return;
    const yes = await confirm({
      description: "The list and its order are removed for good",
      title: `Delete ${list.title}?`,
    });
    if (!yes) return;
    const result = await task.run(() => deleteListAction(list.id), {
      fallback: "Couldn't delete this list. Please try again",
      key: "delete",
      name: "ListFormSurface delete",
    });
    if (!result) return;
    close();
    void navigate(`${accountHref(data.username)}/lists`);
  }

  const disabled = task.pending;
  const canOrder = list !== undefined && (list.itemsCount ?? 0) > 1;
  const posters =
    titles?.map(({ posterPath }) => posterPath) ?? data.posters ?? [];
  const count = titles?.length ?? list?.itemsCount ?? 0;

  return (
    <SurfaceStage>
      {list || changed ? (
        <SurfaceHeaderActions>
          {changed ? (
            <SurfaceDiscard disabled={disabled} onClick={() => close()} />
          ) : null}
          {canOrder ? (
            <SurfaceHeaderAction
              disabled={disabled}
              icon="solar:sort-vertical-bold"
              label={list.kind === "series" ? "Series order" : "Film order"}
              onClick={() =>
                void (
                  openSurface &&
                  listOrderSurface.open(openSurface, {
                    data: {
                      kind: list.kind,
                      listId: list.id,
                      title: list.title,
                    },
                  })
                )
              }
              text
            />
          ) : null}
          {list ? (
            <SurfaceHeaderAction
              disabled={disabled}
              icon="solar:trash-bin-trash-bold"
              label="Delete"
              loading={task.busy("delete")}
              onClick={() => void remove()}
              text
            />
          ) : null}
        </SurfaceHeaderActions>
      ) : null}
      <form onSubmit={save}>
        <div className={SURFACE_STACK}>
          <SurfacePart name="item">
            <ListCover kind={draft.kind} posters={posters} />
          </SurfacePart>
          <SurfacePart className="flex flex-col items-center" name="item">
            <Input
              aria-label="List name"
              data-dock-autofocus={list ? undefined : ""}
              disabled={disabled}
              look={LIST_COVER.name}
              maxLength={LIST_TITLE_MAX}
              onChange={(event) => updateDraft({ title: event.target.value })}
              placeholder="Name your list"
              value={draft.title}
            />
            <p className={SURFACE_META}>
              {[
                count
                  ? countTitles(count, draft.kind)
                  : `No ${LIST_KINDS[draft.kind].nouns} yet`,
                draft.isPrivate ? "Private" : "Public",
                ...(draft.isRanked ? ["Ranked"] : []),
              ].join(" · ")}
            </p>
          </SurfacePart>
          <SurfacePart name="item">
            <TextBox
              disabled={disabled}
              label="Description"
              maxLength={LIST_DESCRIPTION_MAX}
              maxRows={8}
              onChange={(description) => updateDraft({ description })}
              placeholder="What is this list about?"
              rows={2}
              value={draft.description}
            />
          </SurfacePart>
          {list || titles ? null : (
            <SurfacePart name="item">
              <KindChoice
                disabled={disabled}
                kind={draft.kind}
                onChange={(kind) => updateDraft({ kind })}
              />
            </SurfacePart>
          )}
          <SurfaceEnds
            end={
              <SideButton
                disabled={disabled}
                icon="solar:lock-unlocked-linear"
                iconOn="solar:lock-bold"
                label="Private"
                onClick={() => updateDraft({ isPrivate: !draft.isPrivate })}
                pressed={draft.isPrivate}
                tip={
                  draft.isPrivate
                    ? "Private: only you can see it"
                    : "Public: anyone can see it"
                }
              />
            }
            fill
            start={
              <SideButton
                disabled={disabled}
                icon="solar:ranking-linear"
                iconOn="solar:ranking-bold"
                label="Ranked"
                onClick={() => updateDraft({ isRanked: !draft.isRanked })}
                pressed={draft.isRanked}
                tip={
                  draft.isRanked
                    ? "Ranked: numbered, in your order"
                    : "Not ranked"
                }
              />
            }
          >
            <Button
              className="w-full"
              intent="primary"
              disabled={!draft.title.trim() || disabled}
              loading={task.busy("save")}
              type="submit"
            >
              {list ? "Save" : "Create list"}
            </Button>
          </SurfaceEnds>
        </div>
      </form>
    </SurfaceStage>
  );
}
