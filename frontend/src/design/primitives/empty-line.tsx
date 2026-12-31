import type { JSX, ReactNode } from "react";

export function EmptyLine({ children }: { children: ReactNode }): JSX.Element {
  return (
    <p className="py-14 text-center text-ui-md text-ui-foreground-muted">
      {children}
    </p>
  );
}
