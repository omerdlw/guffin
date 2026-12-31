import type { JSX } from "react";
import {
  SpotlightPanel,
  type SpotlightPanelProps,
} from "@omerdlw/core/spotlight";
import { defineSurface } from "@/design/dock/define";
import { SurfaceStage } from "@/design/dock/surface";
import { FollowSheet } from "@/design/primitives/highlight";
import { Steady } from "./steady";
import { SPOTLIGHT } from "@guffin/shared/features/spotlight/model";

const SHEET = (
  <FollowSheet className="rounded-ui-sm bg-ui-control-hover data-[kind=chip]:rounded-ui-sm data-[kind=chip]:bg-ui-control-active data-[kind=day]:rounded-ui-sm data-[kind=day]:ring-1 data-[kind=day]:ring-ui-border-strong data-[kind=day]:ring-inset" />
);

function SpotlightSurface({ close }: SpotlightPanelProps): JSX.Element {
  return (
    <SurfaceStage>
      <Steady>
        <SpotlightPanel close={close} sheet={SHEET} />
      </Steady>
    </SurfaceStage>
  );
}

export const spotlightSurface = defineSurface({
  component: SpotlightSurface,
  icon: SPOTLIGHT.icon,
  id: SPOTLIGHT.id,
  title: SPOTLIGHT.label,
  width: 560,
});
