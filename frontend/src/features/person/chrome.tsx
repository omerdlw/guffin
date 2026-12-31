import { useCardDeparture } from "@/features/account/ahead";
import { useEffect, useState } from "react";
import { useDockActionClass, useDockTheme } from "@omerdlw/core/dock";
import { type AmbientPalette, useAmbientTheme } from "@omerdlw/core/ambient";
import { usePage } from "@omerdlw/core/kernel";
import { useNavigationPayload } from "@omerdlw/core/navigation";
import {
  type Awards,
  type PersonDetails,
  tmdbImageUrl,
} from "@guffin/shared/lib/tmdb";
import { pluralize } from "@guffin/shared/lib/format";
import {
  countFilms,
  getBackdropPath,
  personSwatch,
} from "@guffin/shared/features/person/credits";
import { dockLine } from "@guffin/shared/features/person/model";
import { useBackdropMenu, useBackdropPath } from "@/features/detail/artwork";
import { useDetailLight } from "@/features/detail/light";
import { hasAwards } from "@/features/detail/awards/model";
import {
  toggleAwardsPanel,
  useAwardsPanelOpen,
} from "@/features/detail/awards/panel";
import { COLLECTION_ICONS } from "@/features/detail/page.model";
import { ActionIcon, ActionLabel } from "@/design/dock/action";
import { DockAction } from "@/design/dock/surface";

export const PERSON_FALLBACK_ICON = "solar:user-bold";

function AwardsDockAction({ awards }: { awards: Awards }) {
  const actionClass = useDockActionClass();
  const { slots } = useDockTheme();
  const open = useAwardsPanelOpen();
  const { nominations, wins } = awards;
  const tally =
    wins > 0 ? pluralize(wins, "win") : pluralize(nominations, "nomination");

  return (
    <DockAction>
      <button
        aria-expanded={open}
        className={actionClass({ className: "w-full" })}
        onClick={toggleAwardsPanel}
        type="button"
      >
        <ActionIcon
          icon={open ? COLLECTION_ICONS.awards.on : COLLECTION_ICONS.awards.off}
        />
        <ActionLabel className={slots.actionLabel}>
          {open ? "Close awards" : `Awards · ${tally}`}
        </ActionLabel>
      </button>
    </DockAction>
  );
}

function useArrived(awards: Promise<Awards | null> | undefined) {
  const [arrived, setArrived] = useState<{
    of: Promise<Awards | null>;
    value: Awards | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void awards?.then((value) => {
      if (!cancelled) setArrived({ of: awards, value });
    });
    return () => {
      cancelled = true;
    };
  }, [awards]);

  return arrived && arrived.of === awards ? arrived.value : null;
}

export function PersonPageChrome({
  awards,
  palette = null,
  person,
}: {
  awards?: Promise<Awards | null>;
  palette?: AmbientPalette | null;
  person: PersonDetails;
}): null {
  const honours = useArrived(awards);
  const defaultBackdrop = getBackdropPath(person);
  const photoPath = person.profilePath;
  const backdropPath = useBackdropPath("person", person.id, defaultBackdrop);
  const photo = tmdbImageUrl("profile", photoPath, "w185");
  const swatch = personSwatch(backdropPath, photoPath);

  useBackdropMenu({
    fallback: defaultBackdrop,
    id: person.id,
    kind: "person",
  });

  const departure = useCardDeparture();

  usePage({
    title: person.name,
    dock: {
      action: hasAwards(honours) ? (
        <AwardsDockAction awards={honours} />
      ) : undefined,
      description: dockLine(person, countFilms(person)) || undefined,
      icon: photo ?? PERSON_FALLBACK_ICON,
      name: `person-${person.id}`,
      targetPath: departure,
    },
  });
  const light = useDetailLight(swatch, palette);
  const { palette: lit } = useAmbientTheme(light);
  useNavigationPayload("palette", lit);

  return null;
}
