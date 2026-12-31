import type { JSX, MouseEvent } from "react";
import { useDockActions } from "@omerdlw/core/dock";
import { cn } from "@/design/tokens/recipe";
import { linkVariants, type LinkVariants } from "@/design/primitives/link";
import RouteLink, { type RouteLinkProps } from "@/lib/link";

export function useDockLinkClick(href: string, onNavigated?: () => void) {
  const { navigate } = useDockActions();

  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey)
      return;
    event.preventDefault();
    void navigate(href).then((committed) => {
      if (committed) onNavigated?.();
    });
  };
}

type DockLinkProps = Omit<RouteLinkProps, "onClick"> &
  LinkVariants & {
    disabled?: boolean;
    onNavigated?: () => void;
  };

const preventDefault = (event: MouseEvent<HTMLAnchorElement>) =>
  event.preventDefault();

export function DockLink({
  className,
  disabled = false,
  href,
  onNavigated,
  variant,
  ...props
}: DockLinkProps): JSX.Element {
  const onClick = useDockLinkClick(href, onNavigated);
  return (
    <RouteLink
      {...props}
      aria-disabled={disabled || undefined}
      className={cn(
        variant && linkVariants({ variant }),
        disabled && "pointer-events-none",
        className,
      )}
      href={href}
      onClick={disabled ? preventDefault : onClick}
      tabIndex={disabled ? -1 : props.tabIndex}
    />
  );
}
