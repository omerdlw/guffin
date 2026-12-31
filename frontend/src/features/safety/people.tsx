import { useTask } from "@/lib/feedback";
import { type JSX, useState } from "react";
import { useRouter } from "@/lib/router";
import { PanelNotice } from "@/features/settings/panel";
import type { SocialPerson } from "@guffin/shared/features/follows/model";
import { useLoad } from "@omerdlw/core/hooks";
import { Avatar, Button } from "@omerdlw/ui-sdk";
import type { ActionResult } from "@guffin/shared/lib/result";
import { accountHref } from "@guffin/shared/lib/site";
import { DockLink } from "@/design/dock/link";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import {
  SURFACE_META,
  SURFACE_STACK,
  SURFACE_TEXT,
  SURFACE_TILE_INNER,
  SURFACE_TITLE,
  SurfaceLoading,
  SurfaceNote,
  tileVariants,
} from "@/design/dock/surface";
import { cn, LABEL } from "@/design/tokens";
import {
  getSafetyPeopleAction,
  setBlockAction,
  setMuteAction,
} from "./actions";

type Kind = "blocked" | "muted";

const KINDS = {
  blocked: {
    action: "Unblock",
    done: "Unblocked",
    label: "Blocked",
    undo: setBlockAction,
  },
  muted: {
    action: "Unmute",
    done: "Unmuted",
    label: "Muted",
    undo: setMuteAction,
  },
} as const;

function PersonRow({
  busy,
  disabled,
  kind,
  onUndo,
  person,
}: {
  busy: boolean;
  disabled: boolean;
  kind: Kind;
  onUndo: () => void;
  person: SocialPerson;
}): JSX.Element {
  const highlight = useHighlight(`${kind}:${person.id}`);
  return (
    <div
      className={cn(tileVariants(), "group relative isolate")}
      {...highlight.props}
    >
      {highlight.node}
      <DockLink className="flex shrink-0" href={accountHref(person.username)}>
        <Avatar name={person.displayName} src={person.avatarUrl} />
      </DockLink>
      <span className={SURFACE_TEXT}>
        <span className={SURFACE_TITLE}>{person.displayName}</span>
        <span className={SURFACE_META}>@{person.username}</span>
      </span>
      <Button
        className={SURFACE_TILE_INNER}
        disabled={disabled}
        loading={busy}
        onClick={onUndo}
      >
        {KINDS[kind].action}
      </Button>
    </div>
  );
}

export function SafetyPeoplePanel(): JSX.Element {
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const people = useLoad(String(version), () => getSafetyPeopleAction(), {
    fallback: "Couldn't load the accounts you blocked or muted",
    name: "Safety people",
    stale: true,
  });
  const task = useTask({
    fallback: "Couldn't change that. Please try again",
    name: "Safety people change",
  });

  if (people.status === "loading") return <SurfaceLoading />;
  if (people.status === "error")
    return (
      <SurfaceNote
        description={people.error}
        icon="solar:danger-bold"
        title="Couldn't load this list"
      />
    );

  const lists = people.data;
  if (lists.blocked.length === 0 && lists.muted.length === 0)
    return (
      <PanelNotice
        icon="solar:shield-check-bold"
        text="You haven't blocked or muted anyone"
      />
    );

  const undo = async (kind: Kind, person: SocialPerson) => {
    const result = await task.run<ActionResult>(
      () => KINDS[kind].undo(person.id, false, person.username),
      {
        key: `${kind}:${person.id}`,
        success: `${KINDS[kind].done} @${person.username}`,
      },
    );
    if (!result) return;
    setVersion((current) => current + 1);
    router.refresh();
  };

  return (
    <div className={cn(SURFACE_STACK, "gap-4")}>
      {(["blocked", "muted"] as const).map((kind) => {
        const rows = lists[kind];
        if (rows.length === 0) return null;
        return (
          <div className="flex flex-col gap-2" key={kind}>
            <p className={cn(LABEL, "px-3 text-ui-foreground-muted")}>
              {KINDS[kind].label}
            </p>
            <HighlightGroup className={SURFACE_STACK}>
              {rows.map((person) => (
                <PersonRow
                  busy={task.busy(`${kind}:${person.id}`)}
                  disabled={task.pending}
                  key={person.id}
                  kind={kind}
                  onUndo={() => void undo(kind, person)}
                  person={person}
                />
              ))}
            </HighlightGroup>
          </div>
        );
      })}
    </div>
  );
}
