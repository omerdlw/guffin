import type { ReactNode } from "react";
import { Avatar } from "@omerdlw/ui-sdk";
import { cn, RADIUS } from "@/design/tokens";
import { departmentRole } from "@guffin/shared/features/person/model";
import { RatingStars } from "@/features/reviews/rating";
import { tmdbImageSrcSet, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { pluralize } from "@guffin/shared/lib/format";
import {
  accountHref,
  listHref,
  movieHref,
  personHref,
  reviewHref,
  seriesHref,
} from "@guffin/shared/lib/site";
import {
  folded,
  type ListSearchHit,
  type ReviewSearchHit,
  type SearchResults,
  type UserSearchHit,
} from "@guffin/shared/features/search/model";
import {
  countLabel,
  SERIES_FALLBACK_ICON,
} from "@guffin/shared/features/series/model";
import { DockLink } from "@/design/dock/link";
import { FollowSheet } from "@/design/primitives/highlight";
import { Icon } from "@/design/primitives/icon";
import { MediaCard } from "@/design/primitives/media-card";

interface PersonResultRowProps {
  person: {
    department: string | null;
    id: number;
    knownFor?: readonly string[];
    name: string;
    profilePath: string | null;
  };
  onNavigated?: () => void;
  query?: string;
}

const RESULT_THUMB_WIDTHS = ["w185"] as const;

const HIGHLIGHT_HALO = 3;

function locateMatch(text: string, query: string): [number, number] | null {
  const needle = folded(query).value.trim();
  if (!needle) return null;
  const { origin, value } = folded(text);

  const atWord = ` ${value}`.indexOf(` ${needle}`);
  const at = atWord >= 0 ? atWord : value.indexOf(needle);
  if (at < 0) return null;

  const last = origin[at + needle.length - 1];
  const end = last + String.fromCodePoint(text.codePointAt(last) ?? 0).length;
  return [origin[at], end];
}

function Dot() {
  return <span aria-hidden="true">·</span>;
}

function ResultRow({
  href,
  label,
  meta,
  onNavigated,
  thumb,
  title,
}: {
  href: string;
  label: string;
  meta: ReactNode;
  onNavigated?: () => void;
  thumb: ReactNode;
  title: ReactNode;
}) {
  return (
    <DockLink
      aria-label={label}
      className="group relative z-10 flex h-16 items-center gap-3 rounded-ui-md p-2 pr-4 outline-none"
      href={href}
      onNavigated={onNavigated}
    >
      <span
        className="center w-8 shrink-0 in-data-active:scale-108"
        data-slot="thumb"
      >
        {thumb}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-ui-md font-semibold text-ui-foreground">
          {title}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-ui-sm text-ui-foreground-muted in-data-active:text-ui-foreground-muted">
          {meta}
        </span>
      </span>
    </DockLink>
  );
}

function ResultThumb({
  fallbackIcon,
  kind,
  path,
}: {
  fallbackIcon: string;
  kind: "poster" | "profile";
  path: string | null;
}) {
  return (
    <MediaCard
      fallbackIcon={fallbackIcon}
      fallbackIconSize={16}
      image={{
        sizes: "32px",
        src: tmdbImageUrl(kind, path, "w185"),
        srcSet: tmdbImageSrcSet(kind, path, RESULT_THUMB_WIDTHS) ?? undefined,
      }}
      radius={RADIUS.tile}
    />
  );
}

function Highlight({
  query,
  text,
}: {
  query?: string;
  text: string;
}): ReactNode {
  const range = query ? locateMatch(text, query) : null;
  if (!range) return text;
  const [start, end] = range;
  return (
    <>
      <span className="text-ui-foreground-muted">{text.slice(0, start)}</span>
      <mark className="bg-transparent text-inherit">
        {text.slice(start, end)}
      </mark>
      <span className="text-ui-foreground-muted">{text.slice(end)}</span>
    </>
  );
}

type TitleKind = "movies" | "series";

type TitleHit = SearchResults[TitleKind][number];

const TITLE_KINDS = {
  movies: {
    href: movieHref,
    icon: "solar:clapperboard-play-bold",
    label: "Movie",
  },
  series: { href: seriesHref, icon: SERIES_FALLBACK_ICON, label: "Series" },
} as const;

export const LEAD_HEIGHT = "h-34.5";

const LEAD_CROP = "[&_img]:object-[50%_20%]";

const LEAD_WIDTHS = ["w780", "w1280"] as const;

const dated = ({ title, year }: TitleHit) =>
  year ? `${title} (${year})` : title;

export function LeadResult({
  kind,
  onNavigated,
  title,
}: {
  kind: TitleKind;
  onNavigated?: () => void;
  title: TitleHit;
}) {
  const { href, icon, label } = TITLE_KINDS[kind];

  return (
    <MediaCard
      aspect="free"
      fallbackIcon={icon}
      frameClassName={cn(LEAD_HEIGHT, LEAD_CROP)}
      href={href(title.id)}
      image={{
        priority: true,
        sizes: "(min-width: 640px) 500px, 100vw",
        src: tmdbImageUrl("backdrop", title.backdropPath, "w780"),
        srcSet:
          tmdbImageSrcSet("backdrop", title.backdropPath, LEAD_WIDTHS) ??
          undefined,
      }}
      label={`${dated(title)}, ${label}`}
      onNavigated={onNavigated}
      overlay={
        <span className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-t from-ui-background/90 via-ui-background/55 to-transparent px-4 pt-12 pb-3 text-left">
          <span className="truncate text-title text-ui-foreground">
            {title.title}
          </span>
          <span className="truncate text-ui-sm text-ui-foreground/75">
            {[label, title.year, title.originalTitle]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      }
    />
  );
}

export function TitleResultRow({
  kind,
  onNavigated,
  query,
  title,
}: {
  kind: TitleKind;
  onNavigated?: () => void;
  query?: string;
  title: TitleHit;
}) {
  const { href, icon, label } = TITLE_KINDS[kind];
  const seasons = "seasons" in title ? title.seasons : null;
  const fact =
    title.originalTitle ?? (seasons ? countLabel(seasons, "season") : null);

  return (
    <ResultRow
      href={href(title.id)}
      label={`${dated(title)}, ${label}`}
      meta={
        <span className="truncate">
          {[label, title.year, fact].filter(Boolean).join(" · ")}
        </span>
      }
      onNavigated={onNavigated}
      thumb={
        <ResultThumb
          fallbackIcon={icon}
          kind="poster"
          path={title.posterPath}
        />
      }
      title={<Highlight query={query} text={title.title} />}
    />
  );
}

function Kind({ children }: { children: string }) {
  return (
    <>
      <span className="shrink-0">{children}</span>
      <Dot />
    </>
  );
}

export function ListResultRow({
  list,
  onNavigated,
  query,
}: {
  list: ListSearchHit;
  onNavigated?: () => void;
  query?: string;
}) {
  const films = pluralize(list.itemsCount, "film");

  return (
    <ResultRow
      href={listHref(list.owner.username, list.slug)}
      label={`${list.title}, a list by ${list.owner.displayName}`}
      meta={
        <>
          <span className="shrink-0">List</span>
          <Dot />
          <span className="shrink-0">{films}</span>
          <Dot />
          <span className="truncate">@{list.owner.username}</span>
        </>
      }
      onNavigated={onNavigated}
      thumb={
        <ResultThumb
          fallbackIcon="solar:list-bold"
          kind="poster"
          path={list.posterPath}
        />
      }
      title={<Highlight query={query} text={list.title} />}
    />
  );
}

export function PersonResultRow({
  onNavigated,
  person,
  query,
}: PersonResultRowProps) {
  const role = departmentRole(person.department) ?? "Person";
  const knownFor = person.knownFor?.join(", ");

  return (
    <ResultRow
      href={personHref(person.id)}
      label={`${person.name}, ${role}`}
      meta={
        <>
          <span className="shrink-0">{role}</span>
          {knownFor ? (
            <>
              <Dot />
              <span className="truncate">{knownFor}</span>
            </>
          ) : null}
        </>
      }
      onNavigated={onNavigated}
      thumb={
        <ResultThumb
          fallbackIcon="solar:user-bold"
          kind="profile"
          path={person.profilePath}
        />
      }
      title={<Highlight query={query} text={person.name} />}
    />
  );
}

export function ReviewResultRow({
  mixed = false,
  onNavigated,
  query,
  review,
}: {
  mixed?: boolean;
  onNavigated?: () => void;
  query?: string;
  review: ReviewSearchHit;
}) {
  const title = review.year ? `${review.title} (${review.year})` : review.title;

  return (
    <ResultRow
      href={reviewHref(review.media, review.tmdbId, review.author.username)}
      label={`${review.author.displayName}'s review of ${title}`}
      meta={
        <>
          {mixed ? <Kind>Review</Kind> : null}
          {review.rating !== null ? (
            <RatingStars
              className="shrink-0"
              rating={review.rating}
              size={10}
            />
          ) : null}
          <span className="shrink-0">@{review.author.username}</span>
          <Dot />
          <span className="truncate">
            {review.isSpoiler ? (
              "Contains spoilers"
            ) : (
              <Highlight query={query} text={review.excerpt} />
            )}
          </span>
        </>
      }
      onNavigated={onNavigated}
      thumb={
        <ResultThumb
          fallbackIcon="solar:chat-round-bold"
          kind="poster"
          path={review.posterPath}
        />
      }
      title={
        <>
          <Highlight query={query} text={review.title} />
          {review.year ? (
            <span className="font-medium text-ui-foreground-muted">
              {" "}
              {review.year}
            </span>
          ) : null}
        </>
      }
    />
  );
}

export function UserResultRow({
  mixed = false,
  onNavigated,
  query,
  user,
}: {
  mixed?: boolean;
  onNavigated?: () => void;
  query?: string;
  user: UserSearchHit;
}) {
  const followers = pluralize(user.followersCount, "follower");

  return (
    <ResultRow
      href={accountHref(user.username)}
      label={`${user.displayName}, @${user.username}`}
      meta={
        <>
          {mixed ? <Kind>User</Kind> : null}
          <span className="truncate">
            @<Highlight query={query} text={user.username} />
          </span>
          <Dot />
          <span className="shrink-0">{followers}</span>
          {user.isPrivate ? (
            <Icon aria-label="Private" icon="solar:lock-bold" size={12} />
          ) : null}
        </>
      }
      onNavigated={onNavigated}
      thumb={<Avatar name={user.displayName} src={user.avatarUrl} size="sm" />}
      title={<Highlight query={query} text={user.displayName} />}
    />
  );
}

const sheetHalo = (target: HTMLElement) =>
  target.dataset.kind === "tile" ? HIGHLIGHT_HALO : 0;

export function ResultSheet() {
  return (
    <FollowSheet
      className="rounded-ui-md data-[kind=tile]:rounded-ui-lg data-[kind=tile]:bg-ui-primary/15 data-[kind=tile]:ring-1 data-[kind=tile]:ring-ui-primary/50 data-[kind=tile]:ring-inset"
      halo={sheetHalo}
      selector="[data-active]"
    />
  );
}
