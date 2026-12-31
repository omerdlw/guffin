export const TYPE_STEPS = [
  "reading",
  "title",
  "lede",
  "heading",
  "figure",
  "display-sm",
  "display-md",
  "display-lg",
  "display-xl",
] as const;

export const LABEL = "text-ui-xs font-semibold tracking-label uppercase";

export const SECTION_TITLE = `min-w-0 ${LABEL} text-ui-foreground/80`;

export const INLINE_LINK =
  "underline decoration-ui-foreground-muted/60 underline-offset-2 hover:text-ui-foreground hover:decoration-ui-foreground-muted";

export const UNDERLINE_HOVER =
  "underline decoration-transparent underline-offset-2 hover:decoration-current";
