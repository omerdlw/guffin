import { useTask } from "@/lib/feedback";
import {
  type CSSProperties,
  type FormEvent,
  type JSX,
  memo,
  useEffect,
  useState,
} from "react";
import { report } from "@omerdlw/core/utils";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { Image, toast } from "@omerdlw/ui-sdk";
import { useDockActions, useSurfacePreload } from "@omerdlw/core/dock";
import {
  getTitleListsAction,
  setListMembershipAction,
} from "@/features/lists/actions";
import {
  countTitles,
  type HeldTitle,
  LIST_TITLE_MAX,
  type ListKind,
  type MovieListSummary,
  previewPosters,
} from "@guffin/shared/features/lists/model";
import {
  LIST_PICKER,
  listMarkVariants,
  listRowVariants,
} from "@/features/lists/classes";
import { findLists } from "./find";
import { ActionIcon } from "@/design/dock/action";
import { defineSurface } from "@/design/dock/define";
import {
  SurfaceHeaderAction,
  SurfaceHeaderActions,
} from "@/design/dock/header";
import { useAccount } from "@/features/account/provider";
import { useAuth } from "@/features/auth/provider";
import { listFormSurface } from "@/features/surfaces/handles";
import { Icon } from "@/design/primitives/icon";
import {
  GROUP_HIGHLIGHT,
  SURFACE_META,
  SURFACE_TITLE,
  SURFACE_SCROLL,
  SURFACE_STACK,
  SurfaceLoading,
  SurfacePart,
  SurfaceSearch,
  SurfaceStage,
  SurfaceSwap,
  SurfaceMessage,
} from "@/design/dock/surface";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import { cn } from "@/design/tokens";
import { Spinner } from "@/design/primitives/spinner";

interface ListPickerLibrary {
  lists: MovieListSummary[];
  memberships: ReadonlySet<string>;
  status: "error" | "loading" | "ready";
}

interface ListPickerData {
  held: HeldTitle;
  kind: ListKind;
}

const FAN_POSTERS = 3;

export const listPickerSurface = defineSurface<{ data: ListPickerData }>({
  component: ListPickerSurface,
  description: ({ data }) =>
    data.kind === "series"
      ? "Choose the lists this series belongs to"
      : "Choose the lists this movie belongs to",
  icon: "solar:list-plus-bold",
  title: "Your Lists",
});

function ListFan({ list }: { list: MovieListSummary }): JSX.Element {
  const posters = previewPosters(list)
    .slice(0, FAN_POSTERS)
    .map((path) => tmdbImageUrl("poster", path, "w185"))
    .filter((src): src is string => Boolean(src));
  const stack = posters.map((src, depth) => ({ src, depth })).reverse();

  return (
    <span className={LIST_PICKER.fan}>
      {posters.length === 0 ? (
        <Icon
          className="justify-self-center text-ui-foreground-muted/60"
          icon="solar:folder-bold"
          size={18}
        />
      ) : null}
      {stack.map(({ src, depth }) => (
        <span
          className={LIST_PICKER.leaf}
          data-slot="leaf"
          key={depth}
          style={{ "--fan": depth } as CSSProperties}
        >
          <Image
            alt=""
            src={src}
            className="size-full bg-ui-control"
            look={{
              picture: "size-full object-cover select-none pointer-events-none",
            }}
            radius="none"
          />
        </span>
      ))}
    </span>
  );
}

function ListMark({
  inList,
  pending,
}: {
  inList: boolean;
  pending: boolean;
}): JSX.Element {
  return (
    <span className={listMarkVariants({ chosen: inList })}>
      {pending ? (
        <Spinner size={12} />
      ) : (
        <ActionIcon
          icon={inList ? "solar:check-bold" : "solar:add-bold"}
          size={14}
        />
      )}
    </span>
  );
}

const ListRow = memo(function ListRow({
  inList,
  kind,
  list,
  onToggle,
  pending,
}: {
  inList: boolean;
  kind: ListKind;
  list: MovieListSummary;
  onToggle: () => void;
  pending: boolean;
}): JSX.Element {
  const highlight = useHighlight(list.id, GROUP_HIGHLIGHT);

  return (
    <button
      {...highlight.props}
      aria-busy={pending || undefined}
      aria-pressed={inList}
      className={listRowVariants({ chosen: inList })}
      disabled={pending}
      onClick={onToggle}
      type="button"
    >
      <ListFan list={list} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={SURFACE_TITLE}>{list.title}</span>
        <span
          className={cn(SURFACE_META, "flex items-center gap-1.5 font-medium")}
        >
          {list.isPrivate ? <Icon icon="solar:lock-bold" size={12} /> : null}
          {countTitles(list.itemsCount, kind)}
        </span>
      </span>
      <ListMark inList={inList} pending={pending} />
    </button>
  );
});

