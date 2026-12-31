import { type ReactNode, useState } from "react";
import { Segmented } from "@omerdlw/ui-sdk";
import { cn } from "@/design/tokens";
import { DockClear } from "@/design/dock/control";
import type { Awards } from "@guffin/shared/lib/tmdb";
import {
  type AwardGroup,
  type AwardItem,
  countAwardTitles,
  filterAwards,
  flattenAwards,
  groupAwards,
  titleGroups,
} from "./model";
import {
  Joined,
  PosterLink,
  ProjectName,
  Recipients,
  Status,
  Tally,
} from "./parts";
import { Icon } from "@/design/primitives/icon";
import { Toggle } from "@/design/primitives/toggle";
import { segment } from "@/design/primitives/segment";

type AwardsGrouping = "titles" | "organizations" | "timeline";

function AwardEntry({
  grouping,
  item,
  showRecipients,
  showTitle,
}: {
  grouping: AwardsGrouping;
  item: AwardItem;
  showRecipients: boolean;
  showTitle: boolean;
}) {
  const titled = grouping === "titles";
  const parts: ReactNode[] = [];
  if (titled) parts.push(item.category);
  if (showRecipients && item.recipients.length > 0)
    parts.push(<Recipients recipients={item.recipients} />);
  if (showTitle && item.project)
    parts.push(<ProjectName id={item.projectId} name={item.project} />);
  if (grouping === "timeline") parts.push(item.organizationTitle);
  if (grouping === "organizations" && item.year) parts.push(item.year);

  return (
    <li className="flex items-start gap-3 py-3">
      {!titled && showTitle && item.posterPath ? (
        <PosterLink
          className="rounded-ui-xs"
          id={item.projectId}
          path={item.posterPath}
        />
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            "text-ui-md font-medium text-pretty",
            item.won ? "text-ui-foreground" : "text-ui-foreground-muted",
          )}
        >
          {titled ? item.organizationTitle : item.category}
          {titled && item.year ? (
            <span className="font-normal text-ui-foreground-muted tabular-nums">
              {" "}
              {item.year}
            </span>
          ) : null}
        </span>
        <span className="text-ui-sm text-pretty text-ui-foreground-muted tabular-nums">
          <Joined parts={parts} />
        </span>
      </span>
      <Status won={item.won} />
    </li>
  );
}

function AwardSection({
  group,
  grouping,
  showRecipients,
  showTitles,
}: {
  group: AwardGroup;
  grouping: AwardsGrouping;
  showRecipients: boolean;
  showTitles: boolean;
}) {
  const { poster } = group;
  return (
    <section className="border-t border-ui-border px-4 pt-4 pb-1 first:border-t-0">
      <header className="flex items-center gap-3">
        {poster?.path ? (
          <PosterLink
            className="rounded-ui-xs"
            id={poster.id}
            path={poster.path}
          />
        ) : null}
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3
            className={
              grouping === "timeline"
                ? "font-zuume text-figure leading-crop text-ui-foreground uppercase tabular-nums"
                : "text-ui-lg font-semibold text-balance text-ui-foreground"
            }
          >
            {poster?.id ? (
              <ProjectName id={poster.id} name={group.title} />
            ) : (
              group.title
            )}
          </h3>
          <Tally nominations={group.nominations} wins={group.wins} />
        </div>
      </header>
      <ul className="flex flex-col divide-y divide-ui-border">
        {group.items.map((item) => (
          <AwardEntry
            grouping={grouping}
            item={item}
            key={item.key}
            showRecipients={showRecipients}
            showTitle={showTitles && !poster}
          />
        ))}
      </ul>
    </section>
  );
}

export function AwardsView({
  awards,
  showRecipients = false,
}: {
  awards: Awards;
  showRecipients?: boolean;
}) {
  const [grouping, setGrouping] = useState<AwardsGrouping>("titles");
  const [winsOnly, setWinsOnly] = useState(false);
  const items = flattenAwards(awards);
  const shown = filterAwards(items, { winsOnly });
  const showTitles = countAwardTitles(items) > 1;
  const groups =
    grouping === "titles"
      ? titleGroups(shown, showTitles)
      : groupAwards(shown, grouping);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-ui-border p-4">
        <Segmented
          size="sm"
          aria-label="Group awards"
          items={[
            { key: "titles", label: showTitles ? "By title" : "By category" },
            { key: "organizations", label: "By organization" },
            { key: "timeline", label: "Timeline" },
          ].map(segment)}
          onChange={(next) => setGrouping(next as AwardsGrouping)}
          value={grouping}
        />
        {awards.wins > 0 ? (
          <Toggle
            pressed={winsOnly}
            size="sm"
            onClick={() => setWinsOnly(!winsOnly)}
          >
            <Icon icon="solar:cup-bold" size={13} />
            Wins only
          </Toggle>
        ) : null}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        key={`${grouping}:${winsOnly}`}
      >
        <DockClear extra="1rem" />
        {groups.map((group) => (
          <AwardSection
            group={group}
            grouping={grouping}
            key={group.key}
            showRecipients={showRecipients}
            showTitles={showTitles}
          />
        ))}
      </div>
    </>
  );
}
