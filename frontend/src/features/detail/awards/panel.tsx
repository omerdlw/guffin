import { type JSX, useEffect } from "react";
import { useStore } from "@omerdlw/core/hooks";
import { createStore } from "@omerdlw/core/utils";
import { Button } from "@omerdlw/ui-sdk";
import { SURFACE_TITLE } from "@/design/dock/surface";
import { Icon } from "@/design/primitives/icon";
import { SidePanel } from "@/design/primitives/side-panel";
import { Presence } from "@/motion";
import { compact } from "@guffin/shared/lib/array";
import { pluralize } from "@guffin/shared/lib/format";
import type { Awards } from "@guffin/shared/lib/tmdb";
import { AwardsView } from "./view";
import { tipProps } from "@/design/primitives/tip";

const CLOSED = { open: false };

const panelStore = createStore(CLOSED, { server: CLOSED });

function closeAwardsPanel(): void {
  panelStore.publish(CLOSED);
}

export function toggleAwardsPanel(): void {
  panelStore.publish((current) => ({ open: !current.open }));
}

export const useAwardsPanelOpen = (): boolean => useStore(panelStore).open;

export function AwardsPanelHost({
  awards,
  pageKey,
  showRecipients = false,
}: {
  awards: Awards;
  pageKey: string;
  showRecipients?: boolean;
}): JSX.Element {
  const open = useAwardsPanelOpen();
  useEffect(() => closeAwardsPanel, [pageKey]);
  const { nominations, wins } = awards;

  return (
    <Presence>
      {open ? (
        <SidePanel label="Awards" onClose={closeAwardsPanel}>
          <header className="flex items-start gap-3 border-b border-ui-border p-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className={SURFACE_TITLE}>Awards</h2>
              <p className="text-ui-sm text-ui-foreground-muted tabular-nums">
                {compact([
                  wins > 0 && pluralize(wins, "win"),
                  pluralize(wins + nominations, "nomination"),
                ]).join(" · ")}
              </p>
            </div>
            <Button
              {...tipProps("Close", { kind: "control" })}
              aria-label="Close awards"
              className="text-ui-foreground-muted"
              icon
              intent="ghost"
              size="sm"
              onClick={closeAwardsPanel}
            >
              <Icon icon="solar:close-bold" size={14} />
            </Button>
          </header>
          <AwardsView awards={awards} showRecipients={showRecipients} />
        </SidePanel>
      ) : null}
    </Presence>
  );
}
