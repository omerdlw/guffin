import { PANE } from "@/design/tokens/surface";
import { cursorProps } from "@/motion/cursor/props";

export const TIP = `${PANE} max-w-[min(16rem,calc(100vw-1.5rem))] text-ui-sm font-medium text-balance text-ui-foreground select-none`;

type TipSide = "top" | "right" | "bottom" | "left";

export function tipProps(
  text: string | undefined,
  options: {
    image?: string | null;
    kind?: "control" | "dock";
    owned?: boolean;
    side?: TipSide;
    sub?: string | null;
  } = {},
): Record<string, string | undefined> {
  if (!text) return {};
  return {
    ...cursorProps({ owned: options.owned }),
    "data-tip": text,
    "data-tip-image": options.image ?? undefined,
    "data-tip-sub": options.sub ?? undefined,
    "data-tip-kind": options.kind,
    "data-tip-side": options.side,
  };
}

export function accountTip(
  username: string | null | undefined,
  side: TipSide = "top",
): Record<string, string | undefined> {
  return username
    ? { "data-tip-account": username, "data-tip-side": side }
    : {};
}
