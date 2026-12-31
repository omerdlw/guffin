import type { JSX } from "react";
import { Progress } from "@omerdlw/ui-sdk";
import { Icon } from "@/design/primitives/icon";

export function ProgressIcon({
  done,
  percent,
  src,
}: {
  done: boolean;
  percent: number;
  src: string;
}): JSX.Element {
  const value = Math.min(100, Math.max(0, percent));
  return (
    <div
      className="relative size-12 shrink-0 overflow-hidden rounded-ui-md bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: `url("${src}")` }}
    >
      <div className="center absolute inset-0 bg-ui-background/45">
        {done ? null : (
          <Progress
            aria-label="Watched"
            className="absolute size-9"
            format={(watched) => `${watched}%`}
            shape="ring"
            value={value}
          />
        )}
        <span className="text-ui-xs text-ui-foreground tabular-nums">
          {done ? (
            <Icon icon="solar:check-read-linear" size={16} />
          ) : (
            `${value}%`
          )}
        </span>
      </div>
    </div>
  );
}
