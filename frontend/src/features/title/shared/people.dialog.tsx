import { type ReactNode, useEffect, useRef, useState } from "react";
import { Segmented } from "@omerdlw/ui-sdk";
import {
  cn,
  DETAIL,
  LABEL,
  nested,
  RADIUS,
  WELL,
  WELL_HOVER,
  PANE,
} from "@/design/tokens";
import { DetailExpose } from "@/features/detail/theme";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { personHref } from "@guffin/shared/lib/site";
import {
  type PeopleModalData,
  peopleTabs,
  type PersonEntry,
} from "@guffin/shared/features/detail/model";
import { DockLink } from "@/design/dock/link";
import { ItemDialog } from "@/design/primitives/dialog";
import { MediaCard } from "@/design/primitives/media-card";
import { segment } from "@/design/primitives/segment";

const PERSON_PHOTO_WIDTHS = ["w45", "w185", "h632"] as const;

const ROWS_AT_A_TIME = 60;

function MoreRows({ onReached }: { onReached: () => void }) {
  const ref = useRef<HTMLLIElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onReached();
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [onReached]);

  return <li aria-hidden="true" className="h-px sm:col-span-2" ref={ref} />;
}

function PersonCard({
  compact = false,
  index,
  onNavigated,
  person,
  radius,
  dense = false,
}: {
  compact?: boolean;
  dense?: boolean;
  index?: number;
  onNavigated?: () => void;
  person: PersonEntry;
  radius?: number;
}) {
  const staged = index !== undefined;
  const photoRadius = radius === undefined ? undefined : nested(radius, 4);
  const photoPath = person.profilePath;
  const src = tmdbImageUrl("profile", photoPath, "h632");
  const srcSet =
    tmdbImageSrcSet("profile", photoPath, PERSON_PHOTO_WIDTHS) ?? undefined;
  const href = personHref(person.id);

  const photo = (
    <MediaCard
      aspect="free"
      className="shrink-0"
      fallbackIcon="solar:user-bold"
      fallbackIconSize={compact ? 14 : 20}
      frameClassName={
        compact ? "size-8" : dense ? "h-12 w-9" : DETAIL.personPhoto
      }
      framed={false}
      image={{
        sizes: compact ? "32px" : dense ? "36px" : "56px",
        src,
        srcSet,
      }}
      radius={photoRadius}
    />
  );

  const text = (value: string, className: string): ReactNode =>
    staged ? (
      <DetailExpose
        as="div"
        className={className}
        index={index}
        part="credit"
        text={value}
        truncate
      />
    ) : (
      <div className={className}>{value}</div>
    );

  return (
    <DockLink
      aria-label={`${person.name}, ${person.subtitle}`}
      href={href}
      onNavigated={onNavigated}
      className={cn(
        "media-card relative flex items-center gap-3 overflow-hidden",
        WELL,
        WELL_HOVER,
        compact
          ? "h-10 min-w-0 flex-1 p-1 pr-2"
          : dense
            ? "h-14 p-1 pr-3"
            : `${DETAIL.personRow} p-1 pr-4`,
      )}
      style={radius === undefined ? undefined : { borderRadius: radius }}
    >
      {photo}

      {compact ? (
        text(
          person.name,
          "min-w-0 truncate text-ui-sm font-semibold text-ui-foreground",
        )
      ) : (
        <div className={cn("flex min-w-0 flex-col", dense && "gap-0.5")}>
          {text(
            person.name,
            dense
              ? "truncate text-ui-md font-medium text-ui-foreground"
              : "truncate text-ui-md font-semibold text-ui-foreground",
          )}
          {text(
            person.subtitle,
            dense
              ? "truncate text-ui-sm text-ui-foreground-muted"
              : `truncate ${LABEL} text-ui-foreground-muted`,
          )}
        </div>
      )}
    </DockLink>
  );
}

function PeopleList({
  data,
  onNavigated,
}: {
  data: PeopleModalData;
  onNavigated: () => void;
}) {
  const [tab, setTab] = useState(data.initialTab);
  const tabs = peopleTabs(data.cast, data.crew);
  const people = tab === "cast" ? data.cast : data.crew;
  const [rows, setRows] = useState(ROWS_AT_A_TIME);
  const showMore = () => setRows((shown) => shown + ROWS_AT_A_TIME);

  return (
    <>
      <Segmented
        size="sm"
        aria-label="Cast or crew"
        className="shrink-0 self-start"
        items={tabs.map(segment)}
        onChange={(next) => {
          setTab(next);
          setRows(ROWS_AT_A_TIME);
        }}
        value={tab}
      />
      <ul
        className={`grid ${DETAIL.peopleDialog} max-w-full min-h-0 grid-cols-1 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-2`}
      >
        {people.slice(0, rows).map((person) => (
          <li className="min-w-0" key={person.id}>
            <PersonCard
              dense
              onNavigated={onNavigated}
              person={person}
              radius={RADIUS.md}
            />
          </li>
        ))}
        {rows < people.length ? (
          <MoreRows key={`${tab}:${rows}`} onReached={showMore} />
        ) : null}
      </ul>
    </>
  );
}

export function PeopleDialog({
  people,
  onClose,
}: {
  people: PeopleModalData | null;
  onClose: () => void;
}) {
  return (
    <ItemDialog
      className={cn(
        PANE,
        "max-h-[70dvh] w-auto max-w-full rounded-shell max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none",
      )}
      item={people}
      look={{
        root: "max-sm:place-items-end max-sm:p-0",
        body: "flex flex-col gap-3 overflow-hidden p-3",
      }}
      onClose={onClose}
      title="Cast & crew"
    >
      {(data) => <PeopleList data={data} onNavigated={onClose} />}
    </ItemDialog>
  );
}
