import type { ComponentProps, JSX } from "react";
import { Link } from "react-router";

export type RouteLinkProps = Omit<
  ComponentProps<typeof Link>,
  "discover" | "prefetch" | "preventScrollReset" | "to"
> & { href: string };

export default function RouteLink({
  href,
  ...props
}: RouteLinkProps): JSX.Element {
  return (
    <Link
      {...props}
      discover="none"
      prefetch="intent"
      preventScrollReset
      to={href}
    />
  );
}
