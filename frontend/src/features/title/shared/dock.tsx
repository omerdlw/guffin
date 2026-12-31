import type { ButtonHTMLAttributes, JSX } from "react";
import { type AmbientPalette, useAmbientTheme } from "@omerdlw/core/ambient";
import { useDockActionClass, useDockTheme } from "@omerdlw/core/dock";
import {
  useNavigationHold,
  useNavigationPayload,
} from "@omerdlw/core/navigation";
import { ActionIcon, ActionLabel } from "@/design/dock/action";
import { useDetailLight } from "@/features/detail/light";
import type { ReviewsPager } from "@/features/reviews/controls";
import { holdForCarry } from "@/motion/choreography/hand-off";

/** One of the buttons under a title's name in the dock. */
export function TitleDockButton({
  className,
  icon,
  label,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className"> & {
  className?: string;
  icon: string;
  label: string;
}): JSX.Element {
  const actionClass = useDockActionClass();
  const { slots } = useDockTheme();

  return (
    <button className={actionClass({ className })} {...props} type="button">
      <ActionIcon icon={icon} />
      <ActionLabel className={slots.actionLabel}>{label}</ActionLabel>
    </button>
  );
}

/** What the button for the next page of reviews says and does. */
export const moreReviews = (pager: ReviewsPager) => ({
  disabled: pager.loading,
  icon: pager.loading
    ? "svg-spinners:90-ring-with-bg"
    : "solar:alt-arrow-down-linear",
  label: `More reviews (${pager.left})`,
  onClick: pager.more,
});

/** The page takes its picture's light, and hands it on to where one goes next. */
export function useTitleLight(
  swatch: Parameters<typeof useDetailLight>[0],
  palette: AmbientPalette | null,
  carried?: Parameters<typeof useDetailLight>[2],
): void {
  const light = useDetailLight(swatch, palette, carried);
  const { palette: lit } = useAmbientTheme(light);
  useNavigationPayload("palette", lit);
  useNavigationHold(holdForCarry);
}
