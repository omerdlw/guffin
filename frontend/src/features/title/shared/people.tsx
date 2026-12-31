import { type CSSProperties, Suspense, use, useState } from "react";
import { Image } from "@omerdlw/ui-sdk";
import { cn, nested, RADIUS } from "@/design/tokens";
import {
  DetailExpose,
  detailPart,
  DetailSection,
  DetailSwap,
} from "@/features/detail/theme";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { movieHref, personHref, seriesHref } from "@guffin/shared/lib/site";
import {
  type PeopleModalData,
  type KnownForMap,
  FEATURED_PEOPLE,
  type PeopleTab,
  type PersonEntry,
} from "@guffin/shared/features/detail/model";
import { CAST, CAST_SEATS } from "@/features/detail/page.model";
import { PeopleDialog } from "./people.dialog";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { tipProps } from "@/design/primitives/tip";
import { cursorProps } from "@/motion/cursor/props";

interface MoviePeopleProps {
  cast: PersonEntry[];
  crew: PersonEntry[];
  knownFor?: Promise<KnownForMap>;
}

const MOVIE_COMPACT_PEOPLE = 3;

const STACK = {
  "--photo": "40cqi",
  "--grow": "2.86",
  "--pad": "0.375rem",
  "--poster": "7.5cqi",
} as CSSProperties;

const CARD_RADIUS = nested(RADIUS.shell, 6);

function KnownForLeaves({
  knownFor,
  personId,
  tab,
}: {
  knownFor: Promise<KnownForMap>;
  personId: number;
  tab: PeopleTab;
}) {
  const titles = use(knownFor)[tab][personId] ?? [];
  return titles.map((title, index) => (
    <DockLink
      {...tipProps(title.title, { owned: true, side: "bottom" })}
      aria-label={title.title}
      key={title.id}
      className={
        "block aspect-2/3 w-(--poster) origin-top -translate-y-4 scale-[0.82] overflow-hidden rounded-ui-sm bg-ui-control opacity-0 ring-1 ring-ui-border outline-none *:size-full"
      }
      {...cursorProps({ mode: "card", label: "" })}
      data-slot="leaf"
      href={
        title.kind === "series" ? seriesHref(title.id) : movieHref(title.id)
      }
      style={{ "--i": index } as CSSProperties}
    >
      <Image
        alt=""
        sizes="56px"
        src={tmdbImageUrl("poster", title.posterPath, "w500")}
        radius="none"
      />
    </DockLink>
  ));
}

const PHOTO_SIZES = ["w185", "h632"] as const;

function CastPortrait({
  src,
  srcSet,
}: {
  src: string | null;
  srcSet?: string;
}) {
  if (!src) {
    return (
      <span className={"absolute inset-0 grid place-items-center"}>
        <Icon
          className="text-ui-foreground-muted/60"
          icon="solar:user-bold"
          size={32}
        />
      </span>
    );
  }
  return (
    <span className={"cast-photo *:size-full"} data-slot="picture">
      <Image
        alt=""
        sizes="(min-width: 768px) 460px, 50vw"
        src={src}
        srcSet={srcSet}
        look={{ picture: "object-cover object-top" }}
        radius="none"
      />
    </span>
  );
}

function CastSpine({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className={
        "pointer-events-none absolute inset-y-3.5 left-1/2 -translate-x-1/2 rotate-180 overflow-hidden"
      }
    >
      <span
        className={cn(
          "cast-spine block h-full truncate [writing-mode:vertical-rl]",
          "text-ui-sm font-semibold tracking-label uppercase text-ui-foreground",
        )}
        data-slot="spine"
      >
        {name}
      </span>
    </span>
  );
}

function CastCaption({
  index,
  person,
}: {
  index: number;
  person: PersonEntry;
}) {
  return (
    <span
      className={
        "cast-caption pointer-events-none absolute bottom-3.5 left-1/2 overflow-hidden px-3"
      }
    >
      <span
        className={"cast-lines flex flex-col items-center gap-0.5 text-center"}
        data-slot="caption"
      >
        <DetailExpose
          as="span"
          className={cn(
            "block max-w-full truncate text-ui-lg font-semibold text-ui-foreground",
          )}
          index={index}
          part="credit"
          text={person.name}
          truncate
        />
        <DetailExpose
          as="span"
          className="block max-w-full truncate text-ui-xs tracking-label uppercase text-ui-foreground-muted"
          index={index}
          part="credit"
          text={person.subtitle}
          truncate
        />
      </span>
    </span>
  );
}

