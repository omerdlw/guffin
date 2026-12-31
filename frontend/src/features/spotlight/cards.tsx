import type { JSX, ReactNode } from "react";
import type { SentenceValue } from "@omerdlw/core/spotlight";
import { Image } from "@omerdlw/ui-sdk";
import { DockLink } from "@/design/dock/link";
import {
  SURFACE_META,
  SURFACE_POSTER,
  SURFACE_SCROLL,
  SURFACE_TEXT,
  SURFACE_TITLE,
} from "@/design/dock/surface";
import { Icon } from "@/design/primitives/icon";
import { cn } from "@/design/tokens";
import { formatDay } from "@guffin/shared/lib/format";
import { personHref, titleHref } from "@guffin/shared/lib/site";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { countTitles, LIST_KINDS } from "@guffin/shared/features/lists/model";
import { RatingStars } from "@/features/reviews/rating";
import type {
  SpotlightPart,
  SpotlightPerson,
  SpotlightResult,
} from "@guffin/shared/features/spotlight/model";

type Saved = Extract<SpotlightResult, { type: "saved" }>;

const ROW = "flex w-full min-w-0 items-center gap-3 rounded-ui-xs";

const MOST_PICTURES = 5;

const IMPLIED: Record<SpotlightPart, string> = {
  diary: "Also added to your diary",
  like: "Also liked",
  rating: "Also rated",
  watched: "Also marked as watched",
  watchlist: "Taken off your watchlist",
};

function Poster({ icon, src }: { icon: string; src?: string | null }) {
  return (
    <span className={cn(SURFACE_POSTER, "center rounded-ui-xs bg-ui-control")}>
      {src ? (
        <Image alt="" src={src} className="size-full" radius="none" />
      ) : (
        <Icon className="text-ui-foreground-muted/60" icon={icon} size={18} />
      )}
    </span>
  );
}

function CardRow({
  children,
  href,
}: {
  children: ReactNode;
  href: string | null;
}) {
  return href ? (
    <DockLink className={ROW} href={href}>
      {children}
    </DockLink>
  ) : (
    <div className={ROW}>{children}</div>
  );
}

function TitleRow({
  children,
  href,
  title,
}: {
  children: ReactNode;
  href: string | null;
  title: SentenceValue;
}) {
  return (
    <CardRow href={href}>
      <Poster
        icon={title.icon ?? LIST_KINDS.movie.fallbackIcon}
        src={title.picture}
      />
      <span className={SURFACE_TEXT}>{children}</span>
    </CardRow>
  );
}

function SavedCard({ result }: { result: Saved }) {
  const { change, changed, implied, target, title } = result;
  const facts: ReactNode[] = [
    change.season === undefined ? null : `Through Season ${change.season}`,
    change.day === undefined ? null : (formatDay(change.day) ?? "No date"),
    change.rating === undefined ? null : (
      <RatingStars key="rating" rating={change.rating} />
    ),
    change.liked ? "Liked" : null,
    change.watchlist ? "On your watchlist" : null,
  ].filter((fact) => fact !== null);
  return (
    <TitleRow href={titleHref(target.kind, target.tmdbId)} title={title}>
      <span className={SURFACE_TITLE}>{title.label}</span>
      <span className="flex flex-wrap items-center gap-x-2 text-ui-sm text-ui-foreground-muted">
        {facts.map((fact, index) => (
          <span className="inline-flex items-center" key={index}>
            {fact}
          </span>
        ))}
      </span>
      {changed.length === 0 ? (
        <span className={SURFACE_META}>It was already like this</span>
      ) : null}
      {implied.map((part) => (
        <span className={SURFACE_META} key={part}>
          {IMPLIED[part]}
        </span>
      ))}
    </TitleRow>
  );
}

function MadeCard({
  result: { count, href, kind, name, pictures },
}: {
  result: Extract<SpotlightResult, { type: "made" }>;
}) {
  const shown = pictures.slice(0, MOST_PICTURES);

  return (
    <CardRow href={href}>
      <span className="flex shrink-0 gap-1">
        {(shown.length > 0 ? shown : [null]).map((src, index) => (
          <Poster icon={LIST_KINDS[kind].fallbackIcon} key={index} src={src} />
        ))}
      </span>
      <span className={SURFACE_TEXT}>
        <span className={SURFACE_TITLE}>{name}</span>
        <span className={SURFACE_META}>{countTitles(count, kind)}</span>
      </span>
    </CardRow>
  );
}

function Person({ person }: { person: SpotlightPerson }) {
  return (
    <li className="shrink-0">
      <DockLink
        className="flex w-20 flex-col gap-1.5 text-ui-sm"
        href={personHref(person.id)}
      >
        <span className="center aspect-2/3 w-full overflow-hidden rounded-ui-sm bg-ui-control">
          {person.profilePath ? (
            <Image
              alt=""
              src={tmdbImageUrl("profile", person.profilePath, "w185")}
              className="size-full"
              radius="none"
            />
          ) : (
            <Icon
              className="text-ui-foreground-muted/60"
              icon="solar:user-bold"
              size={20}
            />
          )}
        </span>
        <span className="line-clamp-2 font-medium text-ui-foreground">
          {person.name}
        </span>
        {person.role ? (
          <span className={SURFACE_META}>{person.role}</span>
        ) : null}
      </DockLink>
    </li>
  );
}

export function SpotlightCard({
  result,
}: {
  result: SpotlightResult;
}): JSX.Element {
  switch (result.type) {
    case "saved":
      return <SavedCard result={result} />;
    case "listed":
      return (
        <TitleRow href={result.href} title={result.title}>
          <span className={SURFACE_TITLE}>{result.name}</span>
          <span className={SURFACE_META}>
            {result.added
              ? `${result.title.label} is in it now`
              : `${result.title.label} was already in it`}
          </span>
        </TitleRow>
      );
    case "made":
      return <MadeCard result={result} />;
    case "cast":
      return result.cast.length > 0 ? (
        <ul className={cn(SURFACE_SCROLL, "flex gap-3 overflow-x-auto pb-1")}>
          {result.cast.map((person) => (
            <Person key={person.id} person={person} />
          ))}
        </ul>
      ) : (
        <p className={SURFACE_META}>No cast is listed yet</p>
      );
  }
}
