import type { ComponentProps, JSX } from "react";
import { Button } from "@omerdlw/ui-sdk";

export function Toggle({
  intent,
  pressed,
  ...props
}: ComponentProps<typeof Button> & { pressed: boolean }): JSX.Element {
  return (
    <Button
      {...props}
      aria-pressed={pressed}
      intent={pressed ? "primary" : intent}
    />
  );
}
