import { useTask } from "@/lib/feedback";
import { type FormEvent, type JSX, useState } from "react";
import { useRouter } from "@/lib/router";
import { useConfirm } from "@/design/dock/confirm";
import { hidePostsOf } from "@/features/posts/events";
import { announceBlock } from "./hooks";
import { useLoad } from "@omerdlw/core/hooks";
import { Avatar, Button } from "@omerdlw/ui-sdk";
import { defineSurface } from "@/design/dock/define";
import { TextBox } from "@/design/dock/form";
import { SurfaceHeaderActions, SurfaceHeaderCard } from "@/design/dock/header";
import { Icon } from "@/design/primitives/icon";
import { Spinner } from "@/design/primitives/spinner";
import {
  SURFACE_HALVES,
  SURFACE_STACK,
  SurfaceActions,
  SurfaceLoading,
  SurfaceNote,
  SurfacePart,
  SurfaceStage,
  SurfaceSwap,
  tileVariants,
  SurfaceMessage,
} from "@/design/dock/surface";
import { cn } from "@/design/tokens";
import {
  getSafetyStateAction,
  reportAction,
  setBlockAction,
  setMuteAction,
} from "./actions";
import {
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  type ReportReason,
  type SafetyTarget,
} from "@guffin/shared/features/safety/model";

type View = "menu" | "report" | "sent";

const SAFETY_ICON = "solar:shield-user-bold";

function subjectOf(target: SafetyTarget): string {
  if (target.reviewId) return "review";
  if (target.listId) return "list";
  if (target.postId) return "post";
  return "account";
}

const SUBJECT_ONLY = new Set(["list", "review"]);

function Choice({
  description,
  disabled,
  icon,
  label,
  loading = false,
  onClick,
  tone = "plain",
}: {
  description: string;
  disabled: boolean;
  icon: string;
  label: string;
  loading?: boolean;
  onClick: () => void;
  tone?: "danger" | "plain";
}): JSX.Element {
  return (
    <button
      aria-busy={loading || undefined}
      className={cn(
        tileVariants({ interactive: true }),
        "cursor-pointer flex-col justify-start gap-0 px-3 py-5 text-center disabled:cursor-wait max-sm:px-2",
      )}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <span
        className={cn(
          "center h-6",
          tone === "danger" ? "text-ui-danger" : "text-ui-foreground-muted",
        )}
      >
        {loading ? <Spinner size={18} /> : <Icon icon={icon} size={22} />}
      </span>
      <span
        className={cn(
          "mt-2.5 text-ui-md font-semibold",
          tone === "danger" ? "text-ui-danger" : "text-ui-foreground",
        )}
      >
        {label}
      </span>
      <span className="text-ui-sm text-balance text-ui-foreground-muted">
        {description}
      </span>
    </button>
  );
}

function Menu({
  onReport,
  target,
}: {
  onReport: () => void;
  target: SafetyTarget;
}): JSX.Element {
  const router = useRouter();
  const confirm = useConfirm();
  const [version, setVersion] = useState(0);
  const state = useLoad(
    `${target.id}:${version}`,
    () => getSafetyStateAction(target.id),
    {
      fallback: "Couldn't load this account's settings. Please try again",
      name: "Safety surface",
      stale: true,
    },
  );
  const task = useTask({
    fallback: "Couldn't finish that. Please try again",
    name: "Safety surface change",
  });

  if (state.status === "loading") return <SurfaceLoading />;
  if (state.status === "error")
    return (
      <SurfaceNote
        description={state.error}
        icon="solar:danger-bold"
        title="Couldn't load this account"
      />
    );

  const { blocked, muted } = state.data;
  const handle = `@${target.username}`;

  const settle = () => {
    setVersion((current) => current + 1);
    router.refresh();
  };

  const toggleMute = async () => {
    const result = await task.run(
      () => setMuteAction(target.id, !muted, target.username),
      {
        key: "mute",
        success: muted ? `Unmuted ${handle}` : `Muted ${handle}`,
      },
    );
    if (!result) return;
    if (!muted) hidePostsOf(target.id);
    settle();
  };

  const toggleBlock = async () => {
    if (!blocked) {
      const yes = await confirm({
        action: "Block",
        description: "You stop following and seeing each other",
        icon: "solar:forbidden-circle-bold",
        title: `Block ${handle}?`,
      });
      if (!yes) return;
    }
    const result = await task.run(
      () => setBlockAction(target.id, !blocked, target.username),
      {
        key: "block",
        success: blocked ? `Unblocked ${handle}` : `Blocked ${handle}`,
      },
    );
    if (!result) return;
    announceBlock(target.id);
    if (!blocked) hidePostsOf(target.id);
    settle();
  };

  return (
    <div className={SURFACE_HALVES}>
      <Choice
        description={
          muted
            ? "You see their posts again"
            : "You stop seeing their posts; they won't know"
        }
        disabled={task.pending}
        icon={muted ? "solar:volume-loud-bold" : "solar:volume-cross-bold"}
        label={muted ? "Unmute" : "Mute"}
        loading={task.busy("mute")}
        onClick={() => void toggleMute()}
      />
      <Choice
        description={
          blocked
            ? "You can see each other again"
            : "Neither of you sees or follows the other"
        }
        disabled={task.pending}
        icon={
          blocked ? "solar:shield-check-bold" : "solar:forbidden-circle-bold"
        }
        label={blocked ? "Unblock" : "Block"}
        loading={task.busy("block")}
        onClick={() => void toggleBlock()}
        tone={blocked ? "plain" : "danger"}
      />
      <Choice
        description={`Tell us what's wrong with this ${subjectOf(target)}`}
        disabled={task.pending}
        icon="solar:danger-triangle-bold"
        label="Report"
        onClick={onReport}
      />
    </div>
  );
}

