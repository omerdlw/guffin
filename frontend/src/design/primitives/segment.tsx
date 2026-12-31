import type { ReactNode } from "react";
import { Icon } from "@/design/primitives/icon";

export interface Segment<K extends string> {
  count?: number | string;
  disabled?: boolean;
  icon?: string;
  key: K;
  label: ReactNode;
}

export const segment = <K extends string>({
  count,
  disabled,
  icon,
  key,
  label,
}: Segment<K>) => ({
  disabled,
  label: (
    <>
      {icon ? <Icon icon={icon} size={16} /> : null}
      {label}
      {count === undefined ? null : (
        <span className="text-ui-xs tabular-nums opacity-65">{count}</span>
      )}
    </>
  ),
  value: key,
});
