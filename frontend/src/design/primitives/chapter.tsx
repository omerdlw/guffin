import type { JSX, ReactNode } from "react";
import { CHAPTER_TITLE } from "@/design/tokens";
import { Part } from "@/motion/choreography/stage";

export function Chapter({
  actions,
  note,
  title,
}: {
  actions?: ReactNode;
  note?: number | string | null;
  title: string;
}): JSX.Element {
  return (
    <Part
      className="relative z-10 mb-6 flex w-full flex-wrap items-end justify-between gap-x-6 gap-y-4 sm:mb-8"
      name="header"
    >
      <h2 className={CHAPTER_TITLE}>
        {title}
        {note ? (
          <>
            {" "}
            <span className="text-ui-primary tabular-nums">{note}</span>
          </>
        ) : null}
      </h2>
      {actions}
    </Part>
  );
}