function ListShelf({
  kind,
  library,
  lists,
  onToggle,
  pending,
}: {
  kind: ListKind;
  library: ListPickerLibrary;
  lists: MovieListSummary[];
  onToggle: (list: MovieListSummary) => void;
  pending: (listId: string) => boolean;
}): JSX.Element | null {
  if (library.status === "loading") {
    return <SurfaceLoading />;
  }

  if (library.status === "error") {
    return (
      <SurfaceMessage
        description="Please try again in a moment"
        icon="solar:danger-bold"
        title="Your lists could not be loaded"
      />
    );
  }

  if (library.lists.length === 0) {
    return (
      <SurfaceMessage
        description={`Make one to start it with this ${kind === "series" ? "series" : "movie"}`}
        icon="solar:folder-open-bold"
        title="No lists yet"
      />
    );
  }

  if (lists.length === 0) {
    return (
      <SurfaceMessage
        description="Try another name, or make a new list"
        icon="solar:magnifer-linear"
        title="No list by that name"
      />
    );
  }

  return (
    <HighlightGroup className={LIST_PICKER.rows}>
      {lists.map((list, index) => (
        <SurfacePart index={index} key={list.id} name="row">
          <ListRow
            inList={library.memberships.has(list.id)}
            kind={kind}
            list={list}
            onToggle={() => onToggle(list)}
            pending={pending(list.id)}
          />
        </SurfacePart>
      ))}
    </HighlightGroup>
  );
}

function shelfKeyOf({ lists, status }: ListPickerLibrary): string {
  if (status !== "ready") return status;
  return lists.length === 0 ? "empty" : "rows";
}

function toggleMember(
  members: ReadonlySet<string>,
  id: string,
  present: boolean,
): Set<string> {
  const next = new Set(members);
  if (present) next.add(id);
  else next.delete(id);
  return next;
}

function ListPickerSurface({ data }: { data: ListPickerData }): JSX.Element {
  const { held, kind } = data;
  const tmdbId = held.id;
  const { openSurface } = useDockActions();
  const { account } = useAccount();
  const userId = useAuth().user?.id;
  useSurfacePreload(listFormSurface);

  const [library, setLibrary] = useState<ListPickerLibrary>({
    lists: [],
    memberships: new Set(),
    status: "loading",
  });
  const [query, setQuery] = useState("");
  const [made, setMade] = useState(0);
  const task = useTask({
    fallback: "Couldn't update your list. Please try again",
    name: "ListPickerSurface toggle",
  });
  const name = query.trim();
  const lists = findLists(library.lists, name);

  useEffect(() => {
    let cancelled = false;
    getTitleListsAction(kind, tmdbId)
      .then((result) => {
        if (cancelled) return;
        if (result.success) {
          const memberships = new Set(result.memberships);
          const lists = [...result.lists].sort(
            (a, b) =>
              Number(memberships.has(b.id)) - Number(memberships.has(a.id)),
          );
          setLibrary({ lists, memberships, status: "ready" });
        } else {
          setLibrary((current) => ({ ...current, status: "error" }));
          toast(result.error);
        }
      })
      .catch((error) => {
        if (cancelled) return;
        report("ListPickerSurface load", error);
        setLibrary((current) => ({ ...current, status: "error" }));
      });
    return () => {
      cancelled = true;
    };
  }, [kind, tmdbId, made]);

  const remember = (list: MovieListSummary, inList: boolean) =>
    setLibrary((current) => ({
      ...current,
      lists: current.lists.some((item) => item.id === list.id)
        ? current.lists.map((item) => (item.id === list.id ? list : item))
        : [list, ...current.lists],
      memberships: toggleMember(current.memberships, list.id, inList),
    }));

  async function toggle(list: MovieListSummary) {
    const result = await task.run(
      () =>
        setListMembershipAction(
          kind,
          tmdbId,
          list.id,
          !library.memberships.has(list.id),
        ),
      { key: list.id },
    );
    if (result) remember(result.list, result.inList);
  }

  async function create() {
    if (!openSurface) return;
    const result = await listFormSurface.open(openSurface, {
      data: {
        kind,
        returnsToOpener: true,
        titles: [held],
        username: account?.username ?? userId ?? "",
      },
    });
    if (!result) return;
    setQuery("");
    setMade((count) => count + 1);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name || task.pending) return;
    const first = lists.at(0);
    if (first && !library.memberships.has(first.id)) void toggle(first);
  }

  return (
    <SurfaceStage>
      <SurfaceHeaderActions>
        <SurfaceHeaderAction
          icon="solar:add-bold"
          label="New list"
          onClick={() => void create()}
          text
        />
      </SurfaceHeaderActions>
      <div className={SURFACE_STACK}>
        {library.lists.length > 0 ? (
          <SurfacePart name="item">
            <form onSubmit={submit}>
              <SurfaceSearch
                label="Find a list"
                maxLength={LIST_TITLE_MAX}
                onChange={setQuery}
                value={query}
              />
            </form>
          </SurfacePart>
        ) : null}

        <div className={cn(SURFACE_SCROLL, LIST_PICKER.scroll)}>
          <SurfaceSwap cue="rows" id={shelfKeyOf(library)}>
            <ListShelf
              kind={kind}
              library={library}
              lists={lists}
              onToggle={(list) => void toggle(list)}
              pending={task.busy}
            />
          </SurfaceSwap>
        </div>
      </div>
    </SurfaceStage>
  );
}