function CastCard({
  index,
  knownFor,
  person,
  tab,
}: {
  index: number;
  knownFor?: Promise<KnownForMap>;
  person: PersonEntry;
  tab: PeopleTab;
}) {
  const seat = CAST_SEATS[index]!;
  const photoPath = person.profilePath;
  const src = tmdbImageUrl("profile", photoPath, "w185");
  const srcSet = tmdbImageSrcSet("profile", photoPath, PHOTO_SIZES);

  return (
    <li
      {...detailPart("person")}
      className={CAST.seat}
      data-lead={index === 0 ? "" : undefined}
      data-seat=""
      style={
        {
          "--i": index,
          order: seat.order,
          "--gather": `${-seat.x}cqi`,
        } as CSSProperties
      }
    >
      <div className={CAST.holder} data-slot="deck">
        <div
          aria-hidden="true"
          className="cast-frame rounded-shell bg-ui-background/80 ring-1 ring-ui-border ring-inset"
          data-slot="folder"
        />
        <DockLink
          aria-label={`${person.name}, ${person.subtitle}`}
          className={
            "absolute inset-0 overflow-hidden bg-ui-control outline-offset-2"
          }
          href={personHref(person.id)}
          style={{ borderRadius: CARD_RADIUS }}
        >
          <CastPortrait src={src} srcSet={srcSet ?? undefined} />
          <span
            aria-hidden="true"
            className={
              "cast-shade pointer-events-none absolute inset-0 bg-ui-background"
            }
            data-slot="shade"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-ui-background/80 via-ui-background/30 to-transparent"
          />
          <CastSpine name={person.name} />
          <CastCaption index={index} person={person} />
        </DockLink>
        {knownFor ? (
          <div
            className={
              "cast-shelf absolute top-[calc(100%+var(--pad))] left-1/2 flex -translate-x-1/2 gap-[1cqi]"
            }
          >
            <Suspense fallback={null}>
              <KnownForLeaves
                knownFor={knownFor}
                personId={person.id}
                tab={tab}
              />
            </Suspense>
          </div>
        ) : null}
      </div>
    </li>
  );
}

function CreditRoll({
  compact,
  first,
  more,
  onMore,
}: {
  compact: PersonEntry[];
  first: number;
  more: number;
  onMore: () => void;
}) {
  return (
    <div className={CAST.roll}>
      {compact.map((person, index) => (
        <span
          className={"inline-flex items-baseline gap-x-2.5 whitespace-nowrap"}
          key={person.id}
        >
          {index === 0 ? (
            <span
              {...detailPart("cameo")}
              className={"text-ui-foreground-muted lowercase"}
            >
              with
            </span>
          ) : null}
          <CreditName index={first + index} person={person} />
          {index < compact.length - 1 ? (
            <span
              {...detailPart("cameo")}
              aria-hidden="true"
              className={"text-ui-foreground-muted/60 lowercase"}
            >
              ·
            </span>
          ) : null}
        </span>
      ))}
      {more > 0 ? (
        <button
          {...detailPart("cameo")}
          aria-label="Show full cast and crew"
          className={
            "relative inline-flex items-center gap-1 text-ui-foreground-muted lowercase outline-offset-4"
          }
          style={{ "--i": first + compact.length } as CSSProperties}
          {...cursorProps({ fit: "ink" })}
          onClick={onMore}
          type="button"
        >
          {compact.length > 0 ? "and " : ""}
          {more} more
          <Icon icon="solar:alt-arrow-right-linear" size={14} />
        </button>
      ) : null}
    </div>
  );
}

function CreditName({ index, person }: { index: number; person: PersonEntry }) {
  return (
    <DockLink
      {...detailPart("cameo")}
      aria-label={`${person.name}, ${person.subtitle}`}
      className={
        "relative inline-flex items-center gap-1 text-ui-foreground outline-offset-4 before:absolute before:-inset-x-1 before:-top-1 before:-bottom-2.5 before:content-[''] hover:z-2"
      }
      {...cursorProps({ fit: "ink" })}
      href={personHref(person.id)}
      style={{ "--i": index } as CSSProperties}
      {...tipProps(person.name, {
        image: tmdbImageUrl("profile", person.profilePath, "h632"),
        side: "bottom",
      })}
    >
      {person.name}
    </DockLink>
  );
}

export function DetailPeople({ cast, crew, knownFor }: MoviePeopleProps) {
  const [roll, setRoll] = useState<PeopleModalData | null>(null);
  const tab: PeopleTab = cast.length > 0 ? "cast" : "crew";
  const people = tab === "cast" ? cast : crew;
  if (people.length === 0) return null;

  const featured = people.slice(0, FEATURED_PEOPLE);
  const compact = people.slice(
    FEATURED_PEOPLE,
    FEATURED_PEOPLE + MOVIE_COMPACT_PEOPLE,
  );
  const more = people.length - featured.length - compact.length;

  const open = (initialTab: PeopleTab) => {
    setRoll({ cast, crew, initialTab });
  };

  return (
    <DetailSection className={CAST.section} cue="shelf">
      <h2 className="sr-only">{tab === "cast" ? "Cast" : "Crew"}</h2>
      <DetailSwap className="flex flex-col gap-3" cue="cast" id={tab}>
        <ul className={CAST.stack} style={STACK}>
          {featured.map((person, index) => (
            <CastCard
              index={index}
              key={person.id}
              knownFor={knownFor}
              person={person}
              tab={tab}
            />
          ))}
        </ul>

        {compact.length > 0 || more > 0 ? (
          <div className={CAST.foot}>
            <CreditRoll
              compact={compact}
              first={featured.length}
              more={more}
              onMore={() => open(tab)}
            />
          </div>
        ) : null}
      </DetailSwap>
      <PeopleDialog people={roll} onClose={() => setRoll(null)} />
    </DetailSection>
  );
}
