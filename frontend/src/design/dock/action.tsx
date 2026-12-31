import { Icon, type IconProps } from "@/design/primitives/icon";
import { cn } from "@/design/tokens/recipe";
import { leave, spring } from "@/design/tokens/motion";
import { m, Presence, useReducedMotion } from "@/motion";

interface Piece {
  digit: boolean;
  key: string;
  text: string;
}

const shapeOf = (text: string) => text.replace(/\d+/g, "#");

function pieces(text: string): Piece[] {
  const list: Piece[] = [];
  let words = 0;
  let numbers = 0;
  for (const [run] of text.matchAll(/\d+|\D+/g)) {
    if (/^\d/.test(run)) {
      const number = numbers++;
      Array.from(run).forEach((digit, index) => {
        list.push({
          digit: true,
          key: `n${number}:${run.length - 1 - index}`,
          text: digit,
        });
      });
    } else {
      list.push({ digit: false, key: `t${words++}`, text: run });
    }
  }
  return list;
}

const IN = spring("snappy");
const OUT = leave("touch");

const roll = {
  enter: { opacity: 0 },
  animate: { opacity: 1, timing: IN },
  exit: { opacity: 0, timing: OUT },
};

const swap = {
  enter: { opacity: 0, scale: 0.84 },
  animate: { opacity: 1, scale: 1, timing: IN },
  exit: { opacity: 0, scale: 1.12, timing: OUT },
};

const cut = {
  enter: { opacity: 0 },
  animate: { opacity: 1, timing: { duration: 0 } },
  exit: { opacity: 0, timing: { duration: 0 } },
};

export function ActionIcon({ size = 16, ...props }: IconProps) {
  const moves = useReducedMotion() ? cut : swap;
  return (
    <span className="center relative shrink-0">
      <Presence initial={false} mode="popLayout">
        <m.span
          className="center"
          key={typeof props.icon === "string" ? props.icon : props.icon?.body}
          {...moves}
        >
          <Icon size={size} {...props} />
        </m.span>
      </Presence>
    </span>
  );
}

export function ActionLabel({
  children,
  className = "truncate",
}: {
  children: string;
  className?: string;
}) {
  const moves = useReducedMotion() ? cut : roll;
  return (
    <span className={cn("relative overflow-hidden", className)}>
      <Presence initial={false} mode="popLayout">
        <m.span
          className="inline-block whitespace-pre"
          key={shapeOf(children)}
          {...moves}
        >
          <Presence initial={false} mode="popLayout" propagate={false}>
            {pieces(children).map((piece) =>
              piece.digit ? (
                <m.span
                  className="inline-block tabular-nums"
                  key={`${piece.key}=${piece.text}`}
                  {...moves}
                >
                  {piece.text}
                </m.span>
              ) : (
                <m.span key={piece.key}>{piece.text}</m.span>
              ),
            )}
          </Presence>
        </m.span>
      </Presence>
    </span>
  );
}
