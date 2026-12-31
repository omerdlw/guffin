import { type KeyboardEvent, useTransition } from "react";
import { Button, toast } from "@omerdlw/ui-sdk";
import { DOCK_HUD_PRIORITY, useDockActions } from "@omerdlw/core/dock";
import { report, toUserMessage, UserError } from "@omerdlw/core/utils";
import { Icon } from "@/design/primitives/icon";
import { cn } from "@/design/tokens";
import { useIsPresent } from "@/motion";

interface ConfirmOptions {
  action?: string;
  description?: string;
  icon?: string;
  title: string;
  tone?: "danger" | "neutral";
}

function keepTab(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Tab") return;
  const answers = [...event.currentTarget.querySelectorAll("button")];
  const at = answers.findIndex((answer) => answer === document.activeElement);
  const step = event.shiftKey ? -1 : 1;
  event.preventDefault();
  event.stopPropagation();
  answers.at((at + step) % answers.length)?.focus({ preventScroll: true });
}

function ConfirmHud({
  action = "Delete",
  description,
  icon = "solar:trash-bin-trash-bold",
  onAnswer,
  title,
  tone = "danger",
}: ConfirmOptions & { onAnswer: (yes: boolean) => void }) {
  const isPresent = useIsPresent();
  return (
    <div
      aria-describedby={description ? "confirm-hud-description" : undefined}
      aria-labelledby="confirm-hud-title"
      className="flex w-full items-center gap-3 p-1.5"
      data-confirm={isPresent ? "asking" : "answered"}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={keepTab}
      role="alertdialog"
    >
      <span
        className={cn(
          "center size-9 shrink-0 rounded-ui-xs",
          tone === "danger"
            ? "bg-ui-danger/15 text-ui-danger"
            : "bg-ui-control text-ui-foreground-muted",
        )}
      >
        <Icon className="center" icon={icon} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span
          className="truncate text-ui-md font-semibold text-ui-foreground"
          id="confirm-hud-title"
        >
          {title}
        </span>
        {description ? (
          <span
            className="truncate text-ui-sm text-ui-foreground-muted"
            id="confirm-hud-description"
          >
            {description}
          </span>
        ) : null}
      </span>
      <div className="flex shrink-0 gap-1.5">
        <Button size="sm" onClick={() => onAnswer(false)}>
          Cancel
        </Button>
        <Button
          autoFocus
          intent={tone === "danger" ? "danger" : "primary"}
          size="sm"
          onClick={() => onAnswer(true)}
        >
          {action}
        </Button>
      </div>
    </div>
  );
}

let sequence = 0;
let pending: { cancel: () => void } | null = null;

export function useConfirm() {
  const { clearHud, setHud } = useDockActions();
  return (options: ConfirmOptions): Promise<boolean> =>
    new Promise((resolve) => {
      pending?.cancel();
      const id = `confirm:${++sequence}`;
      let settled = false;
      const settle = (yes: boolean) => {
        if (settled) return;
        settled = true;
        if (pending === entry) pending = null;
        resolve(yes);
      };
      const entry = {
        cancel: () => {
          settle(false);
          clearHud(id);
        },
      };
      pending = entry;
      const onAnswer = (yes: boolean) => {
        settle(yes);
        clearHud(id);
      };
      setHud({
        component: ConfirmHud,
        dismissOnEscape: true,
        dismissOnNavigate: true,
        id,
        onDismiss: () => settle(false),
        priority: DOCK_HUD_PRIORITY.CRITICAL,
        props: { ...options, onAnswer },
      });
    });
}

export function useConfirmedAction({
  fallback,
  name,
  onSuccess,
}: {
  fallback: string;
  name: string;
  onSuccess?: () => void;
}) {
  const confirm = useConfirm();
  const [busy, startTransition] = useTransition();

  const run = (work: () => Promise<{ error?: string; success: boolean }>) =>
    startTransition(async () => {
      try {
        const result = await work();
        if (!result.success) throw new UserError(result.error ?? "");
        onSuccess?.();
      } catch (error) {
        report(name, error);
        toast(toUserMessage(error, { fallback }));
      }
    });

  const confirmThen = async (
    options: ConfirmOptions,
    work: Parameters<typeof run>[0],
  ) => {
    if (await confirm(options)) run(work);
  };

  return { busy, confirmThen, run };
}
