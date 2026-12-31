import type { CSSProperties, JSX } from "react";
import { Image } from "@omerdlw/ui-sdk";
import { PERSON_HERO } from "@/design/tokens";
import { Icon } from "@/design/primitives/icon";
import { Part } from "@/motion/choreography/stage";
import { cursorProps } from "@/motion/cursor/props";
import { type PersonDetails, tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { PERSON_FALLBACK_ICON } from "./chrome";
import { nameSpan, partName } from "@guffin/shared/features/person/headline";
import { PersonPart } from "./theme";

function Portrait({
  person,
}: {
  person: Pick<PersonDetails, "name" | "profilePath">;
}) {
  return (
    <div
      className="person-portrait"
      {...cursorProps({ mode: "card", label: "" })}
    >
      <Part
        className="absolute inset-0 overflow-hidden rounded-[inherit]"
        name="portrait"
      >
        <div className="absolute inset-0">
          <Image
            alt={person.name}
            className="size-full"
            fallback={
              <div className="center h-full w-full bg-ui-background bg-linear-to-t from-ui-control to-ui-control text-ui-foreground-muted/60">
                <Icon icon={PERSON_FALLBACK_ICON} size={40} />
              </div>
            }
            fetchPriority="high"
            priority
            radius="none"
            sizes="(min-width: 1024px) 256px, 176px"
            src={tmdbImageUrl("profile", person.profilePath, "h632")}
          />
        </div>
      </Part>
    </div>
  );
}

export function PersonCover({
  person,
}: {
  person: Pick<PersonDetails, "name" | "profilePath">;
}): JSX.Element {
  const sides = partName(person.name);
  const spans = (sides ?? [person.name]).map(nameSpan);
  const widths = {
    "--span": Math.max(...spans).toFixed(3),
    "--whole": spans.reduce((sum, span) => sum + span, 0).toFixed(3),
  };

  return (
    <header className={PERSON_HERO.head} data-hero="">
      <div
        className="person-marquee"
        data-parted={sides ? "" : undefined}
        style={widths as CSSProperties}
      >
        <Portrait person={person} />
        <div className="person-title">
          <PersonPart as="h1" className="person-name" name="name">
            {sides ? (
              <>
                <span>{sides[0]}</span> <span>{sides[1]}</span>
              </>
            ) : (
              <span>{person.name}</span>
            )}
          </PersonPart>
        </div>
      </div>
    </header>
  );
}
