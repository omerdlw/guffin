import { Fragment, type ReactNode } from "react";
import { Image } from "@omerdlw/ui-sdk";
import { cn, LABEL } from "@/design/tokens";
import {
  type AwardRecipient,
  tmdbImageSrcSet,
  tmdbImageUrl,
} from "@guffin/shared/lib/tmdb";
import { pluralize } from "@guffin/shared/lib/format";
import { movieHref, personHref } from "@guffin/shared/lib/site";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { tipProps } from "@/design/primitives/tip";
import { cursorProps } from "@/motion/cursor/props";

const LABEL_CLASS = LABEL;

const MAX_RECIPIENTS = 4;

export function Joined({ parts }: { parts: ReactNode[] }) {
  return parts.map((part, index) => (
    <Fragment key={index}>
      {index > 0 ? " · " : null}
      {part}
    </Fragment>
  ));
}

export function Recipients({ recipients }: { recipients: AwardRecipient[] }) {
  const names = recipients.slice(0, MAX_RECIPIENTS);
  const more = recipients.length - names.length;
  return (
    <>
      {names.map((recipient, index) => (
        <Fragment key={recipient.id}>
          {index > 0 ? ", " : null}
          <InlineLink
            href={personHref(recipient.id)}
            tip={tipProps(recipient.name, {
              image: tmdbImageUrl("profile", recipient.profilePath, "h632"),
              side: "bottom",
            })}
          >
            {recipient.name}
          </InlineLink>
        </Fragment>
      ))}
      {more > 0 ? ` +${more}` : null}
    </>
  );
}

export function Tally({
  nominations,
  wins,
}: {
  nominations: number;
  wins: number;
}) {
  const parts: ReactNode[] = [];
  if (wins > 0)
    parts.push(
      <span className="font-semibold text-ui-primary">
        {pluralize(wins, "win")}
      </span>,
    );
  if (nominations > 0) parts.push(pluralize(nominations, "nomination"));
  return (
    <span className="text-ui-sm text-ui-foreground-muted tabular-nums">
      <Joined parts={parts} />
    </span>
  );
}

function InlineLink({
  children,
  href,
  tip,
}: {
  children: ReactNode;
  href: string;
  tip?: ReturnType<typeof tipProps>;
}) {
  return (
    <DockLink href={href} variant="reveal" {...tip}>
      {children}
    </DockLink>
  );
}

export function ProjectName({ id, name }: { id: number | null; name: string }) {
  return id ? (
    <InlineLink href={movieHref(id)}>{name}</InlineLink>
  ) : (
    <>{name}</>
  );
}

export function PosterLink({
  className,
  id,
  path,
}: {
  className?: string;
  id: number | null;
  path: string;
}) {
  const thumb = (
    <PosterThumb className={cn("w-10", className)} posterPath={path} sharp />
  );
  if (!id) return thumb;
  return (
    <DockLink
      aria-hidden="true"
      className="pointer-events-auto shrink-0"
      {...cursorProps({ mode: "card" })}
      data-kind="media"
      href={movieHref(id)}
      tabIndex={-1}
    >
      {thumb}
    </DockLink>
  );
}

export function Status({ won }: { won: boolean }) {
  if (!won) return null;
  return (
    <span
      className={cn(
        LABEL_CLASS,
        "flex h-5 shrink-0 items-center gap-1 text-ui-primary",
      )}
    >
      <Icon icon="solar:cup-bold" size={12} />
      Won
    </span>
  );
}

const SHARP_THUMB_WIDTHS = ["w92", "w154", "w185", "w342"] as const;

function PosterThumb({
  className,
  posterPath,
  sharp = false,
}: {
  className: string;
  posterPath: string | null;
  sharp?: boolean;
}) {
  return (
    <div
      className={`relative aspect-2/3 shrink-0 overflow-hidden bg-ui-control ring-1 ring-ui-border ring-inset ${className}`}
      {...cursorProps({ frame: true })}
      data-slot="frame"
    >
      <Image
        alt=""
        fallback={
          <div className="center h-full w-full text-ui-foreground-muted/60">
            <Icon icon="solar:clapperboard-play-bold" size={16} />
          </div>
        }
        sizes="80px"
        src={tmdbImageUrl("poster", posterPath, sharp ? "w342" : "w92")}
        srcSet={
          sharp
            ? (tmdbImageSrcSet("poster", posterPath, SHARP_THUMB_WIDTHS) ??
              undefined)
            : undefined
        }
        radius="none"
      />
    </div>
  );
}
