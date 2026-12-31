import type { JSX } from "react";
import { cn, Ring } from "@omerdlw/ui-sdk/system";

export function Spinner({
  className,
  size = 16,
}: {
  className?: string;
  size?: number;
}): JSX.Element {
  return (
    <span
      aria-label="Loading"
      className={cn("center shrink-0 leading-none", className)}
      role="status"
      style={{ fontSize: size }}
    >
      <Ring />
    </span>
  );
}
