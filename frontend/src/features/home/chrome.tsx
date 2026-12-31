import { useDockActions, useDockRegistration } from "@omerdlw/core/dock";
import { usePreferences } from "@omerdlw/core/preferences";
import { Segmented } from "@omerdlw/ui-sdk";
import {
  homeModePreference,
  type HomeMode,
} from "@guffin/shared/features/home/model";
import { DISCOVER_HREF } from "@guffin/shared/lib/site";
import { DockAction } from "@/design/dock/surface";
import { useAhead } from "@/lib/router";
import { segment } from "@/design/primitives/segment";

const MODES = [
  { icon: "solar:clapperboard-play-bold", key: "movies", label: "Movies" },
  { icon: "solar:tv-bold", key: "series", label: "Series" },
] as const satisfies readonly { icon: string; key: HomeMode; label: string }[];

const DOCK_ICON = "solar:clapperboard-play-bold";

const BLURB: Record<HomeMode, string> = {
  movies: "Films in theatres, trailers and what members love",
  series: "New episodes, returning shows and what to binge",
};

export function useHomeCard(mode: HomeMode) {
  const { navigate } = useDockActions();
  const [aimed, aim] = useAhead(mode);
  const [, saveMode] = usePreferences(homeModePreference);

  return {
    action: (
      <DockAction>
        <Segmented
          aria-label="Movies or series"
          items={MODES.map(segment)}
          onChange={(next: HomeMode) => {
            aim(next);
            saveMode(next);
            void navigate(`${DISCOVER_HREF}?m=${next}`);
          }}
          value={aimed}
          width="full"
        />
      </DockAction>
    ),
    description: BLURB[mode],
    icon: DOCK_ICON,
    path: DISCOVER_HREF,
    title: mode === "series" ? "Series" : "Movies",
  };
}

export function HomeDock({ mode }: { mode: HomeMode }): null {
  useDockRegistration(useHomeCard(mode));
  return null;
}
