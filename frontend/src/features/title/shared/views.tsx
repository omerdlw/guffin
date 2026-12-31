import { type JSX, use } from "react";
import { Button } from "@omerdlw/ui-sdk";
import { reviewsHref, seasonHref } from "@guffin/shared/lib/site";
import type { Awards } from "@guffin/shared/lib/tmdb";
import { hasAwards } from "@/features/detail/awards/model";
import {
  AwardsPanelHost,
  toggleAwardsPanel,
  useAwardsPanelOpen,
} from "@/features/detail/awards/panel";
import { ActionIcon } from "@/design/dock/action";
import { useDockLinkClick } from "@/design/dock/link";
import { COLLECTION_ICONS } from "@/features/detail/page.model";
import { tipProps } from "@/design/primitives/tip";

export function AwardsAction({
  awards,
  pageKey,
}: {
  awards: Promise<Awards | null>;
  pageKey: string;
}): JSX.Element | null {
  const resolved = use(awards);
  const open = useAwardsPanelOpen();
  if (!hasAwards(resolved)) return null;

  return (
    <>
      <Button
        {...tipProps("Awards", { kind: "control" })}
        aria-label="Awards"
        aria-pressed={open}
        icon
        intent={open ? "primary" : "neutral"}
        onClick={toggleAwardsPanel}
        size="lg"
      >
        <ActionIcon
          icon={open ? COLLECTION_ICONS.awards.on : COLLECTION_ICONS.awards.off}
        />
      </Button>
      <AwardsPanelHost awards={resolved} pageKey={pageKey} showRecipients />
    </>
  );
}

function BoardAction({
  href,
  icon,
  label,
}: {
  href: string;
  icon: string;
  label: string;
}): JSX.Element {
  const onClick = useDockLinkClick(href);
  return (
    <Button
      {...tipProps(label, { kind: "control" })}
      aria-label={label}
      href={href}
      icon
      onClick={onClick}
      size="lg"
    >
      <ActionIcon icon={icon} />
    </Button>
  );
}

export function ReviewsAction({
  id,
  media,
}: {
  id: number;
  media: "movie" | "series";
}): JSX.Element {
  return (
    <BoardAction
      href={reviewsHref(media, id)}
      icon={COLLECTION_ICONS.reviews.off}
      label="Reviews"
    />
  );
}

export function SeasonsAction({
  id,
  season,
}: {
  id: number;
  season: number;
}): JSX.Element {
  return (
    <BoardAction
      href={seasonHref(id, season)}
      icon={COLLECTION_ICONS.seasons.off}
      label="Seasons"
    />
  );
}
