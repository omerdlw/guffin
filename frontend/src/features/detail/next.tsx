import { type JSX, type ReactNode, useState } from "react";
import { Segmented } from "@omerdlw/ui-sdk";
import { BLEED_CLASS, cn, CONTAINER_CLASS } from "@/design/tokens";
import { Chapter } from "@/design/primitives/chapter";
import { segment } from "@/design/primitives/segment";
import { DetailSection, DetailSwap } from "./theme";
import "@/motion/effects/edge.css";

export const NEXT_MOST = 12;

export interface NextSet {
  key: string;
  label: string;
  posters: ReactNode;
}

export function WatchNext({
  sets,
  title = "Watch next",
  field = false,
}: {
  sets: readonly NextSet[];
  title?: string;
  field?: boolean;
}): JSX.Element | null {
  const [chosen, setChosen] = useState<string | null>(null);
  const shown = sets.find((set) => set.key === chosen) ?? sets[0];
  if (!shown) return null;

  return (
    <DetailSection className={cn(BLEED_CLASS, "isolate")} cue="row">
      {field ? (
        <div
          aria-hidden="true"
          className="closing-field pointer-events-none absolute inset-x-0 -top-24 -bottom-32 -z-10"
        />
      ) : null}
      <div className={CONTAINER_CLASS}>
        <Chapter
          actions={
            sets.length > 1 ? (
              <Segmented
                aria-label="Choose what to watch next"
                className="edge-fade max-w-full min-w-0"
                items={sets
                  .map(({ key, label }) => ({ key, label }))
                  .map(segment)}
                onChange={setChosen}
                value={shown.key}
              />
            ) : null
          }
          title={title}
        />
        <DetailSwap cue="tiles" id={shown.key}>
          {shown.posters}
        </DetailSwap>
      </div>
    </DetailSection>
  );
}