const REASONS = Object.keys(REPORT_REASONS) as ReportReason[];

function ReasonGrid({
  chosen,
  onChoose,
}: {
  chosen: ReportReason | null;
  onChoose: (reason: ReportReason) => void;
}): JSX.Element {
  return (
    <SurfacePart className="flex w-full flex-col gap-2.5" name="item">
      <div className="grid grid-cols-2 gap-2.5">
        {REASONS.map((reason) => (
          <Button
            aria-pressed={reason === chosen}
            className={cn(
              reason === chosen &&
                "bg-ui-control-active text-ui-foreground ring-ui-primary",
            )}
            key={reason}
            onClick={() => onChoose(reason)}
            width="full"
          >
            <span className="truncate">{REPORT_REASONS[reason].label}</span>
          </Button>
        ))}
      </div>
      <p
        aria-live="polite"
        className="py-1 text-center text-ui-sm text-ui-foreground-muted"
      >
        {chosen ? REPORT_REASONS[chosen].description : "What's wrong with it?"}
      </p>
    </SurfacePart>
  );
}

function ReportForm({
  onSent,
  target,
}: {
  onSent: () => void;
  target: SafetyTarget;
}): JSX.Element {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const task = useTask({
    fallback: "Couldn't send your report. Please try again",
    name: "Safety surface report",
  });

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!reason || task.pending) return;
    const result = await task.run(() =>
      reportAction(target.id, {
        details,
        listId: target.listId ?? null,
        postId: target.postId ?? null,
        reason,
        reviewId: target.reviewId ?? null,
      }),
    );
    if (result) onSent();
  }

  return (
    <form className={SURFACE_STACK} onSubmit={send}>
      <ReasonGrid chosen={reason} onChoose={setReason} />
      <SurfacePart name="item">
        <TextBox
          disabled={task.pending}
          label="More about it"
          maxLength={REPORT_DETAILS_MAX}
          maxRows={6}
          onChange={setDetails}
          placeholder="Anything else we should know?"
          rows={2}
          value={details}
        />
      </SurfacePart>
      <SurfaceActions>
        <Button
          disabled={!reason || task.pending}
          intent="primary"
          loading={task.pending}
          type="submit"
        >
          Send report
        </Button>
      </SurfaceActions>
    </form>
  );
}

function SafetySurface({ target }: { target: SafetyTarget }): JSX.Element {
  const subject = subjectOf(target);
  const direct = SUBJECT_ONLY.has(subject);
  const [view, setView] = useState<View>(direct ? "report" : "menu");

  return (
    <SurfaceStage>
      <SurfaceHeaderActions>
        <SurfaceHeaderCard
          detail={
            direct
              ? `${subject === "list" ? "List" : "Review"} by @${target.username}`
              : `@${target.username}`
          }
          media={
            <Avatar
              className="size-9 rounded-tile!"
              name={target.displayName}
              src={target.avatarUrl}
            />
          }
          title={target.displayName || target.username}
        />
      </SurfaceHeaderActions>
      <SurfaceSwap className={SURFACE_STACK} cue="items" id={view}>
        {view === "sent" ? (
          <SurfaceMessage
            description="We'll look into it. Mute or block them if you'd rather not see them meanwhile."
            icon="solar:shield-check-bold"
            title="Thanks for telling us"
          />
        ) : view === "report" ? (
          <ReportForm onSent={() => setView("sent")} target={target} />
        ) : (
          <SurfacePart name="item">
            <Menu onReport={() => setView("report")} target={target} />
          </SurfacePart>
        )}
      </SurfaceSwap>
    </SurfaceStage>
  );
}

export const safetySurface = defineSurface<{ target: SafetyTarget }>({
  component: SafetySurface,
  description: ({ target }) => `@${target.username}`,
  icon: SAFETY_ICON,
  title: ({ target }) => {
    const subject = subjectOf(target);
    return !SUBJECT_ONLY.has(subject)
      ? "Mute, block or report"
      : `Report ${subject}`;
  },
});
