import {
  type JSX,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { BLEED_CLASS, cn } from "@/design/tokens";
import { useReducedMotion } from "@/motion";
import "@/motion/effects/chorus.css";
import { formCards } from "./form";
import { cardsFor, columnsFor, dealColumns, shapesFor } from "./model";

interface Voice {
  card: ReactNode;
  id: string;
  letters: number;
}

export function ReviewChorus({
  headline,
  label,
  voices,
}: {
  headline: ReactNode;
  label: string;
  voices: readonly Voice[];
}): JSX.Element {
  const wall = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const [columns, setColumns] = useState(0);
  const count = voices.length;

  useLayoutEffect(() => {
    const element = wall.current;
    if (!element) return;
    const read = () => setColumns(columnsFor(element.clientWidth, count));
    read();
    const sizes = new ResizeObserver(read);
    sizes.observe(element);
    return () => sizes.disconnect();
  }, [count]);

  const shown = columns > 0 ? voices.slice(0, cardsFor(columns)) : [];
  const shapes = shapesFor(Math.max(1, columns));
  const key = shown.map(({ id }) => id).join();

  useEffect(() => {
    if (reduced || !wall.current || !canvas.current) return;
    return formCards(wall.current, canvas.current);
  }, [columns, key, reduced]);

  return (
    <div
      aria-label={label}
      className={cn(BLEED_CLASS, "chorus px-4 sm:px-6 lg:px-8")}
      ref={wall}
      role="group"
    >
      <div className="flex items-start gap-x-8 lg:gap-x-12">
        {columns > 0
          ? dealColumns(shown, shapes, ({ letters }) => letters).map(
              (column, index) => {
                const { drop, gap, grow } = shapes[index]!;
                return (
                  <div
                    className="chorus-column min-w-0"
                    key={index}
                    style={{ flex: `${grow} 1 0`, paddingTop: `${drop}rem` }}
                  >
                    {index === 0 ? headline : null}
                    <ul className="flex flex-col" style={{ gap: `${gap}rem` }}>
                      {column.map(({ card, id }) => (
                        <li
                          data-voice={reduced ? "formed" : "waiting"}
                          key={id}
                        >
                          {card}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              },
            )
          : null}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -inset-y-24 overflow-clip"
      >
        <canvas
          className="sticky top-0 h-svh w-full text-ui-primary"
          ref={canvas}
        />
      </div>
    </div>
  );
}
