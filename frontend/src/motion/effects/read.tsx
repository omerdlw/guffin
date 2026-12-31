import type { CSSProperties, JSX } from "react";
import "./read.css";

export function Read({
  className,
  flow = false,
  style,
  text,
}: {
  className?: string;
  flow?: boolean;
  style?: CSSProperties;
  text: string;
}): JSX.Element {
  let at = 0;
  const parts = text
    .split(/(\s+)/)
    .map((part) => ({ at: /^\s*$/.test(part) ? null : at++, part }));
  return (
    <span
      className={[flow ? "cine-read-flow" : "cine-read", "block", className]
        .filter(Boolean)
        .join(" ")}
      style={{ ...style, "--n": Math.max(at - 1, 1) } as CSSProperties}
    >
      {parts.map(({ at: index, part }) =>
        index === null ? (
          part
        ) : (
          <span data-r="" key={index} style={{ "--r": index } as CSSProperties}>
            {part}
          </span>
        ),
      )}
    </span>
  );
}
