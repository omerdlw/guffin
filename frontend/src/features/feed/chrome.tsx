import type { JSX } from "react";
import {
  useDockActionClass,
  useDockActions,
  useDockRegistration,
} from "@omerdlw/core/dock";
import { useDeparture } from "@omerdlw/core/navigation";
import { usePreferences } from "@omerdlw/core/preferences";
import { homeModePreference, modeOf } from "@guffin/shared/features/home/model";
import {
  FEED_TABS,
  type FeedTab,
  feedTabPreference,
  readFeedTab,
} from "@guffin/shared/features/posts/model";
import { DISCOVER_HREF } from "@guffin/shared/lib/site";
import { ActionIcon, ActionLabel } from "@/design/dock/action";
import { DockAction } from "@/design/dock/surface";
import { cn } from "@/design/tokens";
import { useAuth } from "@/features/auth/provider";
import { useHomeCard } from "@/features/home/chrome";
import { useAhead } from "@/lib/router";
import { homeRedirect } from "./address";

const TABS = Object.keys(FEED_TABS) as FeedTab[];

export function useFeedTab(tab: FeedTab) {
  const { navigate } = useDockActions();
  const [aimed, aim] = useAhead(tab);
  const [, saveTab] = usePreferences(feedTabPreference);
  const choose = (next: FeedTab) => {
    aim(next);
    saveTab(next);
    window.scrollTo({ behavior: "instant", top: 0 });
    void navigate(`/?tab=${next}`);
  };
  return { aimed, choose };
}

export function FeedTabs({ tab }: { tab: FeedTab }): JSX.Element {
  const { aimed, choose } = useFeedTab(tab);
  const { isAuthenticated } = useAuth();
  const shown = isAuthenticated ? TABS : TABS.filter((key) => key === tab);
  return (
    <nav aria-label="Whose posts" className="flex border-b border-ui-border">
      {shown.map((key) => (
        <button
          aria-current={key === aimed ? "page" : undefined}
          className={cn(
            "center relative h-14 flex-1 cursor-pointer text-ui-md font-semibold hover:bg-ui-control",
            key === aimed ? "text-ui-foreground" : "text-ui-foreground-muted",
          )}
          key={key}
          onClick={() => choose(key)}
          type="button"
        >
          {FEED_TABS[key].label}
          {key === aimed ? (
            <span
              aria-hidden="true"
              className="absolute bottom-0 h-1 w-14 rounded-full bg-ui-primary"
            />
          ) : null}
        </button>
      ))}
    </nav>
  );
}

function DiscoverAction(): JSX.Element {
  const actionClass = useDockActionClass();
  const { navigate } = useDockActions();
  return (
    <DockAction>
      <button
        className={actionClass({ className: "w-full" })}
        onClick={() => void navigate(DISCOVER_HREF)}
        type="button"
      >
        <ActionIcon icon="solar:compass-linear" />
        <ActionLabel>Discover films and series</ActionLabel>
      </button>
    </DockAction>
  );
}

const feedCard = (tab: FeedTab) => ({
  action: <DiscoverAction />,
  description:
    tab === "following"
      ? "What the people you follow say"
      : "Picked for you from all of Guffin",
  icon: "solar:home-2-bold",
  path: "/",
  title: "Home",
});

export function FeedDock({ tab }: { tab: FeedTab }): null {
  useDockRegistration(feedCard(tab));
  return null;
}

export function FrontDockAhead(): null {
  const href = useDeparture()?.href;
  const [keptMode] = usePreferences(homeModePreference);
  const [keptTab] = usePreferences(feedTabPreference);

  const asked = href ? new URL(href, "http://site") : null;
  const moved = asked && homeRedirect(asked);
  const url = moved ? new URL(moved, "http://site") : asked;
  const isDiscover = url?.pathname === DISCOVER_HREF;
  const home = useHomeCard(modeOf(url?.searchParams.get("m")) ?? keptMode);
  const feed = feedCard(readFeedTab(url?.searchParams.get("tab")) ?? keptTab);
  useDockRegistration(isDiscover ? home : url?.pathname === "/" ? feed : null);
  return null;
}
