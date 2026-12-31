import {
  type JSX,
  type ReactNode,
  Suspense,
  use,
  useId,
  useState,
} from "react";
import { Button } from "@omerdlw/ui-sdk";
import { cn, MOVIE_HERO, PROSE_CLASS } from "@/design/tokens";
import { Icon } from "@/design/primitives/icon";
import { Read } from "@/motion/effects/read";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import { ExternalLink } from "@/design/primitives/link";
import { tipProps } from "@/design/primitives/tip";
import { hasAwards } from "@/features/detail/awards/model";
import type { Awards } from "@guffin/shared/lib/tmdb";
import { pluralize } from "@guffin/shared/lib/format";
import type {
  LifeFacts,
  SocialLink,
} from "@guffin/shared/features/person/model";
import type { openingOf } from "./page.model";
import { PersonPart, PersonSection } from "./theme";

const MOST_ALIASES = 3;

function Credit({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  label: string;
}): JSX.Element {
  return (
    <PersonPart className={cn(MOVIE_HERO.credit, className)} name="fact">
      <dt className={MOVIE_HERO.creditLabel}>{label}</dt>
      <dd className={cn(MOVIE_HERO.creditValue, "text-balance")}>{children}</dd>
    </PersonPart>
  );
}

function AwardsCredit({
  awards,
}: {
  awards: Promise<Awards | null>;
}): JSX.Element | null {
  const resolved = use(awards);
  if (!hasAwards(resolved)) return null;
  const { nominations, wins } = resolved;
  return (
    <Credit label="Awards">
      {wins > 0 ? <span>{pluralize(wins, "win")}</span> : null}
      <span className={wins > 0 ? "text-ui-foreground-muted" : undefined}>
        {pluralize(wins + nominations, "nomination")}
      </span>
    </Credit>
  );
}

function ProfileLink({ link, name }: { link: SocialLink; name: string }) {
  const highlight = useHighlight(link.key);

  return (
    <li className="relative isolate">
      <ExternalLink
        {...tipProps(link.label, { kind: "control" })}
        aria-label={`${name} on ${link.label}`}
        className="hit center relative z-10 size-ui-sm rounded-ui-sm text-ui-foreground-muted hover:text-ui-foreground"
        href={link.url}
        referrerPolicy="no-referrer"
        {...highlight.props}
      >
        <span className="center" data-slot="icon">
          <Icon icon={link.icon} size={20} />
        </span>
      </ExternalLink>
    </li>
  );
}

function Profiles({
  links,
  name,
}: {
  links: readonly SocialLink[];
  name: string;
}) {
  return (
    <Credit className="items-center" label="Profiles">
      <HighlightGroup sheet="rounded-ui-sm bg-ui-control-hover">
        <ul className="-my-1.5 -mr-1.5 flex flex-wrap items-center justify-end gap-1">
          {links.map((link) => (
            <ProfileLink key={link.key} link={link} name={name} />
          ))}
        </ul>
      </HighlightGroup>
    </Credit>
  );
}

export function PersonLead({
  aliases,
  awards,
  biography,
  career,
  life,
  links,
  name,
}: {
  aliases: readonly string[];
  awards: Promise<Awards | null>;
  biography: ReturnType<typeof openingOf>;
  career: string | null;
  life: LifeFacts;
  links: readonly SocialLink[];
  name: string;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const rest = useId();
  const { born, died, place } = life;
  const names = aliases.slice(0, MOST_ALIASES);

  return (
    <PersonSection
      className={cn(
        "grid w-full gap-x-20 gap-y-12",
        biography && MOVIE_HERO.leadSplit,
      )}
      cue="biography"
    >
      <h2 className="sr-only">Biography</h2>
      {biography ? (
        <div className="flex min-w-0 flex-col items-start gap-8">
          <PersonPart
            as="p"
            className={cn(MOVIE_HERO.synopsis, "max-w-measure")}
            name="prose"
          >
            <Read text={biography.lead} />
          </PersonPart>
          {biography.rest.length > 0 ? (
            <>
              <div
                className={cn(PROSE_CLASS, "space-y-5")}
                hidden={!open}
                id={rest}
              >
                {biography.rest.map((paragraph) => (
                  <p className="text-ui-foreground-muted" key={paragraph}>
                    {paragraph}
                  </p>
                ))}
              </div>
              <Button
                aria-controls={rest}
                aria-expanded={open}
                onClick={() => setOpen(!open)}
              >
                {open ? "Show less" : "Read the whole story"}
                <Icon
                  className={open ? "rotate-180" : undefined}
                  icon="solar:alt-arrow-down-linear"
                  size={16}
                />
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
      <dl className={MOVIE_HERO.credits}>
        {born ? <Credit label="Born">{born}</Credit> : null}
        {died ? <Credit label="Died">{died}</Credit> : null}
        {place ? <Credit label="From">{place}</Credit> : null}
        {career ? <Credit label="Career">{career}</Credit> : null}
        <Suspense fallback={null}>
          <AwardsCredit awards={awards} />
        </Suspense>
        {names.length > 0 ? (
          <Credit label="Also known as">
            {names.map((alias) => (
              <span key={alias}>{alias}</span>
            ))}
          </Credit>
        ) : null}
        {links.length > 0 ? <Profiles links={links} name={name} /> : null}
      </dl>
    </PersonSection>
  );
}
