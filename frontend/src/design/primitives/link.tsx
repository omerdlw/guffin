import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  JSX,
  Ref,
} from "react";
import RouteLink, { type RouteLinkProps } from "@/lib/link";
import { cn, recipe, type RecipeProps } from "@/design/tokens/recipe";
import { INLINE_LINK, UNDERLINE_HOVER } from "@/design/tokens/type";

export const linkVariants = recipe({
  base: "cursor-pointer outline-none",
  variants: {
    variant: {
      inline: INLINE_LINK,
      reveal: `${UNDERLINE_HOVER} hover:text-ui-foreground`,
      quiet: "text-ui-foreground-muted hover:text-ui-foreground",
    },
  },
  defaultVariants: { variant: "inline" },
});

export type LinkVariants = RecipeProps<typeof linkVariants>;

type LinkProps = RouteLinkProps & LinkVariants;

export function Link({ className, variant, ...props }: LinkProps): JSX.Element {
  return (
    <RouteLink
      {...props}
      className={cn(variant && linkVariants({ variant }), className)}
    />
  );
}

interface ExternalLinkProps
  extends AnchorHTMLAttributes<HTMLAnchorElement>, LinkVariants {
  href: string;
  ref?: Ref<HTMLAnchorElement>;
}

export function ExternalLink({
  className,
  rel = "noopener noreferrer",
  target = "_blank",
  variant,
  ...props
}: ExternalLinkProps): JSX.Element {
  return (
    <a
      {...props}
      className={cn(variant && linkVariants({ variant }), className)}
      rel={rel}
      target={target}
    />
  );
}

interface TextButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, LinkVariants {
  ref?: Ref<HTMLButtonElement>;
}

export function TextButton({
  className,
  type = "button",
  variant = "quiet",
  ...props
}: TextButtonProps): JSX.Element {
  return (
    <button
      {...props}
      className={cn(
        linkVariants({ variant }),
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      type={type}
    />
  );
}
